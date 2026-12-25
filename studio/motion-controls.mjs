import {$,all,fillRange,icon,store} from './ui.mjs'
import {GESTURES,clamp} from './format.mjs'

const defaults={head:1,eyes:1,hands:true,mirror:true}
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
export function motionControls(change,play){
  const panel=$('#motionDialog'),preview=$('#motionMirror'),screen=$('#actor')
  const ctx=preview.getContext('2d'),description=$('#motionLabel'),state=$('#motionState')
  const head=$('#headAmount'),eyes=$('#eyeAmount'),hands=$('#handsEnabled'),mirror=$('#mirrorEnabled')
  const handStatus=$('#handStatus'),center=$('#center'),recenter=$('#recenter')
  const saved=store.get('movement',defaults)
  const options={head:Number.isFinite(saved.head)?clamp(saved.head,0,1.6):1,
    eyes:Number.isFinite(saved.eyes)?clamp(saved.eyes,.6,1.5):1,hands:saved.hands!==false,mirror:saved.mirror!==false}
  let playing='',demoLabel='',timer,raf,signal='Cámara apagada',tip='Vista previa',lastRefresh=0
  function update(save=false){
    head.value=Math.round(options.head*100)
    eyes.value=Math.round(options.eyes*100)
    $('#headValue').textContent=head.value+' %'
    $('#eyeValue').textContent=eyes.value+' %'
    hands.setAttribute('aria-checked',options.hands)
    mirror.setAttribute('aria-checked',options.mirror)
    fillRange(head);fillRange(eyes)
    if(save){
      store.set('movement',options)
      change()
    }
  }
  head.oninput=()=>{options.head=head.valueAsNumber/100;update(true)}
  eyes.oninput=()=>{options.eyes=eyes.valueAsNumber/100;update(true)}
  hands.onclick=()=>{options.hands=!options.hands;update(true)}
  mirror.onclick=()=>{options.mirror=!options.mirror;update(true)}
  $('#motionReset').onclick=()=>{Object.assign(options,defaults);update(true)}
  recenter.onclick=()=>center.click()
  update()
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
    play(null)
    for(const btn of all('[data-motion]'))btn.setAttribute('aria-pressed','false')
    $('[data-motion=show]').innerHTML=icon('Play')+'Demo'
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
  $('#motionOpen').onclick=()=>{
    panel.showModal()
    raf=requestAnimationFrame(draw)
  }
  panel.onclose=()=>{cancelAnimationFrame(raf);end()}
  return {options,report}
}
