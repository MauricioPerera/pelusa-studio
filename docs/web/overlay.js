import * as engine from './engine.js?v=4'
import {loadActor} from './actors.js'
import {decodeFrame,eventName,modes} from './frames.js?v=4'
import {names} from './expression-core.js?v=4'

// The source never opens a socket, asks for devices or displays UI. OBS
// delivers custom events via obs-browser, even in a different browser profile.
const chosen=new URL(location.href).searchParams.get('avatar')
const pinned=modes.includes(chosen)?chosen:null
const body=document.body
body.dataset.mode=pinned||'duo'
let cast=[],last=-Infinity,mostRecent
function draw(mode,poses){
  if(mode!==body.dataset.mode)body.dataset.mode=mode
  for(const {id,canvas,rig} of cast){
    if(mode!=='duo'&&mode!==id)continue
    const {mouth,face,scale}=poses[id]
    engine.render(canvas,rig,mouth,face,null,scale)
  }
}
function receive(data,levels){
  if(data==='idle'){
    last=-Infinity
    mostRecent=null
    if(cast.length)rest()
    return
  }
  const frame=decodeFrame(data,names,levels)
  if(!frame)return
  last=performance.now()
  mostRecent=frame
  if(!queued)queued=requestAnimationFrame(paint)
}
let queued=0
function paint(){
  queued=0
  if(mostRecent&&performance.now()-last<1600)draw(pinned||mostRecent.mode,mostRecent)
}
window.addEventListener(eventName,event=>receive(event.detail?.frame,event.detail?.expressions))
// A separate preview tab on the same website can use BroadcastChannel.
// The actual OBS connection does not rely on shared browser storage.
if(!window.obsstudio&&window.BroadcastChannel){
  const channel=new BroadcastChannel(eventName)
  channel.onmessage=e=>receive(e.data)
  window.addEventListener('pagehide',()=>channel.close(),{once:true})
}

// A stale or disconnected controller must never leave a mouth or hand stuck.
function idle(t){
  const phase=t%4.3
  return {mouth:'',scale:1,face:{blink:Math.max(0,1-Math.abs(phase-3)*11),
    roll:2*Math.sin(t*.8),pitch:1.2*Math.sin(t*1.4),x:.17*Math.sin(t),y:.07*Math.cos(t),hands:[]}}
}
function rest(){
  const now=performance.now()
  if(now-last<1600){
    // Some OBS configurations suspend animation frames while a scene is hidden.
    if(queued){cancelAnimationFrame(queued);paint()}
    return
  }
  draw(body.dataset.mode,{pelusa:idle(now/1000),miso:idle(now/1000+1.6)})
}
async function start(){
  cast=await Promise.all(['pelusa','miso'].filter(id=>!pinned||pinned==='duo'||id===pinned)
    .map(id=>loadActor(document.getElementById(id),id,engine)))
  if(mostRecent&&performance.now()-last<1600)draw(pinned||mostRecent.mode,mostRecent)
  else rest()
  setInterval(rest,65)
}
start().catch(()=>setTimeout(()=>location.reload(),6500))
