'use strict'
// A guided view of the existing OBS microphone. This document never asks
// for a media stream. Only the level and the final summary reach the dock.
function calibrationView({$,request,inputs,changing,undo,refresh}){
  const panel=$('calibration'),button=$('calibrate'),back=$('back')
  const hint=$('volume-hint'),normalHint=hint.textContent
  const command=(name,id)=>request('/input/calibration/'+name+'/'+id,'POST')
  const cancel=id=>command('cancel',id).catch(()=>{})
  const available=p=>p?.loaded&&!p.error&&p.audio.state==='ready'&&/^[0-9a-f]{24}$/.test(p.audio.selected)
  let run,timer

  function layout(active){
    $('input-controls').hidden=$('scan').hidden=active
    panel.hidden=!active
    $('inputs-bar').toggleAttribute('data-calibrating',active)
    const name=active?'Voz y cámara':'Personajes'
    back.querySelector('span').textContent=name
    back.title='Volver a '+name
    back.setAttribute('aria-label',back.title)
    $('inputs').scrollTop=0
  }
  function stop(){
    clearInterval(timer)
    if(run?.id&&['quiet','speech'].includes(run.phase))cancel(run.id)
  }
  function leave(){
    if(!run)return false
    stop()
    run=null
    layout(false)
    refresh()
    if(!button.disabled)button.focus({preventScroll:true})
    else back.focus({preventScroll:true})
    return true
  }
  function screen(phase,step,title,tip=''){
    run.phase=panel.dataset.phase=phase
    const measuring=phase==='quiet'||phase==='speech'
    const review=phase==='done'||phase==='error'
    $('cal-phase').textContent=step
    $('cal-title').textContent=title
    $('cal-tip').textContent=tip
    $('cal-clock').hidden=!measuring
    $('cal-results').hidden=phase!=='done'
    $('cal-mark').hidden=phase!=='done'
    $('cal-meter').hidden=phase==='error'
    $('cal-privacy').hidden=review
    $('cal-cancel').hidden=review||phase==='saving'
    $('cal-undo').hidden=phase!=='done'||run.result?.level===run.previous
    $('cal-retry').hidden=$('cal-done').hidden=!review
    $('cal-retry').textContent=phase==='error'?'Reintentar':'Repetir'
    $('cal-retry').disabled=!available(inputs())
    $('cal-done').textContent=phase==='error'?'Volver':'Listo'
    if(review)$('cal-done').focus({preventScroll:true})
    $('inputs').scrollTop=0
  }
  function failure(message,uncertain=false){
    stop()
    screen('error',uncertain?'Comprueba la sensibilidad':'Sin cambios',
      uncertain?'OBS no confirmó el ajuste':'No se pudo calibrar',message)
  }
  function success(){
    clearInterval(timer)
    const {noise,voice,threshold,level}=run.result
    for(const [key,value] of Object.entries({noise,voice,threshold}))$(`cal-${key}`).textContent=value+' dB'
    $('cal-mark').style.left=(threshold+70)*100/70+'%'
    $('cal-undo').title='Restaurar '+run.previous+' %'
    screen('done',level===run.previous?'Tu ajuste ya era adecuado':'Guardado · Antes '+run.previous+' %',
      'Sensibilidad al '+level+' %')
  }
  function sync(){
    const p=inputs(),ready=available(p)
    button.disabled=!ready||changing()
    const help=p?.audio.state==='idle'?'Muestra la fuente para calibrar.':'Elige un micrófono en uso para calibrar.'
    button.title=ready?'Calibrar sensibilidad · 4 s de silencio y 5 s hablando':help
    hint.textContent=ready?normalHint:help
    if(!run)return
    $('save-status').textContent=run.label
    $('save-status').title=run.label
    const same=ready&&p.audio.selected===run.mic&&p.micRevision===run.revision
    if(run.phase==='error'||run.phase==='done'){
      $('cal-retry').disabled=!same
      $('cal-undo').disabled=!same||p.sensitivity!==run.result?.level
      return
    }
    if(!same)return failure('Cambió la entrada o se perdió la señal. Vuelve a Voz y cámara y comprueba el micrófono.',run.phase==='saving')
    if(run.phase==='saving'){
      if(run.result&&p.sensitivity===run.result.level&&p.calibrated===run.result.level)success()
    }else if(p.sensitivity!==run.previous)failure('La sensibilidad cambió durante la prueba. Vuelve a empezar.')
  }
  async function finish(take){
    clearInterval(timer)
    screen('saving','Calibración','Calculando sensibilidad…')
    try{
      const result=await (await command('finish',take.id)).json()
      if(run!==take||run.phase!=='saving')return
      run.result=result
      timer=setTimeout(()=>failure('Vuelve al panel y revisa el valor actual antes de repetir la prueba.',true),4500)
      sync()
    }catch(e){
      if(run===take&&run.phase==='saving')failure(e.message,e instanceof TypeError||e.name==='TimeoutError')
    }
  }
  function tick(){
    const elapsed=performance.now()-run.start
    const speaking=elapsed>=run.quietMs
    const remaining=(speaking?run.quietMs+run.speechMs:run.quietMs)-elapsed
    if(document.hidden||performance.now()-run.last>650)return failure('Mantén este panel visible durante los dos pasos.')
    run.last=performance.now()
    if(remaining<=0)return finish(run)
    if(speaking&&run.phase!=='speech')screen('speech','2 de 2 · Tu voz','Habla como en directo','Repite «Hola, así suena mi voz» hasta que termine el tiempo.')
    $('cal-seconds').textContent=Math.ceil(remaining/1000)+' s'
    $('cal-ring').style.strokeDashoffset=100-100*remaining/(speaking?run.speechMs:run.quietMs)
  }
  async function start(){
    const p=inputs()
    if(!available(p)||changing())return
    stop()
    const take=run={mic:p.audio.selected,revision:p.micRevision,previous:p.sensitivity,label:$('microphone').title}
    layout(true)
    screen('starting','Calibración','Guarda silencio','Preparando el micrófono…')
    sync()
    $('cal-cancel').focus({preventScroll:true})
    const at=performance.now()
    try{
      const info=await (await command('start',take.mic)).json()
      if(run!==take||run.phase!=='starting'){cancel(info.id);return}
      if(info.previous!==take.previous||performance.now()-at>450||document.hidden){
        cancel(info.id)
        return failure('La entrada tardó en responder. Mantén abierto el panel y vuelve a intentarlo.')
      }
      Object.assign(take,info,{start:performance.now(),last:performance.now()})
      screen('quiet','1 de 2 · Ruido de fondo','Guarda silencio','Mantén el ruido habitual de la habitación. Espera al aviso para hablar.')
      timer=setInterval(tick,50)
      tick()
    }catch(e){if(run===take&&run.phase==='starting')failure(e.message)}
  }
  button.onclick=$('cal-retry').onclick=start
  $('cal-cancel').onclick=$('cal-done').onclick=leave
  $('cal-undo').onclick=()=>{
    const previous=run.previous
    leave()
    undo(previous)
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&['starting','quiet','speech'].includes(run?.phase))leave()
  })
  return {sync,leave,signal(db,fraction){
    if(!run)return
    $('cal-signal').style.transform='scaleX('+fraction+')'
    $('cal-db').textContent=db+' dB'
  }}
}
