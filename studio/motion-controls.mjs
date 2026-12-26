import {$,all,icon} from './ui.mjs'
import {GESTURES,clamp} from './format.mjs'
import {faceTools} from './face-tools.mjs'

export function demoPose(name,t){
  const wink=Math.max(0,Math.min(1,t*7,(.68-t)*6))
  if(name!=='show')return t>=.75?null:{x:0,y:0,roll:name==='left'?-4*wink:4*wink,[name]:wink}
  if(t>=7.8)return null
  const env=clamp(Math.min(t,7.8-t)*2.6,0,1)
  const gesture=Math.min(4,Math.max(0,Math.floor((t-2.4)/.93)))
  const right=t>2.27&&t<7.22?{
    x:.805+.068*Math.sin(6*t),y:.5+.068*Math.cos(4*t),
    angle:gesture===0?Math.sin(t*11)*28:6,gesture,scale:1
  }:null
  const left=t>3.94&&t<6.86?{
    x:.166+.04*Math.cos(5*t),y:.57+.085*Math.cos(4*t),angle:Math.sin(6*t)*18,gesture:0,scale:.98
  }:null
  const eye=at=>clamp((.26-Math.abs(t-at))*9,0,1)
  return {
    x:.58*Math.sin(2.55*t)*env,y:.2*Math.cos(3*t)*env,
    roll:10*Math.sin(2.8*t)*env,yaw:13*Math.sin(2.55*t)*env,pitch:7*Math.sin(4*t)*env,
    left:eye(.63),right:eye(1.76),hands:[left,right]
  }
}
export function motionControls(change,play,device){
  const panel=$('#motionDialog'),preview=$('#motionMirror'),screen=$('#actor')
  const ctx=preview.getContext('2d'),description=$('#motionLabel'),state=$('#motionState')
  const handStatus=$('#handStatus'),center=$('#center'),recenter=$('#recenter')
  let playing='',demoLabel='',timer,raf,signal='Cámara apagada',tip='Vista previa',lastRefresh=0
  const tools=faceTools(device,change,end,tryExpression)
  const {options}=tools
  recenter.onclick=()=>center.click()
  function report(face,slots,model){
    const active=$('#camera').getAttribute('aria-checked')==='true'
    const found=slots.filter(Boolean),n=found.length
    const message=!options.hands?'Manos apagadas':model==='error'?'Manos sin señal':model==='loading'?'Cargando manos…':
      !active?'Manos en espera':n===0?'Buscando manos':n===1?'1 mano':'2 manos'
    if(handStatus.textContent!==message)handStatus.textContent=message
    handStatus.parentElement.classList.toggle('live',!!n)
    handStatus.parentElement.classList.toggle('dangerText',model==='error')
    const eye=face?.left>.72&&face?.right>.72?'Parpadeo':face?.left>.72?'Guiño izq.':face?.right>.72?'Guiño der.':''
    const gestures=slots.map((h,i)=>h?(i?'Der. ':'Izq. ')+GESTURES[h.gesture]:'').filter(Boolean).join(' · ')
    tip=eye||gestures||(face?'En seguimiento':'Vista previa')
    signal=!active?'Activa la cámara en Estudio para seguir tus gestos. Puedes probar la demo sin cámara.':
      model==='error'?'Falló el seguimiento de manos. Apágalo y vuelve a encenderlo. El rostro sigue disponible.':
      $('#camStatus').textContent+' · '+(gestures||message)
  }
  function draw(now){
    if(!panel.open)return
    if(now-lastRefresh>=30){
      lastRefresh=now
      ctx.clearRect(0,0,600,600)
      ctx.drawImage(screen,0,0,600,600)
      const label=playing?demoLabel:tip
      if(label!==description.textContent)description.textContent=label
      if(state.textContent!==signal)state.textContent=signal
      recenter.disabled=center.disabled
    }
    raf=requestAnimationFrame(draw)
  }
  function end(){
    clearInterval(timer)
    playing=''
    $('#expressionTry').setAttribute('aria-pressed','false')
    play(null)
    for(const btn of all('[data-motion]'))btn.setAttribute('aria-pressed','false')
    $('[data-motion=show]').innerHTML=icon('Play')+'Demo'
  }
  function tryExpression(name,assist,mirror,label){
    end()
    playing=name
    demoLabel=label
    $('#expressionTry').setAttribute('aria-pressed','true')
    const at=performance.now()
    const side=(name==='browleft')===mirror?'left':'right'
    const key=name.startsWith('brow')&&name!=='browdown'?'brow'+side:name
    const step=()=>{
      const t=performance.now()-at
      if(t>=1800)return end()
      const gain=clamp(Math.min(t/160,(1800-t)/240),0,1)
      const pose={expressions:{[key]:gain}}
      if(assist)pose[side]=gain
      play(pose)
    }
    timer=setInterval(step,32)
    step()
  }
  for(const btn of all('[data-motion]')){
    btn.onclick=()=>{
      const name=btn.dataset.motion
      const same=name===playing
      end()
      if(same)return
      playing=name
      btn.setAttribute('aria-pressed','true')
      if(name==='show')btn.innerHTML=icon('Square')+'Parar'
      const start=performance.now()
      function step(){
        const pose=demoPose(name,(performance.now()-start)/1000)
        if(pose){
          const gesture=pose.hands?.[1]?.gesture
          demoLabel=pose.left>.2?'Guiño izq.':pose.right>.2?'Guiño der.':gesture!=null?
            ['Palma abierta','Puño','V de victoria','Pulgar arriba','Índice'][gesture]:'Cabeza'
          play(pose)
        }
        else end()
      }
      timer=setInterval(step,32)
      step()
    }
  }
  function open(tab){
    tools.selectTab(tab)
    panel.showModal()
    raf=requestAnimationFrame(draw)
  }
  $('#motionOpen').onclick=()=>open('movement')
  $('#expressionsOpen').onclick=()=>open('expression')
  panel.onclose=()=>{cancelAnimationFrame(raf);end()}
  return {...tools,report}
}
