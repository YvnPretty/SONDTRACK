"""Brisa Karaoke · aplicación de escritorio local para Windows."""
import json, os, re, secrets, shutil, subprocess, threading, time, webbrowser, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode, urlsplit, parse_qs
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from guia import render

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ['LOCALAPPDATA']) / 'BrisaKaraoke'
TYPES = dict(mp3='audio/mpeg', wav='audio/wav', ogg='audio/ogg', opus='audio/ogg',
             flac='audio/flac', m4a='audio/mp4', aac='audio/aac', webm='audio/webm')
TOKEN = '/' + secrets.token_urlsafe(24) + '/'
lock = threading.Lock()
remote = threading.Lock()
last = 0
demo = dict(id='demo', name='City Lights', artist='Brisa · Demo original',
            ext='wav', lyrics=(ROOT/'City Lights.lrc').read_text('utf-8'))

def read(sid):
    if sid == 'demo':
        return demo.copy()
    if not re.fullmatch('[a-f0-9]{32}', sid):
        raise ValueError('Pista desconocida')
    return json.loads((DATA/(sid+'.json')).read_text('utf-8'))

def save(song):
    temp = DATA/(song['id']+'.tmp')
    temp.write_text(json.dumps(song, ensure_ascii=False), 'utf-8')
    temp.replace(temp.with_suffix('.json'))

def discover(q):
    if not q.strip() or len(q)>180: raise ValueError('Escribe un título o artista.')
    url='https://api.audius.co/v1/tracks/search?'+urlencode(dict(query=q,app_name='BrisaKaraoke',limit=35))
    req=Request(url,headers={'User-Agent':'BrisaKaraoke/1.0 (Windows music player)','Accept':'application/json'})
    with urlopen(req,timeout=12) as r:
        tracks=json.loads(r.read(5000000))['data']
    result=[]
    for x in tracks:
        if not (x.get('is_streamable') and x.get('is_available') and (x.get('access') or {}).get('stream')): continue
        if any(x.get(k) for k in ('is_unlisted','is_delete','is_stream_gated','stream_conditions','stem_of','is_scheduled_release')): continue
        if not re.fullmatch('[a-zA-Z0-9_-]+',x['id']): continue
        if re.search(r'\b(instrumental|karaoke|backing track|no vocals|sin voz|acapella|a cappella)\b',x['title'],re.I): continue
        if not 30<=x['duration']<=1200: continue
        user=x['user']
        result.append(dict(id='online-'+x['id'],online=True,name=x['title'].strip(),artist=user['name'],
            verified=bool(user.get('is_verified')),seconds=x['duration'],lyrics='',
            page='https://audius.co/'+x['permalink'].lstrip('/')))
    return sorted(result,key=lambda x:not x['verified'])

def lookup(source, q):
    global last
    if not q.strip() or len(q)>180:
        raise ValueError('Escribe entre 1 y 180 caracteres.')
    if source=='music':
        url='https://musicbrainz.org/ws/2/recording?'+urlencode(dict(query=q,fmt='json',limit=20))
    else:
        url='https://lrclib.net/api/search?'+urlencode(dict(q=q))
    with remote:
        time.sleep(max(0, last+1.15-time.monotonic()))
        last=time.monotonic()
        req=Request(url, headers={'User-Agent':'BrisaKaraoke/1.0 (personal Windows karaoke player)', 'Accept':'application/json'})
        with urlopen(req,timeout=12) as res:
            data=json.loads(res.read(5000000))
    if source=='music':
        return [dict(name=x['title'], artist=''.join(a['name']+a.get('joinphrase','') for a in x.get('artist-credit',[])),
                     seconds=(x.get('length') or 0)/1000) for x in data['recordings']]
    return [dict(name=x['trackName'],artist=x['artistName'],seconds=x.get('duration'),
                 lyrics=x.get('syncedLyrics') or x.get('plainLyrics')) for x in data if x.get('syncedLyrics') or x.get('plainLyrics')]

class Player(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send(self, data, kind='application/json', code=200):
        if kind=='application/json':
            data=json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(data)

    def stream(self,sid,vocal=False):
        s=read(sid)
        path=ROOT/'City Lights.wav' if sid=='demo' else DATA/(sid+'.'+s['ext'])
        ext=s['ext']
        if vocal:
            ext=s.get('vocal')
            if ext not in TYPES: return self.send_error(404)
            path=DATA/(sid+'.voice.'+ext)
        with path.open('rb') as f:
            size=os.fstat(f.fileno()).st_size
            m=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''))
            start,end=(int(m[1]),min(size-1,int(m[2] or size-1))) if m else (0,size-1)
            if start>end:
                return self.send_error(416)
            self.send_response(206 if m else 200)
            if m: self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
            self.send_header('Content-Type',TYPES[ext])
            self.send_header('Accept-Ranges','bytes')
            self.send_header('Content-Length',str(end-start+1))
            self.end_headers()
            f.seek(start)
            while start<=end:
                b=f.read(min(65536,end-start+1))
                if not b: break
                self.wfile.write(b)
                start+=len(b)

    def handle_app(self):
        u=urlsplit(self.path)
        if self.headers.get('Host')!=self.server.host or not u.path.startswith(TOKEN):
            return self.send_error(403)
        self.server.active_at=time.monotonic()
        route=u.path[len(TOKEN):]
        if route=='ping':return self.send(True)
        if self.command=='GET':
            if route.startswith('listen/'):
                key=route[7:]
                if key not in self.server.allowed: return self.send_error(404)
                url='https://api.audius.co/v1/tracks/'+key[7:]+'/stream?app_name=BrisaKaraoke'
                headers={'User-Agent':'BrisaKaraoke/1.0 (Windows music player)'}
                rng=self.headers.get('Range','')
                if re.fullmatch(r'bytes=\d+-\d*',rng):headers['Range']=rng
                with urlopen(Request(url,headers=headers),timeout=20) as src:
                    if not src.headers.get_content_type().startswith('audio/'):return self.send_error(502)
                    self.send_response(src.status)
                    for field in ('Content-Type','Content-Length','Content-Range','Accept-Ranges'):
                        if src.headers.get(field):self.send_header(field,src.headers[field])
                    self.send_header('Cache-Control','no-store')
                    self.end_headers()
                    try: shutil.copyfileobj(src,self.wfile,65536)
                    except OSError: pass
                return
            if route.startswith('audio/'): return self.stream(route[6:])
            if route.startswith('voice/'): return self.stream(route[6:],True)
            if route=='library':
                with lock:
                    songs=[demo]+[read(p.stem) for p in sorted(DATA.glob('*.json'),key=lambda p:-p.stat().st_mtime)]
                return self.send(songs)
            if route in ('','app.js','voz.js','style.css'):
                return self.send((ROOT/(route or 'index.html')).read_bytes(),
                                 {'':'text/html','app.js':'text/javascript','voz.js':'text/javascript','style.css':'text/css'}[route]+'; charset=utf-8')
            return self.send_error(404)
        if self.headers.get('Origin')!='http://'+self.server.host:
            return self.send_error(403)
        n=int(self.headers.get('Content-Length','0'))
        if route in ('add','voice','saveguide'):
            name=Path(parse_qs(u.query)['name'][0])
            ext=name.suffix[1:].lower()
            if ext not in TYPES or not 0<n<=512*1024**2:
                raise ValueError('Formato no admitido o archivo vacío o mayor de 512 MB.')
            artist,_,title=name.stem.rpartition(' - ')
            sid=secrets.token_hex(16)
            s=dict(id=sid,ext=ext,name=title,artist=artist,lyrics='')
            file=DATA/(sid+'.'+ext)
            if route=='saveguide':
                base=read(parse_qs(u.query)['id'][0])
                if ext!='wav' or base.get('mixedFrom'): raise ValueError('Elige la pista base.')
                s.update(name=base['name']+' · Guía hablada',artist='Zira · Inglés sintético',
                         lyrics=base['lyrics'],mixedFrom=base['id'],guide=True)
            if route=='voice':
                sid=parse_qs(u.query)['id'][0]
                s=read(sid)
                if sid=='demo' or s.get('vocal'): raise ValueError('Ya hay una voz asociada o la pista es de solo lectura.')
                file=DATA/(sid+'.voice.'+ext)
                s['vocal']=ext
            try:
                with file.open('xb') as f:
                    while n:
                        b=self.rfile.read(min(n,65536))
                        if not b: raise ValueError('Importación interrumpida.')
                        f.write(b)
                        n-=len(b)
                with lock:
                    if route=='voice':
                        s=read(sid)
                        if s.get('vocal'): raise ValueError('Ya hay una voz asociada.')
                        s['vocal']=ext
                    save(s)
            except FileExistsError:
                raise ValueError('Ya existe una voz para esta pista.')
            except Exception:
                file.unlink(missing_ok=True)
                raise
            return self.send(s)
        if not 0<n<=2000000: raise ValueError('Texto demasiado largo.')
        body=json.loads(self.rfile.read(n))
        if route=='guide':
            base=read(body['id'])
            if base.get('mixedFrom'):raise ValueError('Selecciona la instrumental original.')
            return self.send(render(base['lyrics'],float(body['duration'])),'audio/wav')
        if route=='discover':
            tracks=discover(body['q'])
            self.server.allowed.update(x['id'] for x in tracks)
            return self.send(tracks)
        if route in ('music','lyrics'):
            return self.send(lookup(route,body['q']))
        with lock:
            sid=body['id']
            s=read(sid)
            if sid=='demo': raise ValueError('La demo es de solo lectura.')
            if route=='edit':
                s['lyrics']=str(body['lyrics'])
                save(s)
            elif route=='detach':
                ext=s.pop('vocal')
                if ext not in TYPES: raise ValueError('Formato desconocido')
                (DATA/(sid+'.voice.'+ext)).unlink(missing_ok=True)
                save(s)
            elif route=='remove':
                if s.get('vocal') in TYPES:
                    (DATA/(sid+'.voice.'+s['vocal'])).unlink(missing_ok=True)
                (DATA/(sid+'.'+s['ext'])).unlink(missing_ok=True)
                (DATA/(sid+'.json')).unlink()
            else: return self.send_error(404)
            self.send(s)

    def do_GET(self):
        try: self.handle_app()
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError): pass
        except HTTPError as e: self.send(dict(error=f'Servicio no disponible (HTTP {e.code}). Inténtalo más tarde.'),code=502)
        except ValueError as e: self.send(dict(error=str(e)),code=400)
        except Exception: self.send(dict(error='No se pudo completar la operación. Revisa el archivo o la conexión.'),code=500)
    do_POST=do_GET

def server():
    DATA.mkdir(parents=True,exist_ok=True)
    http=ThreadingHTTPServer(('127.0.0.1',0),Player)
    http.host='127.0.0.1:'+str(http.server_port)
    http.allowed=set()
    http.active_at=time.monotonic()
    return http

if __name__=='__main__':
    with server() as http:
        url='http://'+http.host+TOKEN
        background=sys.argv[1:2]==['--ventana']
        if background and len(sys.argv)>3:
            url+='#'+urlencode({'pista':sys.argv[2],'buscar':' '.join(sys.argv[3:])})
        if len(sys.argv)>1 and not background: url+='#'+urlencode({'buscar':' '.join(sys.argv[1:])})
        print('Brisa Karaoke | Cierra esta consola para terminar.\nPara volver a abrir la ventana, usa este enlace local:\n'+url)
        edge=Path(os.environ['ProgramFiles(x86)'])/'Microsoft/Edge/Application/msedge.exe'
        if edge.exists(): subprocess.Popen([str(edge),'--app='+url])
        else: webbrowser.open(url)
        try:
            if background:
                http.timeout=5
                while time.monotonic()-http.active_at<300:
                    http.handle_request()
            else: http.serve_forever()
        except KeyboardInterrupt: pass
