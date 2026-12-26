import {microphone} from './web/live.js'
import {track} from './web/camera.js'
import {encodeActor} from './web/frames.js'
import {movement} from './web/engine.js'
import './expressions.js'

// IDs are private to this temporary media session. Persist the label and the
// ordinal among devices with the same label, never a browser-specific ID.
function candidates(devices,kind){
  return devices.filter(d=>d.kind===kind+'input'&&d.deviceId&&d.label?.trim()&&
    !['default','communications'].includes(d.deviceId)&&d.label.length<=240&&!/[\x00-\x1f\x7f]/.test(d.label))
}
function match(list,label,slot){
  const wanted=label.trim().toLowerCase()
  const exact=list.filter(d=>d.label.trim().toLowerCase()===wanted)
  return (exact.length?exact:list.filter(d=>d.label.toLowerCase().startsWith(wanted+' (')))[slot-1]
}
export function start(options){
  const tween=movement()
  const {names,mixer,setting}=globalThis.PelusaExpressions
  const expressions=mixer()
  const senseTongue=o=>!!o.monitor||setting(o.expressions,'tongue').gain>0
  const empty={key:'',motion:0}
  let audio=empty,audioAt=-Infinity,view=null,stopped=false,previous='',last=0,busy=false
  const channels={}
  let revision=0,peak=-100,lastMeter=0,lastFace=0
  const enabled=kind=>options.capture!==false&&options[kind]
  async function listDevices(){
    const rev=++revision
    try{
      const all=await navigator.mediaDevices.enumerateDevices()
      if(stopped||rev!==revision)return
      const labels=kind=>candidates(all,kind).map(d=>d.label)
      await window.reportDevices?.({audio:labels('audio'),video:labels('video')})
    }catch{
      if(!stopped&&rev===revision)window.reportDevices?.({audio:[],video:[],error:true}).catch(()=>{})
    }
  }
  function open(kind,label,slot){
    const sound=kind==='audio'
    let pending,timer,timeout,state='',control
    let center=0
    function tune(request=center){
      center=request
      control?.tune({head:options.head??100,eyeLeft:options.eyeLeft??options.eyes??100,
        eyeRight:options.eyeRight??options.eyes??100,center,expressions:true,tongue:senseTongue(options)})
    }
    const set=(value,repeat=false)=>{
      if(!stopped&&(repeat||state!==value)){
        state=value
        window.report(kind+' '+value).catch(()=>{})
      }
    }
    function stop(){
      clearTimeout(timer)
      clearTimeout(timeout)
      pending?.abort()
      pending=null
      control=null
      if(sound){audio=empty;audioAt=-Infinity;peak=-100}
      else{view=null;center=0}
    }
    async function connect(){
      if(stopped)return
      const controller=pending=new AbortController()
      const {signal}=controller
      const retry=code=>{
        if(stopped||signal.aborted)return
        stop()
        set(code)
        timer=setTimeout(connect,4500)
      }
      timeout=setTimeout(()=>retry('timeout'),30000)
      try{
        const devices=await navigator.mediaDevices.enumerateDevices()
        if(signal.aborted)return
        const device=match(candidates(devices,kind),label,slot)
        if(!device){retry('missing');return}
        const deviceId={exact:device.deviceId}
        const stream=await navigator.mediaDevices.getUserMedia(sound?
          {video:false,audio:{deviceId,channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:false}}:
          {audio:false,video:{deviceId,width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}})
        const release=()=>stream.getTracks().forEach(t=>t.stop())
        if(signal.aborted){release();return}
        signal.addEventListener('abort',release,{once:true})
        const input=stream.getTracks()[0]
        input.addEventListener('ended',()=>retry('disconnected'),{signal})
        if(input.readyState!=='live'){retry('disconnected');return}
        if(sound){
          const context=new AudioContext({latencyHint:'interactive'})
          signal.addEventListener('abort',()=>context.close().catch(()=>{}),{once:true})
          await context.resume()
          if(signal.aborted)return
          // AudioWorklet has its own fetch context. Hand it the same local
          // module as a blob so even the worklet never needs a DNS lookup.
          const response=await fetch('./web/voice-worklet.js',{signal})
          const module=URL.createObjectURL(await response.blob())
          try{
            const result=await microphone(context,stream,signal,()=>-23-Math.round(options.sensitivity*.4),
              sample=>{
                audioAt=performance.now()
                audio=sample
                if(options.monitor&&Number.isFinite(sample.db))peak=Math.max(peak,sample.db)
              },()=>retry('processor'),module)
            if(!signal.aborted)control=result
          }finally{URL.revokeObjectURL(module)}
          if(!signal.aborted){clearTimeout(timeout);set('ready')}
        }else{
          const result=await track(stream,signal,options.hands,v=>{
            if(signal.aborted)return
            view=v
            if(v.faceState!=='loading'){
              clearTimeout(timeout)
              set(v.handState==='error'?'nohands':'ready')
            }
          },()=>retry('processor'))
          if(!signal.aborted){control=result;tune()}
        }
      }catch(err){retry(err.name==='NotAllowedError'?'permission':'unavailable')}
    }
    channels[kind]={stop,tune,adjust:()=>control?.adjust(),report:()=>set(state,true)}
    set('starting')
    connect()
  }
  function configure(next){
    if(stopped)return
    const before=options
    options=next
    expressions.configure(next.expressions)
    for(const [kind,field,slot] of [['audio','mic','micSlot'],['video','camera','camSlot']]){
      const changed=before[field]!==next[field]||before[slot]!==next[slot]||
        (kind==='video'&&before.hands!==next.hands)
      if(channels[kind]&&(!enabled(kind)||changed)){
        channels[kind].stop()
        delete channels[kind]
      }
      if(!enabled(kind))continue
      if(!channels[kind])open(kind,next[field],next[slot]||1)
      else if(kind==='audio'){
        if(before.sensitivity!==next.sensitivity)channels.audio.adjust()
        // A → B → A can be folded into a single configuration by the OBS
        // pipe. Confirm A's actual state without reopening the same track.
        if(before.micRevision!==next.micRevision)channels.audio.report()
      }else{
        if(before.camRevision!==next.camRevision)channels.video.report()
        if(before.center!==next.center||before.camRevision!==next.camRevision)
          channels.video.tune(next.center||0)
        else if(before.head!==next.head||before.eyes!==next.eyes||
          before.eyeLeft!==next.eyeLeft||before.eyeRight!==next.eyeRight||
          senseTongue(before)!==senseTongue(next))channels.video.tune()
      }
    }
    if(before.monitor!==next.monitor)peak=-100
    if(next.monitor&&(!before.monitor||before.scan!==next.scan))listDevices()
  }
  navigator.mediaDevices.addEventListener('devicechange',listDevices)
  window.configureCapture=configure
  configure(options)
  listDevices()
  const timer=setInterval(()=>{
    const now=performance.now()
    if(stopped||busy)return
    const voice=now-audioAt<250?audio:empty
    const signals=view?.pose?view.expressions:null
    const levels=expressions.update(signals,now,voice.key)
    if(options.monitor&&enabled('audio')&&now-lastMeter>=90){
      lastMeter=now
      window.reportLevel?.(Math.round(Math.min(0,Math.max(-100,peak)))).catch(()=>{})
      peak=-100
    }
    if(options.monitor&&enabled('video')&&now-lastFace>=100){
      lastFace=now
      const a=view?.alignment,p=view?.pose
      window.reportFace?.({revision:options.camRevision??1,status:view?.faceState||'loading',
        request:a?.request??0,phase:a?.phase??'idle',progress:a?.progress??0,
        roll:Math.round(p?.roll||0),yaw:Math.round(p?.yaw||0),pitch:Math.round(p?.pitch||0),
        frame:view?.faceFrame??0,rawLeft:view?.wink?.left??-1,rawRight:view?.wink?.right??-1,
        signals,talk:!!voice.key,
        left:Math.round((p?.left||0)*100),right:Math.round((p?.right||0)*100)
      }).catch(()=>{})
    }
    const blink=Math.max(0,1-Math.abs(now%4240-2900)/95)
    const face={...(view?.pose||{blink}),hands:view?.hands||[]}
    for(const side of ['left','right'])if(levels[side])face[side]=Math.max(face[side]||0,levels[side])
    const actor=encodeActor(voice.key,1+voice.motion*.024,tween.sample(face,now).pose)
    const frame=JSON.stringify(['pelusa',actor,actor])
    const values=signals?names.map(key=>Math.round(levels[key]*100)):null
    const signature=frame+'|'+(values?.join(',')||'')
    if(signature===previous&&now-last<450)return
    last=now
    previous=signature
    busy=true
    window.motion(frame,values).catch(()=>{}).finally(()=>{busy=false})
  },33)
  window.stopCapture=()=>{
    stopped=true
    clearInterval(timer)
    navigator.mediaDevices.removeEventListener('devicechange',listDevices)
    for(const channel of Object.values(channels))channel.stop()
    delete window.configureCapture
  }
}
