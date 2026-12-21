const $=s=>document.querySelector(s), audio=$('audio'), dialog=$('dialog'), pane=$('#body')
let songs=[], current, cues=[], shift=0, lastLine, timer, mediaRequest=0
const webMode=!['127.0.0.1','localhost','[::1]'].includes(location.hostname)
const web=webMode?import('./web.js?v=letra-oficial'):null
if(!webMode)$('#canciones').hidden=true
async function media(s,voice=false){
 return webMode?(await web).source(s,voice):(voice?'voice/':s.online?'listen/':'audio/')+s.id
}
function notify(msg){
 clearTimeout(timer); $('#notice').textContent=msg
 timer=setTimeout(()=>$('#notice').textContent='',4800)
}
async function api(route,body){
 if(webMode)return (await web).request(route,body)
 let r
 try{
  r=await fetch(route,body?{method:'POST',body:body instanceof File?body:JSON.stringify(body)}:{})
  $('#offline').hidden=true
 }catch{
  if(body instanceof File&&await connected())throw Error('No se pudo leer el archivo. Comprueba que esté descargado y vuelve a seleccionarlo.')
  $('#offline').hidden=false
  throw Error($('#offline').textContent)
 }
 const data=await r.json()
 if(!r.ok) throw Error(data.error)
 return data
}
async function connected(){
 if(webMode)return true
 try{const r=await fetch('ping',{cache:'no-store',signal:AbortSignal.timeout(5000)});return r.ok&&await r.json()===true}
 catch{return false}
}
async function heartbeat(){$('#offline').hidden=await connected()}
setInterval(heartbeat,30000)
window.addEventListener('focus',heartbeat)
window.addEventListener('unhandledrejection',e=>notify(e.reason.message))
function make(tag,text,cls){
 const el=document.createElement(tag); el.textContent=text
 if(cls)el.className=cls
 return el
}
function button(label,fn,cls){
 const b=make('button',label,cls); b.onclick=fn; return b
}
function fmt(v){v=Math.floor(v||0);return Math.floor(v/60)+':'+String(v%60).padStart(2,'0')}
function parse(text){
 const list=[],offset=Number(text.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]||0)/1000
 const stamp=/\[(\d+):([0-5]?\d)(?:[.:](\d{1,3}))?\]/g
 for(const row of text.split(/\r?\n/)){
  const words=row.replace(stamp,'').replace(/<\d+:\d+(?:\.\d+)?>/g,'').trim()
  for(const [,m,s,f] of row.matchAll(stamp))list.push([60*m+Number(s)+Number('0.'+(f||0))-offset,words||'♪'])
 }
 return list.sort((a,b)=>a[0]-b[0])
}
function draw(){
 const t=audio.currentTime
 $('#now').textContent=fmt(t);$('#seek').value=t
 if(!cues.length)return
 let lo=0,hi=cues.length
 while(lo<hi){let mid=(lo+hi)>>1;if(cues[mid][0]<=t-shift)lo=mid+1;else hi=mid}
 if(lo===lastLine)return
 lastLine=lo
 const el=$('#lines')
 el.replaceChildren(...[lo-2,lo-1,lo].map((i,j)=>make('div',cues[i]?.[1]||(j===1?'♪':'\u00a0'),j===1?'lit':'')))
 const lit=el.children[1]
 if(el.scrollHeight>el.clientHeight)el.scrollTop=lit.offsetTop-el.offsetTop+(lit.offsetHeight-el.clientHeight)/2
}
function words(){
 cues=parse(current.lyrics);lastLine=null
 const preset=timingFor(current)
 if(preset&&!current.manualTiming&&cues.length>=3){
  const gap=cues[1][0]-cues[0][0]
  if(Math.abs(gap-4.6)<.35&&Math.abs(cues[0][0]-5)<.7)shift=Math.round((preset.first-cues[0][0])*10)/10
 }
 $('#jump').hidden=firstLine()===undefined
 $('#tag').textContent=current.estimated?'≈  TIEMPOS ESTIMADOS':cues.length?'●  SINCRONIZADA':current.lyrics?'TEXTO LIBRE':'SIN LETRA'
 $('#timing').hidden=!cues.length; $('#lines').className=cues.length?'':'plain'
 $('#lines').textContent=cues.length?'':current.lyrics||'Usa «Letra» para añadir un archivo o buscar la letra.'
 $('#lines').scrollTop=0
 adjust(0)
}
function adjust(delta){
 if(delta)current.manualTiming=true
 shift=Math.round((shift+delta)*10)/10
 $('#shift').textContent='Letra  '+(shift>0?'+':'')+shift.toFixed(1)+' s'
 draw()
}
$('#minus').onclick=()=>adjust(-.2);$('#plus').onclick=()=>adjust(.2)
function versionNote(s){
 if(/\b(screwed|slowed|sped up|nightcore|chopped)\b/i.test(s.name))return 'Velocidad modificada'
 if(/\b(remix|rmx|rework|cover|remake|bootleg|mashup|flip|edit|tribute|karaoke|instrumental)\b/i.test(s.name))return 'Versión alternativa'
 return ''
}
function credit(s){
 return [versionNote(s), 'Publicado por '+s.artist, s.verified?'Perfil verificado':'Perfil sin verificar'].filter(Boolean).join(' · ')
}
function row(s,fn){
 const b=button('',fn,'result'),d=make('div',s.vocal?displayName(s)+' · Mezclador':s.name)
 d.append(make('span',(s.online?credit(s):s.artist||s.ext?.toUpperCase()||'')+(s.seconds?' · '+fmt(s.seconds):'')))
 b.append(make('em','♫'),d);return b
}
function norm(s){return s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()}
function library(){
 const list=songs.filter(s=>matches(s,$('#filter').value))
 $('#count').textContent=list.length
 const nav=$('nav');nav.replaceChildren()
 for(const s of list){
  const b=row(s,()=>select(s,true));b.classList.toggle('active',s===current);nav.append(b)
 }
 if(!list.length)nav.append(button('Buscar en línea',()=>discover($('#filter').value)))
}
$('#filter').oninput=library
async function select(s,start=false){
 const ticket=++mediaRequest
 if(webMode){
  audio.pause()
  const src=await media(s)
  if(ticket!==mediaRequest)return
  audio.src=src
 }else audio.src=(s.online?'listen/':'audio/')+s.id
 s.manualTiming=false
 current=s;shift=0
 $('#source').hidden=!s.online
 if(s.online)$('#source').href=s.page
 $('#title').textContent=s.name;$('#artist').textContent=s.online?credit(s)+' · Voz sin confirmar':s.artist||s.ext.toUpperCase()
 $('#remove').hidden=s.id==='demo'||!!s.online;$('#end').textContent='0:00'
 voiceUI();library();words();if(start)play()
}
function play(){audio.play().catch(e=>{if(e.name!=='AbortError')audio.onerror()})}
audio.onerror=()=>notify(current?.online?'Audius no pudo reproducir esta versión. Elige otra en «Buscar y cantar».':'Audio no disponible o formato incompatible.')
audio.onloadedmetadata=()=>{$('#end').textContent=fmt(audio.duration);$('#seek').max=audio.duration}
audio.onplay=()=>{$('#play').textContent='Ⅱ';automatic(current)}
audio.onpause=()=>{vocal.pause();$('#play').textContent='▶'}
audio.ontimeupdate=draw
audio.onseeked=()=>{draw();syncVoice(true)}
setInterval(()=>{if(!audio.paused)draw()},60)
$('#seek').oninput=e=>{if(audio.duration)audio.currentTime=+e.target.value;draw()}
$('#play').onclick=()=>audio.paused?play():audio.pause()
$('#stop').onclick=()=>{audio.pause();audio.currentTime=0;draw()}
function skip(n){
 const queue=current.online&&online.includes(current)?online:songs
 select(queue[(queue.indexOf(current)+n+queue.length)%queue.length],true)
}
$('#prev').onclick=()=>skip(-1);$('#next').onclick=()=>skip(1)
function volume(){
 const master=$('#vol').value/100,level=+$('#level').value
 audio.volume=master*(current?.vocal&&level ? .8 : 1)
 vocal.volume=Math.min(1,master*level/125);vocal.muted=audio.muted
 $('#percent').textContent=audio.muted?'0%':$('#vol').value+'%'
 $('#mute').textContent=audio.muted?'Activar':'Vol.'
 $('#vPct').textContent=level+'%'
 $('#vToggle').textContent=level?'Con voz':'Sin voz'
 $('#vToggle').classList.toggle('primary',!!level)
}
$('#vol').oninput=()=>{audio.muted=false;volume()}
$('#mute').onclick=()=>{audio.muted=!audio.muted;volume()};volume()
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.body.requestFullscreen?.()
document.onkeydown=e=>{
 if(dialog.open||e.target.matches('input,textarea')||e.ctrlKey||e.altKey)return
 if(e.code==='Space'){e.preventDefault();$('#play').click()}
 if(e.code==='KeyF')$('#full').click()
 if(e.code==='ArrowLeft'||e.code==='ArrowRight')audio.currentTime+=e.code==='ArrowLeft'?-5:5
}
function modal(title,...items){
 $('#heading').textContent=title;pane.replaceChildren(...items)
 if(!dialog.open)dialog.showModal()
}
$('#close').onclick=()=>dialog.close()
$('#remove').onclick=()=>modal('Quitar de la biblioteca',make('p','Se eliminarán la copia local de «'+current.name+'» y su letra. El archivo original se conserva.'),
 button('Quitar copia',async()=>{
  const s=current;await select(demoSong());dialog.close()
  await api('remove',{id:s.id});songs=songs.filter(x=>x!==s);library()
 }))
function demoSong(){return songs.find(x=>x.id==='demo')}
$('#add').onclick=()=>$('#files').click()
function audioName(name){
 return name.replace(/(?:\s*(?:\((?:audio|official audio|\d+\s*kbps)\)|\[[^\]]+\.(?:org|net|com)\]))+(?=\.[^.]+$)/i,'')
}
async function readText(f){
 if(f.size>400000)throw Error('Letra demasiado grande. Máximo 400 KB.')
 const t=await f.text()
 return t.includes('\ufffd')?new TextDecoder('windows-1252').decode(await f.arrayBuffer()):t
}
$('#files').onchange=async e=>{
 const files=[...e.target.files];e.target.value=''
 const isText=f=>/\.(lrc|txt)$/i.test(f.name),stem=f=>audioName(f.name).replace(/\.[^.]+$/,'').toLowerCase()
 const tracks=files.filter(f=>!isText(f))
 if(!tracks.length)return notify('Selecciona audio o usa «Letra» para cargar un texto.')
 if(!await connected()){ $('#offline').hidden=false;return modal('Conexión local interrumpida',make('p',$('#offline').textContent)) }
 $('#add').disabled=true
 let added=0,errors=[]
 for(const f of tracks){
  try{
   const s=await api('add?name='+encodeURIComponent(audioName(f.name)),f)
   songs.unshift(s);added++
   const l=files.find(x=>isText(x)&&stem(x)===stem(f)&&/\.lrc$/i.test(x.name))||files.find(x=>isText(x)&&stem(x)===stem(f))
   if(l)Object.assign(s,await api('edit',{id:s.id,lyrics:await readText(l)}))
  }catch(err){errors.push(f.name+' · '+err.message)}
 }
 $('#add').disabled=false
 if(added){$('#filter').value='';select(songs[0])}
 if(errors.length)modal('Revisar importación',...errors.map(x=>make('p',x)))
 else notify('Pistas añadidas · '+added)
}
function editor(t){
 const area=make('textarea',t);area.placeholder='Pega la letra aquí…';area.setAttribute('aria-label','Letra')
 const s=current
 modal('Editar letra',area,button('Guardar letra',async()=>{
  if(s.online){s.lyrics=area.value.trim();s.estimated=false}
  else Object.assign(s,await api('edit',{id:s.id,lyrics:area.value.trim()}))
  if(current===s)words();dialog.close()
 },'primary'),make('p',s.online?'Para audio en línea, el texto solo se mantiene durante esta sesión.':'Se sustituirá la letra de esta pista. Usa solo textos que puedas utilizar.'))
}
$('#textfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)editor(await readText(f))}
$('#words').onclick=()=>{
 if(current.id==='demo')return modal('Letra de la demo',make('p','Esta pista de ejemplo es de solo lectura. Importa tu audio para editar sus letras.'),make('pre',current.lyrics))
 modal('Letra de la canción',button('Abrir archivo LRC o TXT',()=>$('#textfile').click(),'primary'),
 button('Pegar o editar texto',()=>editor(current.lyrics)),button('Buscar en LRCLIB',()=>search(true)))
}
function link(text,url){const a=make('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function search(lyrics=false,term=''){
 const form=make('form',''),q=make('input',''),results=make('div','')
 q.type='search';q.required=true;q.maxLength=180;q.placeholder='Título y artista'
 q.value=term||(lyrics?current.name+' '+current.artist:'')
 const submit=make('button','Buscar','primary')
 form.append(q,submit)
 const info=lyrics?'LRCLIB recibe tu consulta. El idioma y los permisos varían. Elige una versión autorizada y revisa la letra antes de guardarla.':'MusicBrainz recibe tu consulta y devuelve títulos y artistas, sin audio. Importa una grabación propia para cantar.'
 modal(lyrics?'Buscar letra':'Buscar canciones',make('p',info),form,results)
 q.focus()
 form.onsubmit=async e=>{
  e.preventDefault();const value=q.value.trim();if(!value)return
  submit.disabled=true;results.textContent='Buscando…'
  try{
   const data=await api(lyrics?'lyrics':'music',{q:value})
   results.textContent=data.length?'':'Sin resultados. Prueba con otro título.'
   for(const s of data){
    const b=row(s,()=>lyrics?editor(s.lyrics):modal(s.name,make('p',s.artist),make('p','Ficha sin audio. Puedes importar una copia que ya tengas.'),
    button('Importar audio',()=>{dialog.close();$('#add').click()}),button('Volver',()=>search(false,value))))
    if(lyrics)b.append(make('small',parse(s.lyrics).length?'LRC':'TXT'))
    results.append(b)
   }
  }catch(err){results.textContent=err.message}
  finally{
   submit.disabled=false
   if(!lyrics)results.append(make('p',''),link('Repetir búsqueda en la web de MusicBrainz ↗','https://musicbrainz.org/search?type=recording&query='+encodeURIComponent(value)))
  }
 }
}
let online=[],lastQuery='',localLyrics=false,strictProfiles=false,allTracks=[]
// Ajustes de reproducción por grabación. Las demás versiones conservan sus tiempos.
const timingProfiles={}
function timingFor(s){
 const profile=timingProfiles[s.id]
 return profile&&s.online&&s.seconds===profile.seconds?profile:null
}
const key=s=>norm(s).replace(/\./g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function matches(s,q){
 const hay=key(s.name+' '+s.artist)
 return key(q).split(' ').every(x=>hay.includes(x))
}
function trackTitle(name){
 return name.split(/\s+[-–—]\s+/).pop().replace(/\s*[(\[]feat\.?.*$/i,'').trim()
}
function timeScale(text,ratio){
 return text.replace(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g,(_,m,s,f)=>{
  const ticks=Math.round((60*m+Number(s)+Number('0.'+(f||0)))*100*ratio)
  return '['+Math.floor(ticks/6000)+':'+String(Math.floor(ticks/100)%60).padStart(2,'0')+'.'+String(ticks%100).padStart(2,'0')+']'
 })
}
async function automatic(s){
 if(!s||s.lyrics||s.pending||s.attempted||!(s.online? s.auto:localLyrics))return
 s.pending=true
 if(s===current)$('#lines').textContent='Buscando la letra en LRCLIB…'
 try{
  if(!s.seconds&&!audio.duration)await new Promise(resolve=>{
   audio.addEventListener('loadedmetadata',resolve,{once:true});setTimeout(resolve,6000)
  })
  if(current!==s)return
  const seconds=s.seconds||audio.duration
  const slow=s.online&&s.name.match(/^(.+?)\s+#(?:screwed|slowed)\s*\(feat\.?\s+([^)]+)\)$/i)
  const preset=timingFor(s)
  const title=slow?slow[1]:trackTitle(s.name),artist=preset?.artist||(slow?slow[2]:s.artist)
  const list=await api('lyrics',{q:(title+' '+artist).trim().slice(0,180)})
  const candidates=list.filter(x=>key(trackTitle(x.name))===key(title)&&
   (!artist||key(x.artist)===key(artist)||key(x.artist).startsWith(key(artist)+' '))&&
   (Math.abs(seconds-x.seconds)<=3||slow&&seconds/x.seconds>=1&&seconds/x.seconds<=1.4))
  const weight=x=>{
   const timeline=parse(x.lyrics)
   if(preset&&timeline.length&&Math.abs(timeline[0][0]-preset.reference)<.005)return -1
   return Math.abs(seconds-x.seconds)+(timeline.length?0:10)
  }
  candidates.sort((a,b)=>weight(a)-weight(b))
  if(!s.lyrics&&candidates.length){
   const match=candidates[0]
   s.estimated=!!(slow&&Math.abs(seconds-match.seconds)>3&&parse(match.lyrics).length)
   s.lyrics=s.estimated?timeScale(match.lyrics,seconds/match.seconds):match.lyrics
  }
  s.attempted=true
  if(current===s){
   words()
   if(!s.lyrics)$('#lines').textContent='No hay una letra que coincida con esta versión. Prueba «Letra» para elegir otra.'
  }
 }catch(e){
  if(current===s&&!s.lyrics)$('#lines').textContent='LRCLIB no respondió. Puedes volver a buscar desde «Letra».'
 }finally{s.pending=false}
}
function discover(value=''){
 const form=make('form',''),q=make('input',''),results=make('div',''),status=make('p','')
 q.type='search';q.required=true;q.maxLength=180;q.placeholder='Título o artista';q.value=value||lastQuery
 const go=make('button','Buscar','primary')
 form.append(q,go)
 const local=make('label',''),box=make('input','')
 box.type='checkbox';box.checked=localLyrics
 box.onchange=()=>{localLyrics=box.checked}
 local.append(box,' Buscar también letras de mis archivos locales en LRCLIB al reproducir')
 const profileLabel=make('label',''),profile=make('input','')
 profile.type='checkbox';profile.checked=strictProfiles
 profileLabel.append(profile,' Solo perfiles verificados y sin versiones alternativas identificadas en Audius')
 const caveat=make('p','La insignia identifica al perfil que publica. No confirma la voz ni la grabación original.')
 profile.onchange=()=>{
  strictProfiles=profile.checked
  if(lastQuery&&q.value.trim()===lastQuery)renderSearch()
 }
 const info=make('p','Audius recibe la búsqueda. Al reproducir, Brisa consulta título y artista en LRCLIB. Puede haber remixes, instrumentales o canciones sin letra. ')
 info.append(link('Condiciones','https://audius.co/documents/ApiTerms.pdf'),' · ',link('Privacidad','https://audius.co/documents/PrivacyPolicy.pdf'))
 const drawResults=(list)=>{
  results.replaceChildren()
  for(const s of list){
   const b=row(s,()=>{dialog.close();if(s.online)s.auto=true;select(s,true)})
   b.title=s.name+' · '+(s.online?credit(s):s.artist)
   b.append(make('small',s.online?'▶ AUDIUS':'▶ LOCAL'))
   results.append(b)
  }
 }
 function localList(){return songs.filter(s=>matches(s,q.value)&&s.id!=='demo').sort((a,b)=>Number(!!b.mixedFrom)-Number(!!a.mixedFrom))}
 q.oninput=()=>{drawResults(q.value?localList():[]);status.textContent='Pulsa Buscar para consultar Audius.'}
 function renderSearch(){
  const here=localList()
  online=allTracks.filter(s=>!strictProfiles||s.verified&&!versionNote(s)&&matches(s,lastQuery))
  drawResults([...here.filter(s=>s.mixedFrom||s.vocal),...online,...here.filter(s=>!s.mixedFrom&&!s.vocal)])
  status.textContent=online.length?'Elige una versión para escucharla.':strictProfiles&&allTracks.length?'Ningún resultado de Audius cumple el filtro.':'Sin audio público en Audius para esta consulta. Prueba con menos palabras.'
 }
 if(lastQuery&&q.value===lastQuery)renderSearch()
 else if(q.value)q.oninput()
 form.onsubmit=async e=>{
  e.preventDefault()
  const term=q.value.trim();if(!term)return
  const here=localList()
  drawResults(here);status.textContent='Buscando en Audius…';go.disabled=true
  try{
   const all=await api('discover',{q:term})
   if(q.value.trim()!==term||!pane.contains(form))return
   lastQuery=term;allTracks=all.sort((a,b)=>Number(matches(b,term))-Number(matches(a,term)))
   renderSearch()
  }catch(e){status.textContent='Audius · '+e.message}
  finally{go.disabled=false}
 }
 modal('Buscar y cantar',form,profileLabel,caveat,status,results,local,info,button('Consultar fichas sin audio · MusicBrainz',()=>search(false,q.value)))
 dialog.scrollTop=0;q.focus();q.select()
}
$('#discover').onclick=()=>discover($('#filter').value)
$('#filter').onkeydown=e=>{if(e.key==='Enter')discover(e.target.value)}
$('#help').onclick=()=>modal('Guía rápida',
 make('p','Para oír al cantante, importa la canción completa o vincula una pista vocal a la instrumental con «Añadir voz». «Ir a la voz» salta a la primera frase del LRC.'),
 make('p','1. Importa audio junto a un LRC o TXT del mismo nombre. Se guardan copias locales.'+(webMode?' En la edición web se guardan en este navegador.':'')+''),
 make('p','2. Pulsa «Letra» en tu pista para buscar, pegar o reemplazar la letra. El texto sin tiempos se desplaza a mano.'),
 make('p','3. Usa − o + para adelantar o retrasar la letra. Espacio pausa, las flechas saltan 5 segundos y F amplía la pantalla.'),
 make('p','Para buscar grabaciones libres, comprueba la licencia y los créditos de cada archivo.'),
 link('Explorar audio en Wikimedia Commons ↗','https://commons.wikimedia.org/wiki/Special:MediaSearch?type=audio'),
 link('Explorar canciones en inglés en Wikisource ↗','https://en.wikisource.org/wiki/Category:Songs'))
function sky(){
 const c=$('canvas'),w=c.width=c.clientWidth*2,h=c.height=c.clientHeight*2,g=c.getContext('2d')
 for(let i=0;i<145;i++){g.fillStyle='rgba(255,240,238,'+Math.random()*.55+')';g.beginPath();g.arc(Math.random()*w,Math.random()*h,Math.random()*2.3,0,7);g.fill()}
 for(let i=0;i<24;i++){
  g.strokeStyle='rgba(255,182,204,'+(.06+i*.006)+')';g.lineWidth=1.7;g.beginPath()
  for(let j=0;j<=400;j++){
   const x=j/400
   g.lineTo(w*x,h*(.82+.006*i+.076*Math.sin(7*x+i*.097)+.05*Math.cos(12*x-i*.065)))
  }g.stroke()
 }
}
new ResizeObserver(sky).observe($('article'))
async function init(){
 songs=await api('library')
 await select(songs.find(x=>x.id!=='demo')||demoSong())
 const params=new URLSearchParams(location.hash.slice(1)),query=params.get('buscar')
 if(query&&params.has('pista')){
  const tracks=await api('discover',{q:query})
  const match=tracks.find(s=>s.id===params.get('pista'))
  if(match){
   online=allTracks=tracks;lastQuery=query;match.auto=true
   select(match);await automatic(match)
   return
  }
 }
 if(query){discover(query);$('form').requestSubmit()}
}
if(webMode)import('./playlist.js?v=buscar-video').then(({install})=>install({make,button,link,modal,dialog,audio,api,parse,readText,original:discover}))
 .catch(()=>notify('Mis canciones no se pudo cargar.'))
init().catch(err=>notify(err.message||'No se pudo iniciar Brisa.'))
