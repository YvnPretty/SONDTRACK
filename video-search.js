const valid=id=>typeof id==='string'&&/^[\w-]{11}$/.test(id)
const supported=new Set(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com','youtu.be'])
const keyHelp='https://developers.google.com/youtube/v3/getting-started'
function videoId(raw){
 try{
  const url=new URL(raw.trim())
  if(!['https:','http:'].includes(url.protocol)||!supported.has(url.hostname))return ''
  const path=url.pathname.split('/').filter(Boolean)
  const id=url.hostname==='youtu.be'?path[0]:path[0]==='watch'?url.searchParams.get('v'):
   ['shorts','live','embed'].includes(path[0])?path[1]:''
  return valid(id)?id:''
 }catch{return ''}
}
const norm=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>','#39':"'"}
function decode(s){return String(s||'').replace(/&(amp|quot|apos|lt|gt|#39);/g,(_,x)=>entities[x])}
function trackInfo(s){
 const clean=decode(s.title).replace(/\s*[[(](?:official|video oficial|audio oficial|lyric|letra|video|audio|4k|hd)\b[^)\]]*[)\]]/gi,'').trim()
 const sep=clean.match(/^(.+?)\s+[-–—]\s+(.+)$/)
 const channel=decode(s.channelTitle).replace(/(?:\s*-\s*Topic|VEVO)$/i,'').trim()
 return sep?[sep[2],sep[1]]:[clean,channel]
}
export function mountSearch({make,button,link,modal,dialog,open,original,favorites}){
 let key='',generation=0
 const searchButton=document.querySelector('#discover')
 searchButton.textContent='⌕　Buscar video'
 function custom(id,title='',artist=''){
  const q=make('input',''),a=make('input','')
  q.value=title;a.value=artist;q.placeholder='Título (para buscar la letra)';a.placeholder='Artista'
  for(const [input,label] of [[q,'Título de la pista'],[a,'Artista']]){input.setAttribute('aria-label',label);input.maxLength=90}
  modal('Abrir video en Brisa',make('p','Pon el título y el artista si quieres buscar la letra.'),
   q,a,button('Abrir karaoke',()=>open(q.value.trim()||'Video de YouTube',a.value.trim(),id),'primary'),
   button('Volver a buscar',()=>show()))
 }
 function settings(term){
  const input=make('input','');input.type='password';input.setAttribute('aria-label','Clave pública restringida de YouTube Data API');input.autocomplete='off';input.value=key
  modal('Conectar el buscador de YouTube',make('p','La clave se usa en esta pestaña, no se sube al repositorio. En Google Cloud, restríngela a YouTube Data API v3 y a https://yvnpretty.github.io/*.'),input,
   link('Guía oficial de YouTube ↗',keyHelp),
   button('Usar clave en esta pestaña',()=>{key=input.value.trim();show(term)},'primary'),
   button('Volver',()=>show(term)))
 }
 async function resultsFor(q){
  const params=new URLSearchParams({part:'snippet',q,type:'video',videoEmbeddable:'true',videoSyndicated:'true',maxResults:12,key})
  const req=await fetch('https://www.googleapis.com/youtube/v3/search?'+params,{signal:AbortSignal.timeout(10000)})
  if(!req.ok)throw Error('YouTube no aceptó la clave o se agotó la cuota. Revisa la configuración.')
  return (await req.json()).items?.filter(x=>valid(x.id?.videoId)&&x.snippet)||[]
 }
 function show(term=''){
  const form=make('form',''),input=make('input',''),matches=make('div','','video-results'),status=make('p','')
  input.type='search';input.placeholder='Canción, artista o enlace de YouTube';input.setAttribute('aria-label','Canción, artista o enlace de YouTube');input.value=term;input.maxLength=500;input.required=true
  const submit=make('button','Buscar','primary');form.append(input,submit);status.setAttribute('role','status')
  function favoriteResults(){
   const q=norm(input.value),rows=[...favorites.querySelectorAll('.favorite-track')].filter(a=>q&&q.split(/\s+/).every(w=>norm(a.textContent).includes(w)))
   const cards=rows.map(a=>{const t=a.querySelector('strong').textContent,artist=a.querySelector('span').textContent;return button(t+' · '+artist,()=>a.click(),'result')})
   matches.replaceChildren(...cards);return rows.length
  }
  input.oninput=()=>{generation++;submit.disabled=false;status.textContent='';favoriteResults()}
  form.onsubmit=async event=>{
   event.preventDefault();const q=input.value.trim();if(!q)return
   const id=videoId(q);if(id)return custom(id)
   const count=favoriteResults()
   const out=()=>link('Buscar en YouTube ↗','https://www.youtube.com/results?search_query='+encodeURIComponent(q))
   if(!key){status.replaceChildren(count?'También puedes buscar más videos en YouTube. Pega el enlace para abrirlo aquí. ':'Para buscar fuera de tus favoritas, abre YouTube y pega el enlace elegido aquí. ',out());return}
   const n=++generation;submit.disabled=true;status.textContent='Buscando videos…'
   const current=()=>n===generation&&dialog.open&&form.isConnected
   try{
    const rows=await resultsFor(q)
    if(!current())return
    status.textContent=rows.length?'Selecciona un video para abrirlo en el karaoke.':'No encontré videos que se puedan insertar.'
    for(const x of rows){
     const [title,artist]=trackInfo(x.snippet)
     matches.append(button(title+' · '+artist,()=>open(title,artist,x.id.videoId),'result'))
    }
   }catch(e){if(current())status.replaceChildren(e.message+' ',out())}
   finally{if(current())submit.disabled=false}
  }
  modal('Buscar video',form,status,matches,
   button('Buscar audio en Audius',()=>original(input.value.trim())),
   button(key?'Cambiar clave de búsqueda':'Configurar búsqueda directa',()=>settings(input.value.trim())))
  favoriteResults();input.focus()
 }
 searchButton.onclick=()=>show(document.querySelector('#filter').value)
 document.querySelector('#filter').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();show(e.target.value)}}
}
