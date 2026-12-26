'use strict'

// Camera settings share the dock's capture controller, never a second stream.
function motionView({$,request,refresh,adjust,flush}){
  const page=$('motion'),open=$('tune-camera'),back=$('back'),reset=$('reset-motion')
  const head=$('motion-head'),left=$('motion-left'),right=$('motion-right'),center=$('center-head')
  const guide=$('wink-guide'),apply=$('wink-apply'),retry=$('wink-retry'),tip=$('wink-tip')
  const tests=[$('test-left'),$('test-right')]
  const progress=$('motion-progress'),title=$('motion-state'),hint=$('motion-hint')
  const preview=$('motion-preview')
  let revision,video,face,run,timeout,notice,gesture,gestureUntil=0,connected=false,test,waiting=false
  const active=()=>connected&&['ready','nohands'].includes(video?.state)
  const cancel=op=>request('/input/center/'+op.rev+'/cancel/'+op.id,'POST').catch(()=>{})

  function returnTo(label){
    back.querySelector('span').textContent=label
    back.title='Volver a '+label
    back.setAttribute('aria-label',back.title)
    $('inputs').scrollTop=0
  }
  function layout(show){
    $('input-controls').hidden=$('scan').hidden=show
    page.hidden=reset.hidden=!show
    returnTo(show?'Voz y cámara':'Personajes')
  }
  function message(text,help,tone=''){
    if(title.textContent!==text)title.textContent=text
    if(hint.textContent!==help)hint.textContent=help
    title.dataset.tone=tone
  }
  function draw(p){
    preview.dataset.found=String(!!p)
    const angle=p?.roll||0,x=(p?.yaw||0)*.36,y=(p?.pitch||0)*.38
    $('mini-head').setAttribute('transform','translate('+x+' '+y+') rotate('+angle+' 44 39)')
    $('mini-eyes').setAttribute('transform','translate('+x*.5+' '+y*.35+')')
    for(const side of ['left','right']){
      const closed=(p?.[side]||0)/100
      $('mini-'+side).setAttribute('ry',Math.max(.9,5.6*(1-closed)))
    }
  }
  function finish(text,tone){
    clearTimeout(timeout)
    run=null
    if(text)notice={text,tone,until:performance.now()+3200}
    center.textContent='Centrar cabeza'
    progress.hidden=true
    enableTests()
  }
  function stop(){
    if(run?.id)cancel(run)
    finish()
  }
  function leave(){
    if(page.hidden)return false
    if(test){closeTest();return true}
    stop()
    face=notice=null
    layout(false)
    refresh()
    ;(open.disabled?back:open).focus({preventScroll:true})
    return true
  }
  function enableTests(){
    for(const button of tests)button.disabled=!active()||open.disabled||!!run||waiting
  }
  function testLayout(enabled){
    page.dataset.testing=String(enabled)
    $('motion-controls').hidden=reset.hidden=center.hidden=enabled
    guide.hidden=tip.hidden=!enabled
    progress.hidden=!enabled
    returnTo(enabled?'Calibrar cámara':'Voz y cámara')
  }
  function closeTest(focus=true){
    const button=$('test-'+test.result.side)
    test=null
    gestureUntil=0
    testLayout(false)
    if(focus){
      refresh()
      ;(button.disabled?back:button).focus({preventScroll:true})
    }
  }
  function startTest(side){
    if(!active()||waiting||run||open.disabled)return
    test=winkTest(side,performance.now())
    test.original=[head.valueAsNumber,left.valueAsNumber,right.valueAsNumber]
    notice=null
    guide.dataset.side=side
    testLayout(true)
    display()
    $('wink-cancel').focus({preventScroll:true})
  }
  function showTest(now){
    const {side,label,phase,reason,level,progress:percent}=test.update(face,now)
    const outcome=phase==='result',failed=phase==='error'
    const step={open:1,close:2,release:3}[phase]
    const name='Ojo '+label
    $('motion-device').textContent=step?name+' · '+step+' de 3':name
    const prompt={open:'Abre ambos ojos',close:'Cierra el ojo '+label,release:'Vuelve a abrirlo',
      result:'Guiño detectado',error:'Prueba incompleta'}
    const help={open:'Mira al frente con la cabeza quieta.',close:'Mantén el otro ojo abierto hasta que avance la barra.',
      release:'Mira al frente con ambos ojos abiertos.'}
    if(outcome)help.result='Sensibilidad actual '+test.original[side==='left'?1:2]+' %. Sugerida '+level+' %.'
    const text=prompt[phase]
    if(title.textContent!==text)title.textContent=text
    title.dataset.tone=outcome?'good':failed?'warning':''
    tip.textContent=reason||help[phase]
    progress.hidden=outcome||failed
    progress.firstElementChild.style.transform='scaleX('+percent/100+')'
    const found=face?.status==='found'
    for(const [id,key] of [['left','rawLeft'],['right','rawRight']]){
      const fraction=found?Math.max(0,face[key]||0)/100:0
      $('strength-'+id).style.transform='scaleX('+fraction+')'
    }
    retry.hidden=!outcome&&!failed
    apply.hidden=!outcome
    if(outcome)apply.textContent='Aplicar '+level+' %'
  }
  function display(){
    if(page.hidden)return
    const now=performance.now()
    const found=active()&&face?.status==='found'
    draw(found?face:null)
    if(test)return showTest(now)
    if(!active()){
      if(run)stop()
      if(video?.state==='idle')return message('Cámara en pausa','Muestra la fuente del personaje para centrar la cabeza.')
      if(video?.state==='starting')return message('Conectando…','Espera a que la cámara esté en uso.')
      return message(connected?'Cámara no disponible':'Sin conexión','Vuelve a Voz y cámara y revisa la entrada.','warning')
    }
    if(run){
      const sample=run.id&&run.id===face?.request?face:null
      progress.firstElementChild.style.transform='scaleX('+(sample?.progress||0)/100+')'
      if(sample?.phase==='done')finish('Cabeza centrada','good')
      else if(sample?.phase==='timeout')finish('No se pudo centrar','warning')
      else{
        const prompt={open:'Abre ambos ojos',search:'Buscando rostro…',hold:'Mantén la cabeza quieta'}
        return message(prompt[sample?.phase]||'Mira al frente','Mantén ambos ojos abiertos y mira al frente.')
      }
    }
    if(notice&&now<notice.until){
      const ok=notice.tone==='good'
      return message(notice.text,ok?'Gira la cabeza y guiña cada ojo para probar.':'Se conserva el centro anterior. Inténtalo de nuevo.',notice.tone)
    }
    if(!found){
      if(face?.status==='center')return message('Abre ambos ojos','Mira al frente para establecer la posición inicial.')
      return message('Buscando rostro…','Mira a la cámara con buena luz para iniciar el seguimiento.')
    }
    const l=face.left>=65,r=face.right>=65
    if(l||r){
      gesture=l&&r?'Parpadeo':l?'Guiño izquierdo':'Guiño derecho'
      gestureUntil=now+400
    }
    const help=Number(head.value)===0?'Cabeza fija. Los ojos y la boca siguen activos.':
      'Sube la sensibilidad del ojo que te cueste cerrar.'
    message(now<gestureUntil?gesture:'Rostro detectado',help,'good')
  }
  function sync(prefs,picking,pending){
    video=prefs?.video
    connected=!!prefs
    waiting=!!pending
    open.disabled=!connected||picking||video.selected==='off'||!Number.isInteger(prefs.camRevision)
    if(page.hidden)return
    const values=prefs&&(pending?pending.split('/').map(Number):
      [prefs.motion.head,prefs.motion.left,prefs.motion.right])
    if(test&&(revision!==prefs?.camRevision||open.disabled||!active()||
        values.some((v,i)=>v!==test.original[i])))closeTest(false)
    if(revision!==prefs?.camRevision||!active()){
      if(run)stop()
      revision=prefs?.camRevision
      face=notice=null
      gestureUntil=0
    }
    const label=$('camera').title
    $('motion-device').title=label
    if(!test)$('motion-device').textContent=label
    head.disabled=left.disabled=right.disabled=reset.disabled=open.disabled
    center.disabled=!active()||open.disabled
    enableTests()
    if(prefs){
      for(const [i,field] of [head,left,right].entries()){
        field.value=values[i]
        field.setAttribute('aria-valuetext',values[i]+' %')
        $(['head-value','left-value','right-value'][i]).textContent=values[i]+' %'
      }
    }
    display()
  }
  open.onclick=()=>{
    layout(true)
    refresh()
    ;(center.disabled?back:center).focus({preventScroll:true})
  }
  center.onclick=async()=>{
    if(run){stop();display();return}
    if(!active()||test)return
    const op=run={rev:revision}
    enableTests()
    notice=null
    center.textContent='Cancelar'
    progress.hidden=false
    display()
    timeout=setTimeout(()=>{
      if(run!==op)return
      if(op.id)cancel(op)
      finish('Sin respuesta de la cámara','warning')
      display()
    },10500)
    try{
      const {id}=await (await request('/input/center/'+op.rev,'POST')).json()
      op.id=id
      if(run!==op)cancel(op)
    }catch{
      if(run===op){finish('No se pudo centrar','warning');display()}
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&test){closeTest(false);refresh()}
    if(document.hidden&&run){stop();display()}
  })
  for(const field of [head,left,right]){
    field.oninput=()=>adjust(head.valueAsNumber,left.valueAsNumber,right.valueAsNumber,true)
    field.onchange=flush
  }
  reset.onclick=()=>adjust(100,100,100,false)
  for(const side of ['left','right'])$('test-'+side).onclick=()=>startTest(side)
  $('wink-cancel').onclick=()=>closeTest()
  retry.onclick=()=>startTest(test.result.side)
  apply.onclick=()=>{
    if(!test||test.result.phase!=='result'||!active()||waiting)return
    const {side,level}=test.result
    const values=test.original.slice()
    values[side==='left'?1:2]=level
    closeTest()
    adjust(...values,false)
  }
  return {sync,leave,signal(sample){
    if(page.hidden)return
    face=sample?.revision===revision?sample:null
    display()
  }}
}
