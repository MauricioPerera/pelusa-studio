const $=selector=>document.querySelector(selector)
const nameFor=kind=>kind==='audio'?'el micrófono':'la cámara'
const privacy='Solo en tu navegador. Sin grabación.'
const quiet={key:'',motion:0,db:-100}

function problem(error,kind,started){
  if(error.name==='NotAllowedError'||error.name==='SecurityError')return 'Permite '+nameFor(kind)+' en el navegador y vuelve a intentarlo.'
  if(error.name==='NotFoundError'||error.name==='OverconstrainedError')return 'No se encontró '+nameFor(kind)+'. Elige otra entrada en Ajustes.'
  if(error.name==='NotReadableError'||error.name==='AbortError')return 'No se pudo abrir '+nameFor(kind)+'. Cierra otras aplicaciones que usen esa entrada.'
  if(kind==='video'&&started)return 'No se pudo cargar el seguimiento. Revisa tu conexión y vuelve a activar la cámara.'
  return 'No se pudo iniciar '+nameFor(kind)+'. Prueba en Chrome o Edge actualizado.'
}

export async function microphone(audio,stream,signal,threshold,receive,fail,worklet=new URL('./voice-worklet.js',import.meta.url)){
  await audio.audioWorklet.addModule(worklet)
  if(signal.aborted)return
  const input=audio.createMediaStreamSource(stream)
  const node=new AudioWorkletNode(audio,'pelusa-demo',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]})
  const silent=audio.createGain()
  silent.gain.value=0
  signal.addEventListener('abort',()=>{
    node.port.onmessage=null
    node.port.close()
    input.disconnect()
    node.disconnect()
    silent.disconnect()
  },{once:true})
  node.onprocessorerror=fail
  node.port.onmessage=({data})=>{if(!signal.aborted)receive(data)}
  const adjust=()=>node.port.postMessage(threshold())
  adjust()
  input.connect(node).connect(silent).connect(audio.destination)
  return {adjust}
}

export function liveInputs(onStart,keepActive,onSample,gestures,voiceSettings){
  const box=$('#live'),menu=$('#settings'),options=$('#options')
  const note=$('#live-note span'),center=$('#center'),level=$('#level')
  const sensitivity=$('#sensitivity'),useHands=$('#use-hands')
  const mic={kind:'audio',button:$('#microphone'),select:$('#audio-device'),error:$('#mic-error')}
  const cam={kind:'video',button:$('#camera'),select:$('#video-device'),error:$('#cam-error')}
  const inputs=[mic,cam]
  let voice=quiet,lastAudio=0,view=null,revision=0,lastNote='',explanation=''
  const threshold=()=>-23-Math.round(Number(sensitivity.value)*.4)
  const active=()=>inputs.some(input=>!!input.session)
  const ready=input=>input.session?.phase==='ready'
  function refreshStatus(){
    const waiting=inputs.filter(input=>input.session?.phase==='permission')
    const names=waiting.map(input=>nameFor(input.kind)).join(' y ')
    const hands=view?.hands.filter(Boolean).length||0
    const parts=[]
    if(waiting.length)parts.push('Esperando permiso para '+names+'…')
    else{
      if(mic.session)parts.push(ready(mic)?cam.session?'Voz':'Micrófono activo':'Preparando audio…')
      if(cam.session){
        const face={found:'Rostro detectado',center:'Mira al frente con los ojos abiertos',search:'Buscando rostro'}
        parts.push(face[view?.faceState]||'Preparando cámara…')
        if(view?.handState==='loading')parts.push('Cargando manos…')
        if(view?.handState==='error')parts.push('Manos no disponibles')
        if(hands)parts.push(hands===2?'2 manos':'1 mano')
      }
    }
    const msg=parts.join(' · ')||explanation||privacy
    if(msg===lastNote)return
    lastNote=msg
    note.textContent=msg
    box.classList.toggle('running',active())
    center.hidden=!view?.pose
    if(ready(mic)||ready(cam))$('#demo-label').textContent='Demo en vivo'
    else $('#demo-label').textContent='Demo interactiva'
    if($('#demo').dataset.paused!=='true'){
      const motion=$('#motion')
      motion.title=active()?'Pausar y apagar los dispositivos':'Pausar animación'
      motion.setAttribute('aria-label',motion.title)
    }
  }
  function sync(input){
    const on=!!input.session
    const name=input.kind==='audio'?'micrófono':'cámara'
    const loading=on&&!ready(input)
    input.button.setAttribute('aria-checked',String(on))
    input.button.classList.toggle('pending',loading)
    input.button.title=(loading?'Cancelar ':on?'Apagar ':'Activar ')+name
    refreshStatus()
  }
  function report(input,message=''){
    input.error.textContent=message
    input.error.hidden=!message
  }
  function close(input,message=''){
    const current=input.session
    input.session=null
    current?.controller.abort()
    if(input===mic){
      voice=quiet
      voiceSettings.detach()
      level.style.transform='scaleX(0)'
    }else{
      view=null
      gestures.detach()
    }
    report(input,message)
    sync(input)
  }
  function stopAll(message){
    if(!active())return
    explanation=message
    inputs.forEach(input=>close(input))
  }
  // Device labels only become available after the visitor grants permission.
  // Keep preferences in memory for this page visit, not in local storage.
  async function refreshDevices(){
    if(!navigator.mediaDevices?.enumerateDevices)return
    const id=++revision
    let devices
    try{devices=await navigator.mediaDevices.enumerateDevices()}catch{return}
    if(id!==revision)return
    for(const {kind,select,button} of inputs){
      const previous=select.value
      const list=devices.filter(d=>d.kind===kind+'input'&&d.deviceId&&d.deviceId!=='default')
      select.options.length=1
      for(const [i,d] of list.entries()){
        select.add(new Option(d.label||button.textContent.trim()+' '+(i+1),d.deviceId))
      }
      if(list.some(d=>d.deviceId===previous))select.value=previous
    }
  }
  async function start(input){
    const {kind,select}=input
    const isMic=input===mic
    if(input.session)close(input)
    if(!navigator.mediaDevices?.getUserMedia){
      report(input,'Abre la demo en una pestaña HTTPS de Chrome o Edge para usar '+nameFor(kind)+'.')
      return
    }
    if(isMic?(!window.AudioContext||!window.AudioWorkletNode):
      (!window.Worker||!window.createImageBitmap||!window.OffscreenCanvas||!window.DecompressionStream)){
      report(input,'El navegador no admite esta función. Prueba con Chrome o Edge actualizado.')
      return
    }
    explanation=''
    report(input)
    const controller=new AbortController(),{signal}=controller
    const session=input.session={controller,phase:'permission'}
    const fail=error=>{
      if(!signal.aborted)close(input,problem(error,kind,session.phase!=='permission'))
    }
    onStart()
    sync(input)
    const source=select.value?{deviceId:{exact:select.value}}:{}
    const constraints=isMic?
      {video:false,audio:{...source,channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:false}}:
      {audio:false,video:{...source,facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}}
    try{
      // Open the AudioContext from the click, before an asynchronous prompt.
      const audio=isMic?new AudioContext({latencyHint:'interactive'}):null
      if(audio)signal.addEventListener('abort',()=>{audio.close().catch(()=>{})},{once:true})
      const capture=navigator.mediaDevices.getUserMedia(constraints).then(stream=>{
        const release=()=>stream.getTracks().forEach(track=>track.stop())
        // A pending permission prompt can finish after a switch-off or a device change.
        if(signal.aborted){release();return}
        signal.addEventListener('abort',release,{once:true})
        const track=stream.getTracks().find(track=>track.kind===kind)
        if(!track||track.readyState==='ended')throw new DOMException('Sin entrada','NotFoundError')
        track.addEventListener('ended',()=>{
          if(!signal.aborted)close(input,'Se desconectó '+nameFor(kind)+'. Elige otra entrada en Ajustes.')
        },{signal})
        refreshDevices()
        return stream
      })
      const [stream]=await Promise.all([capture,audio?.resume()])
      if(signal.aborted)return
      session.phase='loading'
      sync(input)
      const timeout=setTimeout(()=>fail(Error('Tiempo de espera agotado')),80000)
      signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true})
      if(isMic){
        session.control=await microphone(audio,stream,signal,threshold,data=>{
          lastAudio=performance.now()
          voice=data
          voiceSettings.read(data.db,lastAudio)
          onSample()
        },fail)
      }else{
        const {track}=await import('./camera.js?v=4')
        if(signal.aborted)return
        session.control=await track(stream,signal,useHands.checked,state=>{
          if(signal.aborted)return
          view=state
          if(state.faceState!=='loading'&&!ready(cam)){
            session.phase='ready'
            sync(cam)
          }
          refreshStatus()
          onSample()
        },()=>fail(Error('Seguimiento no disponible')))
      }
      clearTimeout(timeout)
      if(signal.aborted)return
      const device=stream.getTracks().find(t=>t.kind===kind).getSettings?.().deviceId||select.value||'default'
      if(isMic){
        session.phase='ready'
        voiceSettings.attach(device,session.control)
      }
      else{
        session.control.hands(useHands.checked)
        gestures.attach(device,session.control)
      }
      sync(input)
    }catch(error){fail(error)}
  }
  for(const input of inputs){
    input.button.onclick=()=>input.session?close(input):start(input)
    input.select.onchange=()=>{
      report(input)
      if(input.session)start(input)
    }
  }
  center.onclick=()=>{
    gestures.cancel()
    cam.session?.control?.center()
  }
  useHands.onchange=()=>cam.session?.control?.hands(useHands.checked)
  function showSettings(open){
    options.hidden=!open
    menu.setAttribute('aria-expanded',String(open))
    if(open){gestures.close();refreshDevices()}
    else voiceSettings.cancel()
  }
  menu.onclick=()=>showSettings(options.hidden)
  box.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!options.hidden){showSettings(false);menu.focus()}
  })
  navigator.mediaDevices?.addEventListener?.('devicechange',()=>{
    if(!options.hidden||active())refreshDevices()
  })
  window.addEventListener('pagehide',()=>stopAll('Dispositivos apagados.'))
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&!keepActive())stopAll('Dispositivos apagados al ocultar la página.')
  })
  box.hidden=false
  return {
    active,stopAll,
    read(now){
      const current=now-lastAudio<250?voice:quiet
      if(ready(mic))level.style.transform='scaleX('+Math.min(1,Math.max(0,(current.db+64)/55))+')'
      return {voice:ready(mic)?current:null,video:ready(cam)?view:null}
    }
  }
}
