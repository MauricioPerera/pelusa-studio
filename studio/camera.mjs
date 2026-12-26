import {$} from './ui.mjs'
import {deviceMessage} from './devices.mjs'
import {loadFace,handDetector} from './vision.mjs'
import {measureFace,faceFilter,handFilter} from './tracking.mjs'
import {motionControls} from './motion-controls.mjs'
import {faceControl} from '../docs/web/face-control.js'

export function setupCamera(devices,sendFace,voice){
  const toggle=$('#camera'),center=$('#center'),status=$('#camStatus')
  const video=document.createElement('video')
  video.muted=true
  video.playsInline=true
  const faces=faceControl(faceFilter),hands=handFilter()
  let tracker,loading,capture,frame,lastTime=-1,lastSeen=0,session=0,ready=false
  let face=null,preview=null,model='idle',sending=false
  const tools=motionControls(change,pose=>{preview=pose;publish()},devices.id('video'))
  const {options,report}=tools
  let mirrored=options.mirror,alignment=0,centering=false,messageUntil=0
  const handTracker=handDetector(
    (found,mirror,now)=>{
      if(ready&&options.hands&&mirror===options.mirror){
        hands.update(found,now)
        publish()
      }
    },
    state=>{
      model=state
      if(state==='error')hands.reset()
      publish()
    }
  )
  function publish(){
    const slots=hands.read(performance.now())
    const pose=preview||((face||slots.some(Boolean))?{...face,visible:!!face,hands:slots}:null)
    if(pose||sending)sendFace(pose)
    sending=!!pose
    report(face,slots,model)
  }
  function change(){
    faces.configure({...options,center:alignment},performance.now())
    if(options.mirror!==mirrored){
      mirrored=options.mirror
      hands.reset()
      faces.update(null,performance.now())
      face=null
    }
    if(!options.hands){
      hands.reset()
      handTracker.stop()
      model='idle'
    }else if(ready&&model==='idle')handTracker.start()
    publish()
  }
  function neutral(reset){
    face=null
    if(reset){
      faces.reset()
      alignment=messageUntil=0
      centering=false
    }
    tools.lost()
    center.disabled=true
  }
  function off(message='Cámara apagada'){
    session++
    clearTimeout(frame)
    ready=false
    handTracker.stop()
    hands.reset()
    model='idle'
    capture?.getTracks().forEach(t=>t.stop())
    capture=null
    video.srcObject=null
    lastTime=-1
    neutral(true)
    toggle.setAttribute('aria-checked','false')
    toggle.setAttribute('aria-label','Activar cámara')
    status.className='status'
    status.textContent=message
    publish()
  }
  center.onclick=()=>{
    centering=true
    center.disabled=true
    faces.configure({...options,center:++alignment},performance.now())
    status.textContent='Mira al frente y mantén los ojos abiertos…'
    status.className='status'
    lastSeen=performance.now()
    publish()
  }
  function tick(){
    const now=performance.now()
    try{
      if(video.readyState>=2&&video.currentTime!==lastTime){
        lastTime=video.currentTime
        handTracker.sample(video,now,options.mirror)
        const result=tracker.detectForVideo(video,now)
        const raw=measureFace(result,video.videoWidth/video.videoHeight)
        const data=faces.update(raw,now)
        const next=tools.sample(data,video,result,now,voice())
        if(centering){
          const {phase,progress}=data.alignment
          if(phase==='done'||phase==='timeout'){
            centering=false
            messageUntil=now+2200
            status.textContent=phase==='done'?'Cabeza centrada':'No se pudo centrar. Se conservó el centro anterior.'
            status.className=phase==='done'?'status ok':'status dangerText'
          }else status.textContent=phase==='hold'?'Mantén la cabeza quieta · '+progress+' %':
            phase==='search'?'Mira al frente para centrar…':'Mantén los dos ojos abiertos…'
        }
        if(raw){
          lastSeen=now
          face=next
          center.disabled=centering||!face
          const text=face?'Siguiendo tu rostro':'Mira al frente con los ojos abiertos…'
          if(!centering&&now>=messageUntil&&status.textContent!==text){
            status.textContent=text
            status.className=face?'status ok':'status'
          }
        }
      }
      if(now-lastSeen>450){
        if(face)neutral(false)
        if(!centering&&now>=messageUntil){
          if(status.className!=='status')status.className='status'
          if(!status.textContent.startsWith('Buscando'))status.textContent='Buscando rostro · Mira a la cámara'
        }
      }
      publish()
      frame=setTimeout(tick,Math.max(9,32-(performance.now()-now)))
    }catch(e){
      console.error(e)
      off('No se pudo analizar la cámara. Vuelve a activarla.')
    }
  }
  toggle.onclick=async()=>{
    if(toggle.getAttribute('aria-checked')==='true')return off()
    const id=++session
    toggle.setAttribute('aria-checked','true')
    toggle.setAttribute('aria-label','Apagar cámara')
    status.className='status'
    status.textContent='Esperando permiso…'
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        ...devices.constraints('video'),facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}
      }})
      if(session!==id){stream.getTracks().forEach(t=>t.stop());return}
      capture=stream
      devices.refresh()
      stream.getVideoTracks()[0].onended=()=>{if(session===id)off('Cámara desconectada')}
      video.srcObject=stream
      status.textContent='Cargando seguimiento local…'
      await video.play()
      if(session!==id)return
      loading??=loadFace().catch(e=>{loading=null;throw e})
      tracker??=await loading
      if(session!==id)return
      ready=true
      lastSeen=performance.now()
      status.textContent='Mira al frente con los ojos abiertos…'
      change()
      frame=setTimeout(tick,16)
    }catch(e){
      if(session!==id)return
      console.error(e)
      off(capture?'No se pudo iniciar el modelo. Abre el estudio completo en Chrome o Edge.':deviceMessage(e,'video'))
      status.className='status dangerText'
    }
  }
  devices.change('video',id=>{
    const active=toggle.getAttribute('aria-checked')==='true'
    if(active)off()
    tools.load(id)
    if(active)toggle.onclick()
    else change()
  })
  window.addEventListener('pagehide',()=>{preview=null;off()})
  publish()
  return {off}
}
