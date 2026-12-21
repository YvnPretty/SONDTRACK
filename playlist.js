let youtube
function loadPlayer(){
 if(window.YT?.Player)return Promise.resolve(window.YT)
 return youtube??=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const clear=()=>clearTimeout(deadline)
  const fail=()=>{clear();script.remove();youtube=null;reject(Error('No se pudo cargar el reproductor de YouTube.'))}
  const deadline=setTimeout(fail,10000)
  window.onYouTubeIframeAPIReady=()=>{clear();resolve(window.YT)}
  script.src='https://www.youtube.com/iframe_api';script.onerror=fail
  document.head.append(script)
 })
}
const norm=s=>s.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
export function install({make,button,link,modal,dialog,audio,api,parse,readText}){
 let cleanup=()=>{}
 const favorites=document.querySelector('#canciones')
 function list(){
  if(dialog.open)dialog.close()
  favorites.scrollIntoView({block:'nearest'})
 }
 function open(title,artist,id){
  cleanup();audio.pause()
  const playerBox=make('div','','song-player'),frame=make('div','')
  playerBox.append(frame)
  const status=make('p','Cargando reproductor oficial…')
  const lyrics=make('div','Agrega un LRC o pulsa «Buscar letra sincronizada».','song-lyrics')
  const controls=make('div','','song-controls')
  const file=make('input','');file.type='file';file.accept='.lrc';file.hidden=true
  let player,timer,cues=[],active=true,loading=false,line=-2
  const dispose=()=>{active=false;clearInterval(timer);player?.destroy();dialog.removeEventListener('close',dispose)}
  cleanup=dispose
  dialog.addEventListener('close',dispose,{once:true})
  function render(){
   const now=player?.getCurrentTime?.()
   if(!cues.length||!Number.isFinite(now))return
   let lo=0,hi=cues.length
   while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid][0]<=now)lo=mid+1;else hi=mid}
   const i=lo-1
   if(i!==line){line=i;lyrics.textContent=cues[i]?.[1]||'♪'}
  }
  function apply(text){
   const rows=parse(text)
   if(!rows.length)throw Error('Esa letra no contiene tiempos LRC.')
   cues=rows;line=-2;lyrics.textContent='♪';render()
  }
  file.onchange=async()=>{
   try{if(file.files[0])apply(await readText(file.files[0]))}
   catch(e){lyrics.textContent=e.message}
   finally{file.value=''}
  }
  controls.append(button('Buscar letra sincronizada',async()=>{
   if(loading)return
   const duration=player?.getDuration?.()
   if(!duration){lyrics.textContent='Pulsa reproducir y vuelve a buscar; así Brisa puede comparar la duración.';return}
   loading=true;lyrics.textContent='Buscando en LRCLIB…'
   try{
    const rows=await api('lyrics',{q:title+' '+artist})
    if(!active)return
    const best=rows.filter(x=>norm(x.name)===norm(title)&&norm(x.artist)===norm(artist)&&Math.abs(duration-x.seconds)<=3&&parse(x.lyrics).length)
      .sort((a,b)=>Math.abs(a.seconds-duration)-Math.abs(b.seconds-duration))[0]
    if(!best)throw Error('No encontré una letra sincronizada para esta versión. Puedes importar tu LRC.')
    apply(best.lyrics)
   }catch(e){if(active)lyrics.textContent=e.message}
   finally{loading=false}
  }),button('Importar LRC',()=>file.click()),file)
  modal(title+' · '+artist,playerBox,status,link('Abrir versión oficial en YouTube ↗','https://www.youtube.com/watch?v='+id),
   lyrics,controls,button('Volver a mis canciones',list))
  loadPlayer().then(YT=>{
   if(!active||!frame.isConnected)return
   player=new YT.Player(frame,{width:'100%',height:'100%',videoId:id,playerVars:{playsinline:1,origin:location.origin},
    events:{onReady:()=>{if(!active)return;status.textContent='';timer=setInterval(render,150)},
     onError:()=>{status.textContent='YouTube no permite reproducir aquí en esta sesión. Usa el enlace oficial.'}}})
  }).catch(e=>{if(active)status.textContent=e.message})
 }
 for(const track of favorites.querySelectorAll('a'))track.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||typeof dialog.showModal!=='function')return
  event.preventDefault()
  const title=track.querySelector('strong').textContent,artist=track.querySelector('span').textContent
  open(title==='Tokyo Drift'?'Tokyo Drift (Fast & Furious)':title,artist,new URL(track.href).searchParams.get('v'))
 })
}
