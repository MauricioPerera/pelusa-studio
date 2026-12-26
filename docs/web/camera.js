import {modelFile} from './models.js'

// One in-flight frame per detector. A slow hand inference cannot stall
// the face or the audio worklet. Never queue up old camera frames.
function detector(kind,runtime,report,failed){
  const worker=new Worker(new URL('./vision-worker.js?v=4',import.meta.url),{name:'Pelusa '+kind})
  let pending=false,ready=false,closed=false,revision=0,last=-Infinity,tuning
  let timer=setTimeout(failed,60000)
  worker.onerror=worker.onmessageerror=()=>{if(!closed)failed()}
  worker.onmessage=({data})=>{
    if(closed)return
    clearTimeout(timer)
    if(data.error)return failed()
    if(data.ready){
      ready=true
      if(tuning)worker.postMessage({tuning})
    }
    else pending=false
    if(data.ready||data.revision===revision)report(data)
  }
  worker.postMessage({kind,runtime})
  return {
    tune(next){
      tuning=next
      if(!closed&&ready)worker.postMessage({tuning})
    },
    reset(){
      if(!ready)return
      revision++
      worker.postMessage({reset:true})
    },
    async sample(video,now){
      if(closed||!ready||pending||now-last<(kind==='face'?38:72))return
      pending=true
      last=now
      const ticket=revision
      let bitmap
      try{
        bitmap=await createImageBitmap(video)
        if(closed||ticket!==revision){bitmap.close();pending=false;return}
        timer=setTimeout(failed,8000)
        worker.postMessage({bitmap,now,revision},[bitmap])
      }catch{
        bitmap?.close()
        if(!closed)failed()
      }
    },
    close(){
      closed=true
      clearTimeout(timer)
      worker.terminate()
    }
  }
}

export async function track(stream,signal,withHands,update,fail){
  // Reading frames directly keeps capture running when requestAnimationFrame
  // stops in a covered or minimized browser. Never retain a backlog of video.
  let reader,video
  if(window.MediaStreamTrackProcessor){
    try{
      const source=new MediaStreamTrackProcessor({track:stream.getVideoTracks()[0],maxBufferSize:1})
      reader=source.readable.getReader()
    }catch{}
  }
  if(!reader){
    video=document.createElement('video')
    video.muted=true
    video.playsInline=true
    video.srcObject=stream
  }
  let face,hand,frame,previous=-1,seen=0,lastHands=0
  const view={pose:null,hands:[],faceState:'loading',handState:'off',wink:null,faceFrame:0}
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame)
    face?.close()
    hand?.close()
    reader?.cancel().catch(()=>{})
    if(video){video.pause();video.srcObject=null}
  },{once:true})
  const [bytes]=await Promise.all([modelFile('runtime',signal),video?.play()])
  if(signal.aborted)return
  const runtime=new Blob([bytes],{type:'application/wasm'})
  function hands(enabled){
    withHands=enabled
    hand?.close()
    hand=null
    view.hands=[]
    view.handState='off'
    // Give face tracking priority on cold connections.
    if(enabled&&view.faceState!=='loading'){
      const unavailable=()=>{
        hand?.close()
        hand=null
        view.hands=[]
        view.handState='error'
        update(view)
      }
      view.handState='loading'
      try{
        hand=detector('hands',runtime,data=>{
          view.handState='ready'
          if(data.hands){
            lastHands=performance.now()
            view.hands=data.hands
          }
          update(view)
        },unavailable)
      }catch{unavailable()}
    }
    update(view)
  }
  function center(){
    face.reset()
    view.pose=null
    view.wink=null
    view.expressions=null
    view.alignment=null
    view.faceState='center'
    update(view)
  }
  face=detector('face',runtime,data=>{
    if(data.ready){
      view.faceState='search'
      hands(withHands)
      return
    }
    view.alignment=data.alignment
    view.wink=data.wink
    view.expressions=data.expressions
    view.faceFrame++
    if(data.pose){
      seen=performance.now()
      view.pose=data.pose
      view.faceState='found'
    }else if(!view.pose){
      view.faceState=data.detected?'center':'search'
    }
    update(view)
  },fail)
  function expire(now){
    if(view.pose&&now-seen>400){
      view.pose=null
      view.wink=null
      view.expressions=null
      view.faceState='search'
      update(view)
    }
    if(view.hands.length&&now-lastHands>330){
      view.hands=[]
      update(view)
    }
  }
  async function consume(){
    while(!signal.aborted){
      const {value,done}=await reader.read()
      if(done){if(!signal.aborted)fail();break}
      const now=performance.now()
      try{
        if(!signal.aborted){
          expire(now)
          await Promise.all([face.sample(value,now),hand?.sample(value,now)])
        }
      }finally{value.close()}
    }
  }
  function tick(now){
    if(signal.aborted)return
    if(video.readyState>=2&&video.currentTime!==previous){
      previous=video.currentTime
      face.sample(video,now)
      hand?.sample(video,now)
    }
    expire(now)
    frame=requestAnimationFrame(tick)
  }
  // A muted or unplugged device can stop producing frames without an ended
  // event. Clear the previous head and hand positions even during a stall.
  const expiry=setInterval(()=>expire(performance.now()),350)
  signal.addEventListener('abort',()=>clearInterval(expiry),{once:true})
  if(reader)consume().catch(()=>{if(!signal.aborted)fail()})
  else frame=requestAnimationFrame(tick)
  return {center,hands,tune:face.tune}
}
