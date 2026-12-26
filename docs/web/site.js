import {liveInputs} from './live.js?v=4'
import {gesturePanel} from './gesture-panel.js?v=4'
import {voiceGuide} from './voice-guide.js?v=4'
import {names} from './expression-core.js?v=4'
import {loadActor} from './actors.js'
import {encodeActor} from './frames.js?v=4'
import {obsPanel} from './obs-panel.js'

const $=selector=>document.querySelector(selector)
const player=$('#demo')
const motion=$('#motion')
const back=$('#back-to-duo')
const feedback=$('#feedback')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const actions=[...document.querySelectorAll('[data-action]')]
const performers=[...document.querySelectorAll('[data-actor]')]
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x))

// The animated preview works before and independently of device permissions.
async function actor(button,engine){
  const cast=await loadActor(button.querySelector('canvas'),button.dataset.actor,engine)
  return {...cast,button}
}

function animate(cast,render){
  const lengths={talk:2.35,wink:1.12,wave:2.18,expression:2.1}
  const vowels=['a','e','','u','a','','o','i','e','','a','o','u','e','','a','i','o','']
  const gaze={x:0,y:0,until:0}
  let mode='duo',active='',elapsed=0,clock=0,last=0,frame=0,showing=true
  let paused=reduced.matches
  function clearAction(){
    active=''
    actions.forEach(button=>button.classList.remove('active'))
    $('#gesture-try').classList.remove('active')
  }
  const gestures=gesturePanel(cast,render,()=>{
    clearAction()
    active='expression'
    elapsed=0
    $('#gesture-try').classList.add('active')
    wake()
  },clearAction)
  const live=liveInputs(()=>{
    clearAction()
    if(paused)setPaused(false)
  },()=>obs.connected(),background,gestures,voiceGuide())
  const obs=obsPanel({select,background,refresh:()=>{draw();wake()},stopDevices:()=>{
    live.stopAll('OBS desconectado. Dispositivos apagados.')
    cast.forEach(actor=>actor.tween.reset())
    draw()
  }})

  function pose(actor,index,{voice,video,levels}){
    const blue=actor.id==='pelusa',sign=blue?-1:1
    const time=clock+index*1.36
    const looking=!paused&&clock<gaze.until
    const loop=clock%14
    const wave=active==='wave'?elapsed:!active&&!paused&&!live.active()&&!obs.opened()?loop-(blue?0:6.2):-1
    const hello=wave>=0&&wave<1.87
    const winking=active==='wink'?elapsed-index*.08:-1
    const wink=clamp(Math.min(winking*6,(.85-winking)*6))
    const talking=active==='talk'
    const blinkPhase=time%(blue?4.25:3.52)
    const blink=paused||wink?0:clamp((.105-Math.abs(blinkPhase-2.85))*15)
    const t=elapsed+(blue?0:.135)
    const mouth=talking?vowels[Math.floor(t*8)]||'':voice?voice.key:hello&&wave<1.36?'a':''
    const hands=video?.hands.slice()||[null,null]
    if(hello){
      hands[blue?0:1]={
        x:.5+sign*(.293+.021*Math.cos(7*wave)),y:.476+.047*Math.cos(wave*7),
        angle:sign*(10+19*Math.sin(wave*11)),gesture:0,scale:.94
      }
    }
    const targetX=looking?gaze.x:-sign*.16+Math.sin(time*1.3)*.22
    const targetY=looking?gaze.y:Math.sin(time*1.58)*.12
    actor.x=(actor.x??targetX)*.78+targetX*.22
    actor.y=(actor.y??targetY)*.78+targetY*.22
    // A manual gesture temporarily overrides only its own channel. Both
    // puppets use the same live sample, even when switching in and out of duo.
    const face=video?{...(video.pose||{blink}),hands}:{
      x:actor.x,y:actor.y,blink,left:blue?wink:0,right:blue?0:wink,hands,
      roll:sign*(3.1+wink*8+(hello?3:0))+2.3*Math.sin(time*1.77)+actor.x*3,
      pitch:actor.y*10+Math.sin(time*1.9)*2+(talking?Math.sin(t*16)*3:0),
      yaw:actor.x*15
    }
    if(video&&wink)face[blue?'left':'right']=wink
    if(levels){
      face.expressions=levels
      for(const side of ['left','right'])if(levels[side])face[side]=Math.max(face[side]||0,levels[side])
    }
    if(!actor.seen&&hello)actor.tween.sample(face,0)
    actor.seen=true
    const {pose:state}=actor.tween.sample(face,performance.now())
    const lift=talking&&mouth?1.015:1+(voice?.motion||0)*.024
    if(!actor.button.hidden&&showing&&!document.hidden)render(actor.canvas,actor.rig,mouth,state,null,lift)
    if(obs.opened())return encodeActor(mouth,lift,state)
  }
  function draw(){
    const now=performance.now(),sample=live.read(now)
    const preview=active==='expression'?clamp(Math.min(elapsed*5,(lengths.expression-elapsed)*4)):0
    sample.levels=gestures.sample(sample,now,preview)
    if(obs.opened()){
      const packet=[mode,...cast.map((actor,i)=>pose(actor,i,sample))]
      if(sample.levels)packet.push(names.map(k=>Math.round((sample.levels[k]||0)*100)))
      obs.push(JSON.stringify(packet))
    }else for(const [i,actor] of cast.entries())if(!actor.button.hidden)pose(actor,i,sample)
  }
  function advance(now){
    if(!last||now-last>=32){
      const dt=last?clamp((now-last)/1000,0,.085):0
      last=now
      if(!paused)clock+=dt
      if(active){
        elapsed+=dt
        if(elapsed>=lengths[active])clearAction()
      }
      draw()
    }
  }
  // Chromium suspends animation frames when OBS or a game covers this tab.
  // In that case the audio worklet and the camera drive the output clock.
  function background(){
    const now=performance.now()
    if(obs.connected()&&(!showing||document.hidden||now-last>90)&&(!paused||active))advance(now)
  }
  function tick(now){
    frame=0
    if(!showing||document.hidden||(paused&&!active))return
    advance(now)
    if(!paused||active)frame=requestAnimationFrame(tick)
  }
  function wake(){
    if(!frame&&showing&&!document.hidden&&(!paused||active)){
      last=0
      frame=requestAnimationFrame(tick)
    }
  }
  function setPaused(next){
    paused=next
    player.dataset.paused=String(next)
    motion.title=next?'Reanudar animación':'Pausar animación'
    motion.setAttribute('aria-label',motion.title)
    motion.querySelector('use').setAttribute('href',next?'#play':'#pause')
    if(next){
      const wasLive=live.active()
      live.stopAll('Dispositivos apagados.')
      gestures.cancel()
      clearAction()
      cancelAnimationFrame(frame)
      frame=0
      if(wasLive||obs.connected()){
        cast.forEach(actor=>actor.tween.reset())
        draw()
      }
    }else wake()
  }
  function select(next){
    mode=next
    obs.changed(mode)
    player.dataset.mode=mode
    back.hidden=mode==='duo'
    $('.demo-label').hidden=!back.hidden
    for(const {button,id,rig,tween} of cast){
      button.hidden=mode!=='duo'&&mode!==id
      button.title=mode==='duo'?'Ver solo a '+rig.manifest.name:'Ver a los dos'
      button.setAttribute('aria-label',button.title)
      tween.reset()
    }
    $('#hint').lastChild.textContent=back.hidden?'¡Pruébalos!':'¡Pruébame!'
    feedback.textContent=mode==='duo'?'Pelusa y Miso':cast.find(a=>a.id===mode).rig.manifest.name
    draw()
    wake()
  }
  for(const {button,id} of cast){
    button.disabled=false
    button.onclick=()=>select(mode===id?'duo':id)
  }
  back.onclick=()=>{
    const previous=cast.find(a=>a.id===mode)
    const keyboard=back.matches(':focus-visible')
    select('duo')
    if(keyboard)previous.button.focus({preventScroll:true})
  }
  for(const b of actions){
    b.disabled=false
    b.onclick=()=>{
      clearAction()
      active=b.dataset.action
      elapsed=0
      feedback.textContent={talk:'Vocales animadas sin sonido',wave:'Saludo con la mano',wink:'Guiño'}[active]
      actions.forEach(btn=>btn.classList.toggle('active',btn===b))
      wake()
    }
  }
  motion.disabled=false
  motion.onclick=()=>setPaused(!paused)
  reduced.addEventListener('change',e=>setPaused(e.matches))
  const stage=$('.stage')
  document.addEventListener('pointermove',e=>{
    if(paused||!showing||e.pointerType==='touch')return
    const r=stage.getBoundingClientRect()
    gaze.x=clamp((e.clientX-r.left-r.width*.5)/(r.width*.5),-1,1)
    gaze.y=clamp((e.clientY-r.top-r.height*.55)/(r.height*.6),-1,1)
    gaze.until=clock+2.1
  },{passive:true})
  new IntersectionObserver(([entry])=>{
    showing=entry.isIntersecting
    if(showing)wake()
    else if(!obs.connected())live.stopAll('Dispositivos apagados al salir de la demo.')
  }).observe(player)
  document.addEventListener('visibilitychange',wake)
  draw()
  player.classList.add('ready')
  setPaused(paused)
  obs.navigate()
  gestures.navigate()
}

async function start(){
  try{
    const engine=await import('./engine.js?v=4')
    const cast=await Promise.all(performers.map(el=>actor(el,engine)))
    animate(cast,engine.render)
  }catch(error){
    console.warn('Demo sin animación interactiva',error)
    $('#live').hidden=$('.controls').hidden=$('.booth').hidden=$('#hint').hidden=true
    $('#fallback').hidden=false
  }
}
start()

const copy=$('#copy'),message=$('#copied')
let timeout
copy.hidden=false
copy.onclick=async()=>{
  const address=$('.address code')
  clearTimeout(timeout)
  try{
    await navigator.clipboard.writeText(address.textContent)
    message.textContent='Dirección copiada'
    copy.querySelector('use').setAttribute('href','#check')
  }catch{
    const range=document.createRange()
    range.selectNodeContents(address)
    const selection=getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    message.textContent='Usa la opción Copiar de tu dispositivo.'
  }
  timeout=setTimeout(()=>{
    message.textContent=''
    copy.querySelector('use').setAttribute('href','#copy-icon')
  },3000)
}
const dialog=$('dialog'),screenLink=$('.screen')
if(dialog.showModal){
  screenLink.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    dialog.querySelector('img').src=screenLink.href
    dialog.showModal()
  }
  dialog.onclick=e=>{if(e.target===dialog||e.target.closest('button'))dialog.close()}
}
