const demo = {id:'demo', name:'City Lights', artist:'Brisa · Demo original', ext:'wav'}
const sizes = 512 * 1024 ** 2
const urls = new WeakMap()
const catalog = 'https://api.audius.co/v1/tracks/'
const client = 'BrisaKaraoke'
let db
function open() {
 return db ||= new Promise((resolve,reject)=>{
  const r=indexedDB.open('brisa-karaoke',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('songs',{keyPath:'id'})
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
 })
}
async function record(method,value) {
 const handle=await open(),write=['put','delete'].includes(method)
 return new Promise((resolve,reject)=>{
  const tx=handle.transaction('songs',write?'readwrite':'readonly')
  const store=tx.objectStore('songs')
  const r=value===undefined?store[method]():store[method](value)
  tx.oncomplete=()=>resolve(r.result)
  tx.onabort=tx.onerror=()=>reject(tx.error||r.error||Error('No se pudo guardar en el navegador.'))
 })
}
function meta({file,voice,updated,...song}){return song}
function blob(file){
 if(!urls.has(file))urls.set(file,URL.createObjectURL(file))
 return urls.get(file)
}
function release(file){
 if(file&&urls.has(file)){URL.revokeObjectURL(urls.get(file));urls.delete(file)}
}
export async function source(song,voice=false){
 if(song.online)return catalog+encodeURIComponent(song.id.slice(7))+'/stream?app_name='+client
 if(song.id==='demo')return 'City%20Lights.wav'
 const s=await record('get',song.id),file=voice?s?.voice:s?.file
 if(!file)throw Error('No se encontró el audio en este navegador.')
 return blob(file)
}
async function json(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('El catálogo no respondió. Inténtalo de nuevo.')
 return r.json()
}
function validate(file,ext){
 if(!/^(mp3|wav|ogg|opus|flac|m4a|aac|webm)$/.test(ext)||!file?.size||file.size>sizes)
  throw Error('Formato no admitido, archivo vacío o mayor de 512 MB.')
}
export async function request(route,body){
 const [path,query]=route.split('?'),p=new URLSearchParams(query)
 if(path==='library'){
  const r=await fetch('City%20Lights.lrc')
  if(!r.ok)throw Error('No se pudo abrir la letra de la demo.')
  const local=await record('getAll').catch(()=>[])
  return [{...demo,lyrics:await r.text()},...local.sort((a,b)=>b.updated-a.updated).map(meta)]
 }
 if(path==='discover'){
  const rows=(await json(catalog+'search?'+new URLSearchParams({query:body.q,app_name:client,limit:35}))).data
  return rows.filter(x=>x.is_streamable&&x.is_available&&x.access?.stream&&/^[\w-]+$/.test(x.id)&&x.user&&
   !['is_unlisted','is_delete','is_stream_gated','stream_conditions','stem_of','is_scheduled_release'].some(k=>x[k])&&
   !/\b(instrumental|karaoke|backing track|no vocals|sin voz|acapella|a cappella)\b/i.test(x.title)&&
   x.duration>=30&&x.duration<=1200)
   .map(x=>({id:'online-'+x.id,online:true,name:x.title,artist:x.user.name,verified:!!x.user.is_verified,
    seconds:x.duration,lyrics:'',page:'https://audius.co/'+String(x.permalink).replace(/^\/+/, '')}))
   .sort((a,b)=>Number(b.verified)-Number(a.verified))
 }
 if(path==='lyrics-track'){
  if(!['1213','14348'].includes(String(body.id)))throw Error('Letra no disponible.')
  const x=await json('https://lrclib.net/api/get/'+body.id)
  return {name:x.trackName,artist:x.artistName,seconds:x.duration,lyrics:x.syncedLyrics||''}
 }
 if(path==='lyrics'){
  const rows=await json('https://lrclib.net/api/search?'+new URLSearchParams({q:body.q}))
  return rows.filter(x=>x.syncedLyrics||x.plainLyrics).map(x=>({name:x.trackName,artist:x.artistName,
   seconds:x.duration,lyrics:x.syncedLyrics||x.plainLyrics}))
 }
 if(path==='music'){
  const data=await json('https://musicbrainz.org/ws/2/recording?'+new URLSearchParams({query:body.q,fmt:'json',limit:20}))
  return data.recordings.map(x=>({name:x.title,artist:(x['artist-credit']||[]).map(a=>a.name+(a.joinphrase||'')).join(''),seconds:(x.length||0)/1000}))
 }
 const fileName=p.get('name')||'',ext=fileName.split('.').pop().toLowerCase()
 if(path==='add'){
  validate(body,ext)
  const stem=fileName.slice(0,-ext.length-1),sep=stem.lastIndexOf(' - ')
  const s={id:crypto.randomUUID(),ext,name:stem.slice(sep<0?0:sep+3),artist:sep<0?'':stem.slice(0,sep),lyrics:'',file:body,updated:Date.now()}
  await record('put',s);return meta(s)
 }
 const id=body?.id||p.get('id'),s=await record('get',id)
 if(!s)throw Error('No se encontró la pista.')
 if(path==='remove'){await record('delete',id);release(s.file);release(s.voice);return true}
 if(path==='edit')s.lyrics=String(body.lyrics||'').slice(0,400000)
 else if(path==='voice'){validate(body,ext);s.vocal=ext;s.voice=body}
 else if(path==='detach'){release(s.voice);delete s.vocal;delete s.voice}
 else throw Error('Esta función no está disponible en la edición web.')
 s.updated=Date.now();await record('put',s);return meta(s)
}
