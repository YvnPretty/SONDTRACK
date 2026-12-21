import {createLyrics} from './stage-lyrics.js?v=letra-oficial'
const releases=[
 {video:'rYEDA3JcQqw',audio:'3XcxRQ4aKsc',lyric:1213},
 {video:'kXYiU_JCYtU',audio:'5qZQEq_C3vc',lyric:14348},
]
import {mountSearch} from './video-search.js?v=buscar-video'
let youtube
function loadPlayer(){
 if(window.YT?.Player)return Promise.resolve(window.YT)
 return youtube??=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const clear=()=>clearTimeout(deadline)
  const fail=()=>{clear();script.remove();youtube=null;reject(Error('No se pudo cargar YouTube aquí.'))}
  const deadline=setTimeout(fail,10000)
  window.onYouTubeIframeAPIReady=()=>{clear();resolve(window.YT)}
  script.src='https://www.youtube.com/iframe_api';script.onerror=fail
  document.head.append(script)
 })
}
export function install({make,button,link,modal,dialog,audio,api,parse,readText,original}){
 const favorites=document.querySelector('#canciones')
 let cleanup=()=>{}
 function open(title,artist,id){
  cleanup();audio.pause()
  const video=make('div','','stage-video'),playerBox=make('div','','song-player'),frame=make('iframe','')
  const deck=make('div','','stage-deck'),status=make('p','Cargando YouTube…','stage-note')
  const official=link('Abrir en YouTube ↗','https://www.youtube.com/watch?v='+id)
  const params=new URLSearchParams({enablejsapi:1,playsinline:1,fs:0,origin:location.origin})
  frame.src='https://www.youtube.com/embed/'+id+'?'+params
  frame.title=title+' · '+artist
  frame.referrerPolicy='strict-origin-when-cross-origin'
  frame.allow='encrypted-media; picture-in-picture'
  status.setAttribute('role','status')
  let player,timer,active=true,failed=false
  const release=releases.find(x=>x.video===id||x.audio===id)
  const lyrics=createLyrics({make,button,api,parse,readText,title,artist,lyricId:release?.lyric,videoVersion:id===release?.video,player:()=>player,active:()=>active,canPlay:()=>!failed})
  const dispose=()=>{
   active=false;clearInterval(timer);player?.destroy()
   dialog.removeEventListener('close',onClose)
  }
  const onClose=()=>{dispose();dialog.classList.remove('karaoke-stage')}
  const unavailable=()=>{
   if(!active)return
   failed=true;status.textContent='YouTube no pudo reproducir el video dentro de Brisa.';lyrics.unavailable()
  }
  const back=button('Volver a canciones',()=>dialog.close())
  cleanup=dispose;dialog.addEventListener('close',onClose,{once:true})
  playerBox.append(frame);const sources=make('div','','stage-sources')
  sources.append(official);video.append(playerBox,status,sources)
  if(id===release?.video)sources.append(button('Usar audio oficial',()=>open(title,artist,release.audio),'stage-alternate'))
  if(id===release?.audio)sources.append(button('Volver al videoclip',()=>open(title,artist,release.video),'stage-alternate'))
  deck.append(video,lyrics.box)
  dialog.classList.add('karaoke-stage')
  modal(artist?title+' · '+artist:title,deck,back)
  loadPlayer().then(YT=>{
   if(!active||!frame.isConnected)return
   player=new YT.Player(frame,{
    events:{
     onReady:()=>{if(!active)return;status.textContent='';timer=setInterval(lyrics.render,125)},
     onStateChange:()=>{if(active&&!failed)lyrics.render()},
     onError:unavailable,
    },
   })
  }).catch(()=>{
   if(!active)return
   failed=true
   status.textContent='El video sigue disponible; la sincronización de YouTube no se conectó.'
   lyrics.unavailable()
  })
 }
 for(const track of favorites.querySelectorAll('a'))track.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||typeof dialog.showModal!=='function')return
  event.preventDefault()
  const title=track.querySelector('strong').textContent,artist=track.querySelector('span').textContent
  open(title==='Tokyo Drift'?'Tokyo Drift (Fast & Furious)':title,artist,new URL(track.href).searchParams.get('v'))
 })
 mountSearch({make,button,link,modal,dialog,open,original,favorites})
}
