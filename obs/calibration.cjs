'use strict'
// The controller emits a peak of the detector's 20 ms RMS levels about
// every 100 ms. Use those messages once each, independently of UI polling.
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
  const interrupted={error:'Faltaron lecturas del micrófono. Mantén el panel visible e inténtalo de nuevo.'}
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

module.exports={measure,quietMs,speechMs,duration}
