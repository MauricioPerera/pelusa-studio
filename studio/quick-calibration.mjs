import {$,toast} from './ui.mjs'
import {measure} from '../docs/web/voice-guide.js'

// The existing microphone keeps driving the mouth. Retain only the peak of
// each 100 ms interval, and apply a result only after explicit confirmation.
export function quickCalibration(profiles){
  const open=$('#quickOpen'),dialog=$('#quickDialog'),device=$('#quickDevice')
  const title=$('#quickPrompt'),hint=$('#quickHint'),progress=$('#quickBar')
  const start=$('#quickStart'),restore=$('#quickRestore'),apply=$('#quickApply')
  let run,timer,suggestion
  function stop(){
    clearInterval(timer)
    run=null
    suggestion=null
  }
  function status(text,detail){
    title.textContent=text
    hint.textContent=detail
  }
  function end(error){
    const previous=Math.round((-profiles.current().settings.threshold-23)/.4)
    const result=error?{error}:measure(run.samples,previous)
    stop()
    progress.hidden=true
    start.hidden=false
    start.textContent='Repetir'
    if(result.error)status('Prueba incompleta',result.error)
    else{
      suggestion=result.threshold
      status('Umbral sugerido · '+suggestion+' dB','Fondo '+result.noise+' dB · Voz '+result.voice+' dB. Comprueba el medidor al hablar.')
      apply.hidden=false
      apply.focus()
    }
  }
  function refresh(){
    const elapsed=performance.now()-run.at
    progress.value=100*Math.min(1,elapsed/9000)
    if(elapsed>=9000)return end()
    const quiet=elapsed<4000
    const seconds=Math.ceil(((quiet?4000:9000)-elapsed)/1000)
    const label=(quiet?'Guarda silencio':'Habla con normalidad')+' · '+seconds+' s'
    if(title.textContent!==label)status(label,quiet?'Deja el ruido de fondo habitual.':'Repite «Hola, así suena mi voz» hasta terminar.')
  }
  function sample(db){
    if(!run||!Number.isFinite(db))return
    const ms=performance.now()-run.at
    if(ms<0||ms>=9000)return
    const value=Math.max(-100,Math.min(0,Math.round(db)))
    const last=run.samples.at(-1)
    if(last&&Math.floor(last.ms/100)===Math.floor(ms/100))last.db=Math.max(last.db,value)
    else run.samples.push({ms,db:value})
  }
  open.onclick=()=>{
    stop()
    const previous=profiles.lastCalibration()
    restore.hidden=previous==null||previous===profiles.current().settings.threshold
    restore.textContent='Recuperar '+previous+' dB'
    status('4 segundos de silencio y 5 de voz','Colócate como en un directo. Al pulsar Empezar, guarda silencio hasta que se te pida hablar.')
    start.hidden=false
    start.textContent='Empezar'
    progress.hidden=apply.hidden=true
    dialog.showModal()
    start.focus()
  }
  start.onclick=()=>{
    stop()
    start.hidden=apply.hidden=restore.hidden=true
    progress.hidden=false
    run={samples:[],at:performance.now()}
    refresh()
    timer=setInterval(refresh,80)
    $('#quickCancel').focus()
  }
  function commit(value){
    if(open.disabled||value==null||!dialog.open)return
    profiles.calibrate(value)
    dialog.close()
    toast('Sensibilidad guardada para este micrófono · '+value+' dB')
  }
  apply.onclick=()=>commit(suggestion)
  restore.onclick=()=>commit(profiles.lastCalibration())
  $('#quickCancel').onclick=()=>dialog.close()
  dialog.onclose=stop
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&run)end('Mantén visible el estudio hasta terminar la medición.')
  })
  return {sample,available(on,label){
    open.disabled=!on
    open.title=on?'Medir el ruido de fondo y la voz':'Activa el micrófono para medir la sensibilidad'
    device.textContent=label
    if(!on&&dialog.open){stop();dialog.close()}
  }}
}
