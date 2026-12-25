import {$,copy,request,showHelp} from './ui.mjs'
import {encodePose} from './format.mjs'
export function output(actor,getState){
  const id=crypto.randomUUID()
  const address=$('#obsUrl')
  address.value=location.origin+'/obs.html'
  $('#obsInfo').onclick=()=>showHelp('obsHelp')
  $('#copyObs').onclick=()=>copy(address,$('#copyObs'))
  address.onclick=()=>address.select()
  const status=$('#obsStatus')
  let busy=false,previous='',last=-2000,updated=-2000
  function report({viewers:n,controllers=0,legacy=false}){
    $('#otherPanel').hidden=!(legacy||controllers>(getState().running?1:0))
    const text=n<0?'Sin conexión':n?'OBS conectado':'OBS en espera'
    if(status.textContent!==text)status.textContent=text
    $('#obsInfo').classList.toggle('ok',n>0)
  }
  async function send(){
    if(busy)return
    const {face:f,scale,key,running,audio}=getState()
    const now=performance.now()
    if(!running&&!previous){
      if(now-updated<1700)return
      busy=true;updated=now
      try{report(await request('/api/status'))}catch{report({viewers:-1})}finally{busy=false}
      return
    }
    const packet=encodePose(key,scale,f)
    const data=JSON.stringify({id,data:packet,audio})
    if(now-last<23 || (data===previous&&now-last<600))return
    busy=true;last=now
    try{
      const result=await fetch('/pose',{method:'POST',headers:{'Content-Type':'application/json'},body:data,signal:AbortSignal.timeout(1200)})
      if(!result.ok)throw Error('pose')
      report(await result.json())
      previous=running?data:''
    }catch{report({viewers:-1})}finally{busy=false}
  }
  const blink=()=>{
    actor.blink()
    request('/api/blink',{}).catch(()=>report({viewers:-1}))
  }
  // AudioWorklet messages also invoke send(). Do not depend on requestAnimationFrame in minimized windows.
  function refresh(){
    const {key,face,scale}=getState()
    actor.update(key,face,scale)
    send()
  }
  setInterval(send,40)
  return {refresh,blink}
}
