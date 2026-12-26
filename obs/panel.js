'use strict'
// Runs as a local custom browser dock, never inside the transparent source.
const $=id=>document.getElementById(id)
const tiles=new Map()
const statusText=$('status').querySelector('span')
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const user=/^user-[0-9a-f]{32}$/
let session=null,current=null,connected=false,busy=false,pending='',picking=false
let noticeTimer,confirmation

function discover(){
  return new Promise((resolve,reject)=>{
    window.pelusaSession=null
    const node=document.createElement('script')
    node.src='./panel-session.js?v='+Date.now()
    node.onload=node.onerror=()=>{
      node.remove()
      const value=window.pelusaSession
      window.pelusaSession=null
      if(!Number.isInteger(value?.port)||value.port<1||value.port>65535||!/^[0-9a-f]{64}$/.test(value.key))reject(Error())
      else resolve(value)
    }
    document.head.append(node)
  })
}
async function request(route,method='GET',file=null){
  if(!session)throw Error('El panel se está reconectando.')
  const headers={'X-Pelusa':session.key}
  if(file)headers['Content-Type']='application/zip'
  const res=await fetch('http://127.0.0.1:'+session.port+route,{
    method,headers,body:file,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(file||route.startsWith('/preview/')?60000:12500)
  })
  if(!res.ok)throw Error((await res.json()).error||'No se pudo conectar con OBS.')
  return res
}
function notify(message){
  clearTimeout(noticeTimer)
  $('notice').textContent=message
  $('notice').hidden=!message
  if(message)noticeTimer=setTimeout(()=>notify(''),7000)
}
function update(){
  const active=tiles.get(current?.active)?.name
  const status=connected?current.status:'offline'
  const labels={ready:active?'En uso · '+active:'Sin selección',paused:'Control pausado',
    hidden:'Fuente oculta',missing:'Fuente no disponible',offline:'Conectando…'}
  document.body.dataset.status=status
  statusText.textContent=busy?'Importando…':labels[status]||labels.offline
  $('status').title=active?'Personaje seleccionado · '+active:statusText.textContent
  $('add').disabled=!connected||busy
  $('settings').disabled=busy
  $('expressions-open').disabled=busy
  devices.update()
  for(const [id,{button}] of tiles){
    button.disabled=!connected||busy
    button.setAttribute('aria-pressed',String(id===current?.active))
    button.setAttribute('aria-busy',String(id===pending))
  }
}
function awaitSelection(id){
  clearTimeout(confirmation)
  pending=id
  if(id)confirmation=setTimeout(()=>{
    pending=''
    update()
    notify('OBS no confirmó el cambio. Vuelve a elegir el personaje.')
  },4200)
  update()
}
async function select(id){
  notify('')
  awaitSelection(id)
  if(picking)return
  picking=true
  try{
    // Serialize rapid clicks so an earlier request cannot win a late race.
    while(pending&&connected){
      const next=pending
      await request('/pick/'+next,'POST')
      if(!pending||next===pending){
        if(current.active===next)awaitSelection('')
        break
      }
    }
  }catch{awaitSelection('');notify('No se pudo cambiar el personaje. Vuelve a intentarlo.')}
  finally{picking=false}
}
function filter(){
  const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const query=normalize($('search').value.trim())
  let count=0
  for(const {button,name} of tiles.values()){
    button.hidden=!normalize(name).includes(query)
    if(!button.hidden)count++
  }
  $('empty').hidden=count!==0
}
async function portrait(button){
  const id=button.dataset.id
  const img=button.querySelector('img')
  let objectURL
  try{
    if(user.test(id))objectURL=URL.createObjectURL(await (await request('/preview/'+id)).blob())
    img.src=objectURL||'./web/'+id+'-preview.webp'
    await img.decode()
    img.classList.add('loaded')
    button.querySelector('.initial').hidden=true
  }catch{
    // A broken preview must not prevent selecting the character.
    button.title=button.querySelector('.name').textContent+' · Miniatura no disponible'
  }finally{if(objectURL)URL.revokeObjectURL(objectURL)}
}
const visible=new IntersectionObserver(entries=>{
  for(const item of entries)if(item.isIntersecting){
    visible.unobserve(item.target)
    portrait(item.target)
  }
},{root:document.querySelector('main'),rootMargin:'120px'})
function apply(state){
  const former=current?.active
  const ids=new Set(state.characters.map(item=>item.id))
  for(const [id,{button}] of tiles){
    if(ids.has(id))continue
    visible.unobserve(button)
    button.remove()
    tiles.delete(id)
  }
  for(const {id,name} of state.characters){
    if(id!=='miso'&&id!=='pelusa'&&!user.test(id))continue
    if(!tiles.has(id)){
      const button=$('tile').content.firstElementChild.cloneNode(true)
      button.dataset.id=id
      button.addEventListener('click',()=>select(id))
      $('grid').append(button)
      tiles.set(id,{button,name})
      visible.observe(button)
    }
    const tile=tiles.get(id)
    const {button}=tile
    tile.name=name
    button.querySelector('.initial').textContent=Array.from(name)[0].toUpperCase()
    button.querySelector('.name').textContent=button.title=name
  }
  current=state
  connected=true
  $('search').hidden=tiles.size<7||!$('inputs').hidden
  if($('search').hidden)$('search').value=''
  filter()
  if(pending===state.active)awaitSelection('')
  else update()
  if(state.active!==former&&$('inputs').hidden)tiles.get(state.active)?.button.scrollIntoView({block:'nearest'})
}
async function connect(){
  let attempts=0
  while(true){
    try{
      session=await discover()
      let version=0
      while(true){
        const state=await (await request('/state?after='+version)).json()
        attempts=0
        if(!connected){
          notify('')
          for(const {button} of tiles.values())if(!button.querySelector('img.loaded'))visible.observe(button)
        }
        if(state.version!==version)apply(state)
        version=state.version
      }
    }catch{
      session=null
      connected=false
      awaitSelection('')
      if(++attempts>=5){
        statusText.textContent='Sin conexión'
        notify('Buscando Pelusa Studio en la colección de escenas activa…')
      }
      await sleep(1100)
    }
  }
}
$('search').addEventListener('input',filter)
$('add').addEventListener('click',()=>$('zip').click())
$('zip').addEventListener('change',async()=>{
  const file=$('zip').files[0]
  $('zip').value=''
  if(!file||busy||!connected)return
  if(!/\.zip$/i.test(file.name)||file.size>17*1024*1024+65536)return notify('Elige un ZIP de Pelusa Studio de hasta 17 MiB.')
  busy=true
  notify('')
  update()
  try{
    const {id}=await (await request('/import','POST',file)).json()
    $('search').value=''
    filter()
    if(current.active!==id)awaitSelection(id)
    else tiles.get(id)?.button.scrollIntoView({block:'nearest'})
  }catch(e){notify(e instanceof TypeError?'No se pudo importar. Comprueba el ZIP y la conexión con OBS.':e.message)}
  finally{busy=false;update()}
})
function deviceControls(){
  const area=$('inputs'),slider=$('sensitivity'),bar=$('signal')
  const selects={audio:$('microphone'),video:$('camera')}
  const gallery=document.querySelector('main')
  const labels={ready:'En uso',starting:'Conectando…',idle:'En pausa',off:'Apagado',nohands:'Sin manos',
    missing:'No encontrado',permission:'Sin permiso',unavailable:'No disponible',disconnected:'Desconectado',
    timeout:'Sin respuesta',processor:'Error de señal'}
  const pending=new Map(),queued=new Map(),expiry=new Map()
  let posting=false,levelTimer,meterTimer,watchId=0,levelRevision,motionRevision,expressionRevision
  const calibration=calibrationView({$,request,refresh:update,undo:value=>change('level',value,false,'undo'),
    inputs:()=>connected?current?.inputs:null,changing:()=>pending.size>0})
  const motion=motionView({$,request,refresh:update,flush,
    adjust:(head,left,right,delay)=>change('motion',[head,left,right].join('/'),delay)})
  const core=globalThis.PelusaExpressions
  const expressions=expressionView({$,refresh:update,flush,
    adjust:(entry,delay)=>change('expression',core.encode(entry),delay)})
  function displayLevel(n){
    slider.value=n
    slider.setAttribute('aria-valuetext',n+' %')
    $('percent').textContent=n+' %'
    const threshold=-23-Math.round(n*.4)
    $('threshold').style.left=(threshold+70)*100/70+'%'
    $('meter').title='Umbral de la boca · '+threshold+' dB. Sube la sensibilidad para hablar más suave.'
  }
  function displayProfile(prefs){
    const text=$('mic-profile'),restore=$('restore-level')
    const active=connected&&prefs&&prefs.audio.selected!=='off'&&!pending.has('audio')
    const calibrated=Number.isInteger(prefs?.calibrated)
    const applied=calibrated&&prefs.calibrated===prefs.sensitivity
    const canRestore=calibrated&&!applied
    text.hidden=!active||canRestore
    restore.hidden=!active||!canRestore
    text.textContent=applied?'Calibrado':prefs?.hasProfile?'Manual':'Sin calibrar'
    text.dataset.auto=String(applied)
    text.title=applied?'Se aplica la calibración de este micrófono.':
      prefs?.hasProfile?'Este micrófono recuerda su ajuste manual.':'Las entradas nuevas empiezan al 50 %.'
    if(canRestore){
      restore.textContent='Recuperar '+prefs.calibrated+' %'
      restore.title='Volver a la última calibración de este micrófono'
      restore.disabled=pending.has('level')
    }
  }
  function renderSelect(kind,inputs){
    const box=selects[kind],indicator=$(kind+'-state')
    const info=inputs?.[kind]
    const active=connected&&!!info
    box.disabled=!active
    const off=info?.selected==='off'?(kind==='audio'?'Elegir micrófono…':'Elegir cámara…'):
      (kind==='audio'?'Desactivar micrófono':'Desactivar cámara')
    const options=(info?.options||[]).map(({title,id})=>[title,id])
    if(info?.selected==='missing')options.unshift([info.label||'Selecciona una entrada','missing'])
    if(!active)options.push(['Esperando a OBS…',''])
    options.push([off,'off'])
    const key=JSON.stringify(options)
    if(box.dataset.options!==key){
      box.dataset.options=key
      box.replaceChildren(...options.map(([label,id])=>{
        const option=new Option(label,id)
        option.disabled=id==='missing'
        return option
      }))
    }
    const selected=pending.get(kind)??info?.selected??''
    box.value=selected
    box.title=box.selectedOptions[0]?.textContent||''
    const mode=!active?'idle':pending.has(kind)?'starting':info.state
    const tone=['ready','nohands'].includes(mode)?'good':['idle','off','starting'].includes(mode)?'quiet':'warning'
    indicator.dataset.tone=tone
    indicator.textContent=!active?'Sin conexión':mode==='off'&&kind==='video'?'Apagada':
      mode==='missing'&&kind==='video'?'No encontrada':labels[mode]||'Esperando…'
  }
  function update(){
    const prefs=current?.inputs
    const enabled=connected&&!!prefs
    if(enabled){
      // A final slider event for the old mic can arrive in the same OBS
      // tick as the new selection. Never hold its value over the new one.
      if(pending.has('level')&&levelRevision!==prefs.micRevision){
        clearTimeout(expiry.get('level'))
        pending.delete('level')
        queued.delete('level')
      }
      for(const [key,rev] of [['motion',motionRevision],['expression',expressionRevision]]){
        if(!pending.has(key)||rev===prefs.camRevision)continue
        clearTimeout(expiry.get(key))
        pending.delete(key)
        queued.delete(key)
      }
      for(const [key,value] of pending){
        if(queued.has(key))continue
        const actual=key==='expression'?core.encode(core.setting(prefs.expressions,core.decode(value).name)):
          key==='motion'?[prefs.motion.head,prefs.motion.left,prefs.motion.right].join('/'):
          key==='level'?prefs.sensitivity:prefs[key].selected
        if(value===actual){
          clearTimeout(expiry.get(key))
          pending.delete(key)
        }
      }
    }
    if(area.hidden)return
    $('scan').disabled=!enabled
    slider.disabled=!enabled||pending.has('audio')||prefs.audio.selected==='off'
    displayLevel(pending.get('level')??prefs?.sensitivity??50)
    displayProfile(prefs)
    for(const kind in selects)renderSelect(kind,prefs)
    $('save-status').textContent=!enabled?'Conectando…':pending.size?'Guardando…':
      prefs.error?'Revisa las entradas':!prefs.loaded?'Buscando…':'Guardado'
    $('save-status').title=''
    if(!enabled||prefs.audio.state!=='ready')bar.style.transform='scaleX(0)'
    calibration.sync()
    motion.sync(enabled?prefs:null,pending.has('video'),pending.get('motion'))
    expressions.sync(enabled?prefs:null,pending.has('video'),pending.get('expression'))
  }
  function fail(key,error){
    clearTimeout(expiry.get(key))
    pending.delete(key)
    notify(error instanceof TypeError?'Se perdió la conexión con OBS.':error.message)
    update()
  }
  async function flush(){
    if(posting)return
    posting=true
    while(queued.size){
      const [key,{value,route}]=queued.entries().next().value
      queued.delete(key)
      try{
        await request(route,'POST')
        if(pending.get(key)===value){
          expiry.set(key,setTimeout(()=>{
            if(pending.get(key)===value)fail(key,Error('OBS no confirmó el ajuste. Inténtalo de nuevo.'))
          },4500))
        }
      }catch(error){if(pending.get(key)===value)fail(key,error)}
    }
    posting=false
  }
  function change(key,value,delay=false,action=key){
    let route='/input/'+action+'/'+value
    if(key==='level'){
      if(slider.disabled)return
      levelRevision=current.inputs.micRevision
      route+='/'+levelRevision
    }else if(key==='motion'||key==='expression'){
      if(pending.has('video')||!connected)return
      if(key==='motion')motionRevision=current.inputs.camRevision
      else expressionRevision=current.inputs.camRevision
      route+='/'+current.inputs.camRevision
    }
    clearTimeout(expiry.get(key))
    pending.set(key,value)
    queued.set(key,{value,route})
    update()
    if(delay)levelTimer??=setTimeout(()=>{levelTimer=null;flush()},85)
    else flush()
  }
  async function meter(token){
    if(token!==watchId||area.hidden)return
    let db=-100,face=null
    try{
      if(connected&&!document.hidden)({db,face}=await (await request('/meter')).json())
    }catch{}
    if(token!==watchId||area.hidden)return
    const fraction=Math.min(1,Math.max(0,(db+70)/70))
    bar.style.transform='scaleX('+fraction+')'
    calibration.signal(db,fraction)
    motion.signal(face)
    expressions.signal(face)
    meterTimer=setTimeout(()=>meter(token),110)
  }
  function show(open,expressionMode=false){
    const wasExpressions=!$('expressions').hidden
    if(!open&&(calibration.leave()||motion.leave()||expressions.leave()))return
    if(open&&expressionMode)expressions.enter()
    area.hidden=$('inputs-bar').hidden=!open
    area.setAttribute('aria-label',expressionMode?'Expresiones':'Voz y cámara')
    gallery.hidden=$('catalog-bar').hidden=open
    $('search').hidden=open||tiles.size<7
    $('settings').setAttribute('aria-expanded',String(open&&!expressionMode))
    $('expressions-open').setAttribute('aria-expanded',String(open&&expressionMode))
    notify('')
    update()
    clearTimeout(meterTimer)
    watchId++
    if(open){
      area.scrollTop=0
      $('back').focus({preventScroll:true})
      meter(watchId)
    }else{
      $(wasExpressions?'expressions-open':'settings').focus({preventScroll:true})
      tiles.get(current?.active)?.button.scrollIntoView({block:'nearest'})
    }
  }
  $('settings').onclick=()=>show(true)
  $('expressions-open').onclick=()=>show(true,true)
  $('back').onclick=()=>show(false)
  $('scan').onclick=async()=>{
    try{
      $('save-status').textContent='Buscando…'
      await request('/input/scan','POST')
    }catch{notify('No se pudo actualizar la lista de entradas.');update()}
  }
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!area.hidden)show(false)})
  for(const [kind,box] of Object.entries(selects)){
    box.onchange=()=>{if(box.value&&box.value!=='missing')change(kind,box.value)}
  }
  slider.oninput=()=>change('level',Number(slider.value),true)
  slider.onchange=flush
  $('restore-level').onclick=()=>change('level',current.inputs.calibrated)
  return {update}
}
const devices=deviceControls()
connect()
