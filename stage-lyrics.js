const norm=s=>s.normalize('NFD').toLowerCase().replace(/\b(?:feat\.?|ft\.?|featuring)\b.*$/i,'').replace(/[^\p{L}\p{N}]/gu,'')
export function createLyrics({make,button,api,parse,readText,title,artist,lyricId,videoVersion,player,active,canPlay}){
 const box=make('section','','stage-words'), badge=make('p','LETRA DESACTIVADA','stage-label')
 const before=make('p','','stage-context'), now=make('p','Activa la letra para cantar.','stage-current')
 const after=make('p','','stage-context'), message=make('p','','stage-note'), file=make('input','')
 const controls=make('div','','stage-tools'), offsets=make('div','','stage-offsets')
 let cues=[],enabled=false,waiting=false,loading=false,shift=0,index=-2,request=0,studio=false
 file.type='file';file.accept='.lrc';file.hidden=true
 message.setAttribute('role','status')
 function view(){
  enable.textContent=enabled?'Ocultar letra':'Activar letra'
  enable.setAttribute('aria-pressed',String(enabled))
  badge.textContent=enabled?(cues.length?(studio?'LETRA DE ESTUDIO':'LETRA SINCRONIZADA'):'LETRA ACTIVADA'):'LETRA DESACTIVADA'
  offsets.hidden=!enabled||!cues.length
  if(!enabled){before.textContent=after.textContent='';now.textContent='Activa la letra para cantar.'}
 }
 function render(){
  if(!enabled)return
  if(waiting&&player()?.getDuration?.()>0)lookup()
  const time=player()?.getCurrentTime?.()||0
  if(!cues.length)return
  if(time<=0){
   if(index!==-3){index=-3;before.textContent='PRÓXIMA LÍNEA';now.textContent=cues.find(c=>/[\p{L}\p{N}]/u.test(c[1]))?.[1]||'♪';after.textContent=''}
   return
  }
  let lo=0,hi=cues.length
  while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid][0]<=time-shift)lo=mid+1;else hi=mid}
  const i=lo-1
  if(i===index)return
  index=i;before.textContent=cues[i-1]?.[1]||'';now.textContent=cues[i]?.[1]||'♪';after.textContent=cues[i+1]?.[1]||''
 }
 function apply(rows,reference=false){
  cues=rows;studio=reference;index=-2;message.textContent=studio?'Si el videoclip tiene otra entrada, ajusta la letra con − / +.':' ';view();render()
 }
 async function lookup(){
  if(loading||cues.length||!enabled)return
  const duration=player()?.getDuration?.()
  if(!lyricId&&!duration&&!canPlay()){now.textContent='Video no disponible.';message.textContent='Brisa necesita que YouTube reproduzca aquí para sincronizar.';return}
  if(!lyricId&&!duration){waiting=true;now.textContent='Dale ▶ al video.';message.textContent='La búsqueda empezará cuando YouTube cargue la duración.';return}
  waiting=false;loading=true;const mine=++request
  now.textContent='Buscando letra…';message.textContent=''
  try{
   const exact=lyricId?await api('lyrics-track',{id:lyricId}).catch(()=>null):null
   if(!active()||!enabled||mine!==request)return
   const fixed=exact&&norm(exact.name)===norm(title)&&norm(exact.artist)===norm(artist)&&parse(exact.lyrics)
   if(fixed?.length){apply(fixed,videoVersion);return}
   const rows=await api('lyrics',{q:title+' '+artist})
   if(!active()||!enabled||mine!==request)return
   const matches=rows.filter(x=>norm(x.name)===norm(title)&&norm(x.artist)===norm(artist)&&(!duration||Math.abs(duration-x.seconds)<=3))
     .sort((a,b)=>Math.abs(duration-a.seconds)-Math.abs(duration-b.seconds))
   const match=matches.map(x=>parse(x.lyrics)).find(x=>x.length)
   if(!match)throw Error('Puedes importar un LRC de esta versión.')
   apply(match)
  }catch(e){
   if(active()&&enabled&&mine===request){
    now.textContent='Letra no disponible.';message.textContent=e.message
   }
  }finally{if(mine===request)loading=false}
 }
 const enable=button('Activar letra',()=>{
  enabled=!enabled;view()
  if(!enabled){waiting=false;loading=false;request++;message.textContent='';index=-2;return}
  if(cues.length)render();else lookup()
 },'primary')
 file.onchange=async()=>{
  try{
   if(!file.files[0])return
   const rows=parse(await readText(file.files[0]))
   if(!rows.length)throw Error('El archivo no tiene tiempos LRC.')
   request++;waiting=false;loading=false;enabled=true;apply(rows)
  }catch(e){message.textContent=e.message}
  finally{file.value=''}
 }
 const timing=make('output','0.0 s')
 function adjust(delta){shift=Math.round((shift+delta)*10)/10;index=-2;timing.textContent=(shift>0?'+':'')+shift.toFixed(1)+' s';render()}
 const earlier=button('−',()=>adjust(-.2)),later=button('+',()=>adjust(.2))
 earlier.setAttribute('aria-label','Adelantar letra');later.setAttribute('aria-label','Retrasar letra')
 offsets.append(earlier,timing,later)
 controls.append(enable,button('Importar LRC',()=>file.click()),offsets,file)
 box.setAttribute('aria-label','Letra del karaoke')
 box.append(badge,before,now,after,controls,message);view()
 return {box,render,unavailable:()=>{if(waiting){waiting=false;now.textContent='Video no disponible.';message.textContent='La sincronización necesita que el video se reproduzca en esta pantalla.'}}}
}
