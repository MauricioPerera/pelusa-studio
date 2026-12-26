// Estimate a voice threshold from levels only. No audio leaves the worklet.
const quietMs=4000, speechMs=5000, duration=quietMs+speechMs
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value))
const gate=percent=>-23-Math.round(percent*.4)
function percentile(values,p){
  const sorted=values.slice().sort((a,b)=>a-b)
  return sorted[Math.floor((sorted.length-1)*p)]
}

// Leave time to release the mouse and react to the change of prompt.
// Missing data is never interpreted as a quiet room.
function measure(samples,previous){
  const quiet=[],speech=[]
  let last=0
  const interrupted={error:'Faltaron lecturas del micrófono. Mantén la pestaña visible e inténtalo de nuevo.'}
  for(const {ms,db} of samples){
    if(!Number.isFinite(ms)||ms<last||ms-last>650||!Number.isFinite(db)||db< -100||db>0)return interrupted
    last=ms
    if(ms>=800&&ms<quietMs-200)quiet.push(db)
    if(ms>=quietMs+500&&ms<duration)speech.push({ms,db})
  }
  if(quiet.length<18||speech.length<28||duration-last>500)return interrupted
  const noise=percentile(quiet,.9)
  const levels=speech.map(s=>s.db)
  const typical=percentile(levels,.7)
  if(noise> -28)return {error:'El fondo está demasiado alto. Reduce el ruido y guarda silencio en el primer paso.'}
  if(typical< -60)return {error:'La voz apenas se oye. Comprueba el micrófono y acércate un poco más.'}
  if(typical-noise<10)return {error:'La voz se confunde con el fondo. Guarda silencio al inicio y luego habla más cerca del micrófono.'}
  if(levels.filter(db=>db>=-2).length>=levels.length*.08)
    return {error:'La señal es demasiado fuerte. Aléjate un poco del micrófono y repite la prueba.'}

  // Ignore pauses and isolated knocks. Require speech across most of the
  // prompt, then protect the quieter part of the spoken phrase.
  const spoken=speech.filter(s=>s.db>=Math.max(noise+7,typical-12))
  const sections=new Set(spoken.map(s=>Math.floor(4*(s.ms-quietMs-500)/(speechMs-500))))
  if(spoken.length<speech.length*.3||sections.size<3)
    return {error:'La frase fue muy corta. Habla durante todo el segundo paso.'}
  const voice=percentile(spoken.map(s=>s.db),.2)
  const gap=voice-noise
  if(gap<9)return {error:'Hay poco margen entre fondo y voz. Reduce el ruido o habla más cerca del micrófono.'}
  // The worklet closes 3 dB below its trigger. Leave at least 2 dB more
  // above noise and keep the chosen gate within the dock's actual range.
  const target=clamp(Math.round(Math.max(noise+5,voice-clamp(gap*.45,6,18))),-63,-23)
  const level=gate(previous)===target?previous:Math.round((-target-23)/.4)
  const threshold=gate(level)
  if(threshold-noise<5||voice-threshold<3)
    return {error:'La voz queda fuera del rango de sensibilidad. Acércate al micrófono y vuelve a probar.'}
  return {noise,voice,threshold,level,previous}
}

export {measure}

export function voiceGuide(){
  const $=id=>document.getElementById(id)
  const slider=$('sensitivity'),output=document.querySelector('.sensitivity output')
  const open=$('voice-start'),card=$('voice-guide'),title=$('voice-title'),hint=$('voice-hint')
  const progress=$('voice-progress'),apply=$('voice-apply'),repeat=$('voice-repeat')
  const settings=new Map()
  let device,control,run,timer

  function adjust(level){
    slider.value=level
    output.textContent=level+' %'
    if(device)settings.set(device,level)
    control?.adjust()
  }
  function cancel(){
    clearInterval(timer)
    run=null
    slider.disabled=false
    card.hidden=true
    open.parentElement.hidden=false
  }
  function status(){
    const label=control?'Calibrar voz':'Activa el micrófono para calibrar'
    open.disabled=!control
    open.textContent=label
    $('voice-duration').hidden=!control
  }
  function attach(id,mic){
    device=id
    control=mic
    adjust(settings.get(id)??(settings.size?50:slider.valueAsNumber))
    status()
  }
  function detach(){
    device=control=null
    cancel()
    status()
  }
  // One peak per 100 ms window. Never interpolate missing input samples.
  function read(db,now){
    if(!run||run.result||!Number.isFinite(db))return
    const ms=now-run.start
    if(ms>=duration)return
    const prev=run.samples.at(-1)
    const level=clamp(Math.round(db),-100,0)
    if(prev&&Math.floor(prev.ms/100)===Math.floor(ms/100))prev.db=Math.max(prev.db,level)
    else run.samples.push({ms,db:level})
  }
  function tick(){
    const ms=performance.now()-run.start
    if(ms>=duration){
      clearInterval(timer)
      const result=run.result=measure(run.samples,slider.valueAsNumber)
      run.samples=[]
      title.textContent=result.error?'Repite la prueba':'Sensibilidad sugerida · '+result.level+' %'
      hint.textContent=result.error||'Fondo '+result.noise+' dB · Voz '+result.voice+' dB · Ajuste actual '+result.previous+' %'
      progress.hidden=true
      repeat.hidden=false
      apply.hidden=!!result.error
      return
    }
    const quiet=ms<quietMs
    const message=quiet?'1 de 2 · Guarda silencio':'2 de 2 · Habla como en directo'
    if(title.textContent!==message){
      title.textContent=message
      hint.textContent=quiet?'Deja que se escuche el ruido de fondo durante 4 segundos.':'Repite «Hola, así suena mi voz» durante 5 segundos.'
    }
    progress.value=100*(quiet?ms/quietMs:(ms-quietMs)/speechMs)
  }
  function begin(){
    if(!control)return
    cancel()
    run={device,start:performance.now(),samples:[]}
    open.parentElement.hidden=slider.disabled=true
    card.hidden=progress.hidden=false
    apply.hidden=repeat.hidden=true
    tick()
    timer=setInterval(tick,80)
    $('voice-cancel').focus({preventScroll:true})
    card.scrollIntoView({block:'nearest',behavior:'instant'})
  }
  open.onclick=repeat.onclick=begin
  $('voice-cancel').onclick=()=>{cancel();open.focus({preventScroll:true})}
  apply.onclick=()=>{
    if(!control||run?.device!==device||!Number.isInteger(run.result?.level))return
    const {level}=run.result
    cancel()
    adjust(level)
    open.focus({preventScroll:true})
    $('feedback').textContent='Sensibilidad del micrófono ajustada al '+level+' %.'
  }
  slider.oninput=()=>adjust(slider.valueAsNumber)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  window.addEventListener('pagehide',cancel)
  status()
  return {attach,detach,read,cancel}
}
