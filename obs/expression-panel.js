'use strict'

// A schematic mirror uses the same scores as the avatar. The dock never
// receives a camera image or needs its own permission to open a device.
function expressionView({$,refresh,adjust,flush}){
  const core=globalThis.PelusaExpressions,preview=core.mixer()
  const page=$('expressions'),back=$('back'),reset=$('reset-expression')
  const choice=$('expression-choice'),gain=$('expression-gain'),assist=$('expression-assist')
  const start=$('expression-calibrate'),retry=$('expression-retry'),apply=$('expression-apply')
  const device=$('expression-device'),step=$('expression-step'),meter=$('expression-meter')
  const progress=$('expression-progress'),canvas=$('expression-face'),ctx=canvas.getContext('2d')
  for(const name of core.names)choice.add(new Option(core.gestures[name][0],name))
  let revision,video,face,run,profile,active=false

  function layout(open,testing=false){
    page.hidden=!open
    $('input-controls').hidden=$('scan').hidden=open
    reset.hidden=!open||testing
    $('expression-controls').hidden=choice.hidden=testing
    $('expression-guide').hidden=step.hidden=!testing
    const label=testing?'Expresiones':'Personajes'
    back.querySelector('span').textContent=label
    back.title='Volver a '+label
    back.setAttribute('aria-label',back.title)
    $('inputs').scrollTop=0
  }
  function end(){
    run=null
    layout(true)
    refresh()
    ;(start.disabled?back:start).focus({preventScroll:true})
  }
  function leave(){
    if(page.hidden)return false
    if(run){end();return true}
    face=video=null
    preview.update(null,performance.now())
    layout(false)
    return false
  }
  function draw(raw,now){
    const e=preview.update(raw,now,face?.talk)
    const color=raw?'#65ebd6':'#919cab'
    ctx.setTransform(2,0,0,2,0,0)
    ctx.clearRect(0,0,92,87)
    ctx.strokeStyle=color
    ctx.lineCap=ctx.lineJoin='round'
    const oval=(x,y,w,h,fill,line=0)=>{
      ctx.beginPath()
      ctx.ellipse(x,y,w,h,0,0,Math.PI*2)
      ctx.fillStyle=fill
      ctx.fill()
      if(line){ctx.lineWidth=line;ctx.stroke()}
    }
    const curve=(x,y,a,b,u,v,w=2.2)=>{
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(a,b,u,v)
      ctx.lineWidth=w
      ctx.stroke()
    }
    const puff=e.puff||0,frown=e.browdown||0,smile=e.smile||0,sad=e.sad||0
    oval(46,43,39,39,color+'10')
    oval(46,43,32+3*puff,32,'#20363e',1.8)
    for(const s of [-1,1]){
      const side=s<0?'left':'right',x=46+s*13
      const y=30-8*(e['brow'+side]||0)+3*frown
      const closed=Math.max(e[side]||0,raw?(face[side]||0)/100:0)
      curve(x-6*s,y+3*frown-3*sad,x,y-4,x+6*s,y-3*frown)
      oval(x,41,4,Math.max(1,5.5*(1-closed)),color)
      oval(x+7*s,51,4+5*puff,2+6*puff,'rgba(255,144,174,'+(.14+smile*.5+puff*.4)+')')
    }
    const kiss=e.pucker||0,tongue=e.tongue||0,w=10+5*smile-6*kiss-3*puff
    const open=Math.max((e.jaw||0)*8,tongue*6,kiss*4,face?.talk&&raw?5:0)
    const bend=8*smile-8*sad
    if(open>1){
      const y=56-.44*bend
      ctx.lineWidth=1.7
      ctx.beginPath()
      ctx.moveTo(46-w,y)
      ctx.quadraticCurveTo(46,56+.6*bend-2*open,46+w,y)
      ctx.quadraticCurveTo(46,56+.6*bend+2*open,46-w,y)
      ctx.fillStyle='#10232a'
      ctx.fill()
      ctx.stroke()
    }else curve(46-w,56-bend*.55,46,57+bend,46+w,56-bend*.55)
    if(tongue)oval(46,61,5,7*tongue,'#ff92ad')
  }
  function showGuide(now){
    const {phase,hint,progress:percent,rest,peak}=run.update(face,now)
    const order={rest:1,pose:2,release:3}[phase]
    const [name,instruction]=core.gestures[profile.name]
    device.textContent=name.split(' · ')[0]+(order?' · '+order+' de 3':'')
    const title={rest:'Relaja el rostro',pose:'Haz el gesto',release:'Vuelve al reposo',
      result:'Gesto medido',error:'Prueba incompleta'}[phase]
    if(step.textContent!==title)step.textContent=title
    step.dataset.phase=phase
    $('expression-prompt').textContent=hint||{
      rest:'Mira al frente y mantén el rostro relajado.',
      pose:instruction+' Mantén el gesto.',
      release:'Suelta el gesto y vuelve a mirar al frente.',
      result:'Reposo '+rest+' % · Gesto '+peak+' %. Al aplicar, la sensibilidad quedará al 100 %.'
    }[phase]
    progress.hidden=!order
    progress.firstElementChild.style.transform='scaleX('+percent/100+')'
    retry.hidden=!!order
    apply.hidden=phase!=='result'
  }
  function display(){
    const now=performance.now(),name=profile.name
    const raw=active&&face?.status==='found'?face.signals:null
    const value=raw?.[name]??0
    const state=!video?'Sin conexión':video.state==='off'?'Cámara apagada':
      video.state==='idle'?'En pausa':video.state==='starting'?'Conectando…':
      !active?'Cámara no disponible':!raw?'Buscando rostro…':
      face.talk?'Voz activa':!profile.gain&&!run?'Gesto desactivado':profile.peak?'Calibrado':'Rostro detectado'
    $('expression-state').textContent=state
    $('expression-value').textContent=raw?'Señal '+value+' %':'—'
    meter.firstElementChild.style.transform='scaleX('+value/100+')'
    draw(raw,now)
    if(run)showGuide(now)
  }
  function sync(prefs,picking,pending){
    if(page.hidden)return
    const changed=revision!==prefs?.camRevision
    revision=prefs?.camRevision
    video=prefs?.video
    active=!picking&&Number.isSafeInteger(revision)&&['ready','nohands'].includes(video?.state)
    const name=choice.value
    const queued=pending&&core.decode(pending)
    profile=queued?.name===name?queued:core.setting(prefs?.expressions,name)
    if(changed||!active)face=null
    if(run&&(changed||!active||run.original!==core.encode(profile))){
      run=null
      layout(true)
    }
    const previewProfile=run?.result.phase==='result'?{...profile,...run.result,gain:100}:
      run?{...profile,gain:100}:profile
    preview.configure([previewProfile,...(prefs?.expressions||[])])
    choice.disabled=!!pending
    reset.disabled=start.disabled=!active||!!pending
    gain.disabled=assist.disabled=!active||!!(queued&&queued.name!==name)
    gain.value=profile.gain
    gain.setAttribute('aria-valuetext',profile.gain+' %')
    $('expression-percent').textContent=profile.gain+' %'
    const isBrow=name==='browleft'||name==='browright'
    $('expression-link').hidden=!isBrow
    assist.checked=!!profile.assist
    $('expression-link').lastElementChild.textContent='Guiñar el ojo '+(name==='browleft'?'izquierdo':'derecho')+' al levantar esta ceja'
    const camera=video?.options.find(o=>o.id===video.selected)?.title||video?.label
    device.title='Expresiones'+(camera?' · '+camera:'')
    if(!run)device.textContent=device.title
    const mark=meter.lastElementChild
    mark.hidden=!!run||!profile.gain
    mark.style.left=(profile.peak?profile.rest+Math.max(2,(profile.peak-profile.rest)*.14):core.gestures[name][2])+'%'
    meter.title='La marca blanca indica cuándo comienza la expresión.'
    $('expression-help').textContent=!active?'Abre Voz y cámara y comprueba que la cámara esté en uso.':
      name==='tongue'?'Usa luz frontal y calibra en silencio. Los labios o las sombras pueden confundir la detección.':
      isBrow?'El guiño se activa al levantar una sola ceja.':
      'Al hablar, el micrófono marca las vocales. El 0 % apaga el gesto.'
    display()
  }
  function begin(){
    if(start.disabled)return
    run=core.guide(profile.name,performance.now())
    run.original=core.encode(profile)
    layout(true,true)
    refresh()
    $('expression-cancel').focus({preventScroll:true})
  }
  choice.onchange=refresh
  gain.oninput=()=>adjust({...profile,gain:gain.valueAsNumber},true)
  gain.onchange=flush
  assist.onchange=()=>adjust({...profile,assist:Number(assist.checked)})
  reset.onclick=()=>adjust(core.defaults(choice.value))
  start.onclick=retry.onclick=begin
  $('expression-cancel').onclick=end
  apply.onclick=()=>{
    if(!active||run?.result.phase!=='result'||run.original!==core.encode(profile))return
    const entry={...profile,rest:run.result.rest,peak:run.result.peak,gain:100}
    end()
    adjust(entry)
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&run)end()
  })
  return {enter:()=>layout(true),leave,sync,signal(sample){
    if(page.hidden)return
    face=active&&sample?.revision===revision?sample:null
    const phase=run?.result.phase
    display()
    if(phase!=='result'&&run?.result.phase==='result')refresh()
  }}
}
