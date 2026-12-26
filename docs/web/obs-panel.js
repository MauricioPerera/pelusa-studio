import {connectOBS,sendFrame,addOverlay} from './obs-socket.js'
import {eventName} from './frames.js'

const $=selector=>document.querySelector(selector)
export function obsPanel({select,refresh,background,stopDevices}){
  const panel=$('#obs'),intro=$('.intro'),form=$('#obs-form')
  const stop=$('#obs-stop'),add=$('#obs-add'),result=$('#obs-result')
  const password=$('#obs-password'),problem=$('#obs-error')
  const url=$('#obs-url'),copy=$('#obs-copy'),preview=$('#obs-preview')
  const modes=[...document.querySelectorAll('#obs-modes button')]
  let session=null,channel=null,copiedTimer
  url.value=preview.href
  url.onclick=()=>url.select()
  copy.onclick=async()=>{
    clearTimeout(copiedTimer)
    try{
      await navigator.clipboard.writeText(url.value)
      copy.querySelector('span').textContent='Copiada'
      copy.querySelector('use').setAttribute('href','#check')
    }catch{
      url.select()
      copy.querySelector('span').textContent='Ctrl + C'
    }
    copiedTimer=setTimeout(()=>{
      copy.querySelector('span').textContent='Copiar'
      copy.querySelector('use').setAttribute('href','#copy-icon')
    },2600)
  }
  const connected=()=>!!session?.client
  function error(message=''){
    problem.hidden=!message
    problem.textContent=message
  }
  function sync(){
    const ready=connected()
    const pending=!!session&&!ready
    panel.dataset.status=ready?'connected':pending?'pending':'idle'
    $('#obs-state').textContent=ready?'OBS conectado':pending?'Conectando…':'Sin conectar'
    $('#obs-setup').hidden=ready
    $('#obs-active').hidden=!ready
    $('#obs-back').hidden=!!session
    stop.hidden=!session
    stop.textContent=pending?'Cancelar':'Desconectar y apagar dispositivos'
    for(const field of form.elements)field.disabled=!!session
    if(!ready){result.textContent='';add.disabled=false}
  }
  function disconnect(message=''){
    const current=session
    session=null
    if(current?.client&&!message)sendFrame(current.client,'idle').catch(()=>{})
    current?.controller.abort()
    if(current?.client){
      clearInterval(current.heartbeat)
      stopDevices()
    }
    password.value=''
    error(message)
    sync()
  }
  function navigate(){
    if(location.hash==='#obs'){
      panel.hidden=false
      intro.hidden=true
      $('.hero').setAttribute('aria-labelledby','obs-title')
      // An optional same-browser preview. OBS never depends on this API.
      if(!channel&&window.BroadcastChannel){
        try{channel=new BroadcastChannel(eventName)}catch{}
      }
      $('#obs-title').focus({preventScroll:true})
      $('.hero').scrollIntoView({block:'start',behavior:'instant'})
      refresh()
    }else if(!session&&!panel.hidden){
      panel.hidden=true
      intro.hidden=false
      password.value=''
      $('.hero').setAttribute('aria-labelledby','title')
      channel?.close()
      channel=null
      if(location.hash==='#demo')$('#demo').scrollIntoView({block:'start'})
    }
  }
  function changed(mode){
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.show===mode))
  }
  function push(data){
    channel?.postMessage(data)
    const current=session
    if(!current?.client)return
    current.frame=data
    const now=performance.now()
    if(current.busy||now-current.last<29)return
    if(data===current.sent&&now-current.last<550)return
    current.busy=true
    current.last=now
    current.sent=data
    sendFrame(current.client,data).catch(()=>{
      if(current===session)disconnect('OBS no pudo enviar los movimientos. Comprueba que tu instalación incluye la fuente Navegador.')
    }).finally(()=>{current.busy=false})
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(session)return
    error()
    const controller=new AbortController()
    const current=session={controller,last:-Infinity}
    const attempt=connectOBS($('#obs-port').valueAsNumber,password.value,controller.signal,
      message=>{if(current===session)disconnect(message)})
    password.value=''
    sync()
    try{
      const client=await attempt
      if(controller.signal.aborted)return
      current.client=client
      sync()
      refresh()
      // Paused animation and background tabs still need a heartbeat so the
      // receiver can distinguish a held pose from a disconnected controller.
      current.heartbeat=setInterval(()=>{
        background()
        if(current.frame&&performance.now()-current.last>500)push(current.frame)
      },550)
    }catch(err){
      let message=err.message
      try{
        const permission=await navigator.permissions.query({name:'loopback-network'})
        if(permission.state==='denied')message='El navegador bloqueó la conexión local. Permite el acceso a este equipo en los ajustes del sitio y vuelve a conectar.'
      }catch{}
      if(current===session)disconnect(message)
    }
  }
  add.onclick=async()=>{
    const current=session
    if(!current?.client||add.disabled)return
    add.disabled=true
    result.textContent='Añadiendo la fuente…'
    error()
    try{
      const message=await addOverlay(current.client,url.value)
      if(current===session)result.textContent=message
    }catch(err){
      if(current===session){
        result.textContent=''
        error(err.code?'OBS no pudo añadir la fuente. Comprueba la escena o pega la URL a mano.':err.message)
      }
    }finally{if(current===session)add.disabled=false}
  }
  stop.onclick=()=>disconnect()
  for(const b of modes)b.onclick=()=>select(b.dataset.show)
  window.addEventListener('pagehide',()=>{
    disconnect()
    channel?.close()
    channel=null
  })
  window.addEventListener('hashchange',navigate)
  window.addEventListener('pageshow',event=>{if(event.persisted)navigate()})
  for(const a of document.querySelectorAll('.obs-link'))a.hidden=false
  changed($('#demo').dataset.mode)
  sync()
  return {connected,opened:()=>!panel.hidden,changed,push,navigate}
}
