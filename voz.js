const vocal=document.querySelector('#vocal')
let previousLevel=100
function displayName(s){return s.vocal?s.name.replace(/\s*\(instrumental\)$/i,''):s.name}
function firstLine(){return cues.find(c=>/[a-záéíóúñ0-9]/i.test(c[1]))?.[0]}
let voiceTicket=0
function voiceUI(){
 const ticket=++voiceTicket
 vocal.pause()
 vocal.removeAttribute('src')
 if(current.vocal){
  if(webMode)media(current,true).then(src=>{if(ticket===voiceTicket){vocal.src=src;vocal.load()}}).catch(err=>notify(err.message))
  else vocal.src='voice/'+current.id
 }
 vocal.load()
 $('#mixer').hidden=!current.vocal&&!current.mixedFrom
 for(const id of ['#vToggle','#level','#vPct'])$(id).hidden=!current.vocal
 $('#voiceMenu').hidden=current.id==='demo'||!!current.mixedFrom||!!current.online
 $('#voiceMenu').textContent=current.vocal?'Voz　▾':'Añadir voz'
 $('#title').textContent=displayName(current)
 $('#level').value=100
 previousLevel=100
 volume()
}
function syncVoice(force=false){
 if(!current?.vocal||!vocal.readyState||audio.seeking)return
 const t=audio.currentTime
 if(t>=vocal.duration){vocal.pause();return}
 if(force||Math.abs(vocal.currentTime-t)>.085)vocal.currentTime=t
 if(audio.paused||audio.readyState<3){vocal.pause();return}
 if(vocal.paused)vocal.play().catch(e=>{if(e.name!=='AbortError')notify('Pulsa pausa y reproduce de nuevo para activar la voz.')})
}
document.addEventListener('DOMContentLoaded',()=>{
 vocal.onloadedmetadata=()=>syncVoice(true)
 vocal.onerror=()=>{if(current?.vocal)notify('No se pudo abrir la voz. Revisa el archivo en «Voz».')}
 audio.onplaying=()=>syncVoice(true)
 audio.onwaiting=audio.onseeking=()=>vocal.pause()
 audio.onended=()=>vocal.pause()
 setInterval(()=>{if(!audio.paused&&audio.readyState>=3&&!vocal.seeking)syncVoice()},250)
 $('#level').oninput=volume
 $('#vToggle').onclick=()=>{
  const level=$('#level')
  if(+level.value){previousLevel=+level.value;level.value=0}else level.value=previousLevel
  volume()
 }
 $('#jump').onclick=()=>{
  if(!audio.readyState)return notify('Espera a que se cargue la canción.')
  audio.currentTime=Math.max(0,(firstLine()||0)+shift-.4)
 if(current.vocal&&!+$('#level').value)$('#vToggle').click()
  play()
 }
 $('#voiceMenu').onclick=()=>{
  if(!current.vocal)return modal('Añadir voz',make('p','Elige una grabación de la voz aislada, como vocals.opus, que empiece en el mismo punto que la instrumental.'),
   button('Elegir pista vocal',()=>$('#voiceFile').click(),'primary'),
   ...(webMode?[link('Guía hablada: descargar edición Windows ↗','https://github.com/YvnPretty/SONDTRACK/archive/refs/heads/main.zip')]:[make('p','Para practicar la pronunciación, Windows puede leer en inglés las frases de tu LRC guardado. Se creará una copia con música y voz sintética hablada.'),
   button('Crear guía hablada en inglés',()=>createGuide(current))]),
   make('p','Si tienes la canción completa con voz y música, usa «Importar audio».'))
  modal('Voz de la canción',make('p','Usa el control «Con voz» para alternar entre la mezcla y la instrumental. El volumen de voz se ajusta por separado.'),
   button('Desvincular voz…',()=>modal('Desvincular voz',make('p','Se eliminará solo la copia de la voz en Brisa. Se conservarán la instrumental y la letra.'),
   button('Confirmar',async()=>{
    const s=current;vocal.pause();vocal.removeAttribute('src');vocal.load()
    try{const updated=await api('detach',{id:s.id});delete s.vocal;Object.assign(s,updated);dialog.close()}
    finally{if(s===current){voiceUI();library()}}
   }))))
 }
 $('#voiceFile').onchange=async e=>{
  const f=e.target.files[0],s=current;e.target.value=''
  if(!f)return
  const probe=new Audio(),url=URL.createObjectURL(f)
  try{
   await new Promise((resolve,reject)=>{probe.onloadedmetadata=resolve;probe.onerror=()=>reject(Error('No se puede reproducir este formato de voz.'));probe.src=url})
   if(s!==current)return
   Object.assign(s,await api('voice?id='+s.id+'&name='+encodeURIComponent(f.name),f))
   if(s===current){dialog.close();voiceUI();library();notify('Voz vinculada a la instrumental.')}
  }finally{URL.revokeObjectURL(url)}
 }
})

// Mezcla la voz y la base en un WAV estéreo para que compartan un solo reloj.
async function createGuide(song){
 if(!parse(song.lyrics).length||!audio.duration)return notify('Carga el audio y guarda una letra LRC antes de crear la guía.')
 const duration=audio.duration
 if(duration>900)return notify('La duración máxima es de 15 minutos.')
 const status=make('p','Preparando la voz en Windows…')
 modal('Guía en inglés',status)
 try{
  const response=await fetch('guide',{method:'POST',body:JSON.stringify({id:song.id,duration})})
  if(!response.ok)throw Error((await response.json()).error)
  status.textContent='Mezclando la voz y la música…'
  const rate=32000,ctx=new OfflineAudioContext(2,1,rate)
  const voice=await ctx.decodeAudioData(await response.arrayBuffer())
  const music=await ctx.decodeAudioData(await (await fetch('audio/'+song.id)).arrayBuffer())
  const v=voice.getChannelData(0),l=music.getChannelData(0),r=music.getChannelData(music.numberOfChannels-1)
  const bytes=4*l.length,buf=new ArrayBuffer(44+bytes),view=new DataView(buf)
  const str=(i,t)=>[...t].forEach((x,j)=>view.setUint8(i+j,x.charCodeAt(0)))
  const u32=(i,n)=>view.setUint32(i,n,true),u16=(i,n)=>view.setUint16(i,n,true)
  str(0,'RIFF');u32(4,36+bytes);str(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,2)
  u32(24,rate);u32(28,rate*4);u16(32,4);u16(34,16);str(36,'data');u32(40,bytes)
  function gain(a,target){
   let power=0,count=0
   for(let i=0;i<a.length;i+=4)if(Math.abs(a[i])>.009){power+=a[i]*a[i];count++}
   if(!count)throw Error('Una de las pistas no tiene señal de audio.')
   return Math.min(6,target/Math.sqrt(power/count))
  }
  const vg=gain(v,.22),mg=gain(l,.16)
  let env=0
  for(let i=0;i<l.length;i++){
   const speech=(v[i]||0)*vg
   env=Math.max(env*.99975,Math.min(1,Math.abs(speech)*4))
   const m=mg*(1-.34*env)
   view.setInt16(44+4*i,Math.tanh(l[i]*m+speech)*32760,true)
   view.setInt16(46+4*i,Math.tanh(r[i]*m+speech)*32760,true)
  }
  const copy=await api('saveguide?name=guia.wav&id='+song.id,new File([buf],'guia.wav'))
  songs.unshift(copy);library()
  if(status.isConnected&&dialog.open){dialog.close();$('#filter').value='';select(copy)}
  notify('Guía hablada guardada en la biblioteca.')
  return copy
 }catch(err){status.textContent=err.message;notify(err.message)}
}
