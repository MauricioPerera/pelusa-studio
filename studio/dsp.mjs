import {VOWELS,validateName,clamp,check} from './format.mjs'

export const RATE=48000
export const STEP=20
export const HOP=RATE*STEP/1000
export const GUIDE=['silencio',...VOWELS]
export const SEGMENT=2
export const DURATION=GUIDE.length*SEGMENT
export const MAX_SECONDS=120
export const BANDS=18
export const ENGINE='pelusa-48k-v1'
export const RANGES={
  threshold:[-76,-8,1], gain:[-18,24,1], hold:[0,360,STEP],
  stable:[0,140,STEP], smoothing:[0,90,5], hysteresis:[0,12,1]
}
export const DEFAULTS={threshold:-43,gain:0,hold:80,stable:40,smoothing:40,hysteresis:3}
export function validateProfile(p){
  check(p?.engine===ENGINE,'Este archivo no es un perfil de voz compatible.')
  const model={},settings={}
  for(const v of VOWELS){
    const row=p.model?.[v]
    check(Array.isArray(row)&&row.length===BANDS&&row.every(n=>Number.isFinite(n)&&Math.abs(n)<=60),'Datos inválidos para la vocal '+v.toUpperCase()+'.')
    model[v]=row.slice()
  }
  for(const [key,[min,max,step]] of Object.entries(RANGES)){
    const n=p.settings?.[key]
    check(Number.isInteger(n)&&n>=min&&n<=max&&(n-min)%step===0,'Ajuste de voz fuera de rango. Revisa '+key+'.')
    settings[key]=n
  }
  return {engine:ENGINE,name:validateName(p.name),model,settings}
}
const round=(n,p=1)=>Number(n.toFixed(p))
export function quantile(xs,p){
  const sorted=xs.slice().sort((a,b)=>a-b)
  return sorted[Math.floor((sorted.length-1)*p)]
}
const frameSize=HOP*2
const hann=Float64Array.from({length:frameSize},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(frameSize-1)))
const bins=[]
for(let hz=100;hz<=3300;hz+=40){
  const pos=(BANDS-1)*Math.log1p((hz-100)/1100)/Math.log1p(3200/1100)
  const k=Math.min(BANDS-1,Math.floor(pos))
  bins.push({c:2*Math.cos(2*Math.PI*hz/RATE),k,f:pos-k})
}
// Goertzel bands of pre-emphasized, Hann-weighted PCM. All frames have the same length.
function envelope(samples){
  const windowed=new Float64Array(frameSize)
  const bands=new Float64Array(BANDS)
  for(let i=1;i<frameSize;i++) windowed[i]=(samples[i]-.96*samples[i-1])*hann[i]
  for(const {c,k,f} of bins){
    let a=0,b=0
    for(const x of windowed){
      const v=x+c*a-b
      b=a
      a=v
    }
    const power=Math.max(0,a*a+b*b-c*a*b)
    bands[k]+=power*(1-f)
    if(k+1<BANDS) bands[k+1]+=power*f
  }
  const peak=Math.max(...bands,1e-12)
  const logs=Array.from(bands,v=>10*Math.log10(.0001+v/peak))
  const mean=logs.reduce((a,b)=>a+b,0)/BANDS
  return logs.map(x=>x-mean)
}
export function toPCM(samples){
  const pcm=new Int16Array(samples.length)
  for(let i=0;i<samples.length;i++)pcm[i]=clamp(Math.round(samples[i]*32768),-32768,32767)
  return pcm
}
export function createExtractor(){
  const samples=new Float64Array(frameSize)
  return function extract(pcm){
    samples.copyWithin(0,HOP)
    let sum=0,clipped=0
    for(let i=0;i<HOP;i++){
      const s=(pcm[i]||0)/32768
      samples[HOP+i]=s
      sum+=s*s
      if(Math.abs(s)>=.995)clipped++
    }
    const db=10*Math.log10(sum/HOP+1e-12)
    return {db,clipped,features:db>-100?envelope(samples):Array(BANDS).fill(0)}
  }
}
export function extractAll(pcm){
  const extract=createExtractor()
  const frames=[]
  for(let i=0;i<pcm.length;i+=HOP)frames.push(extract(pcm.subarray(i,i+HOP)))
  return frames
}
function distance(a,b){
  let d=0
  for(let i=0;i<BANDS;i++)d+=(a[i]-b[i])**2
  return d
}
export function classify(features,model){
  let best='',score=Infinity
  for(const key of VOWELS){
    const d=distance(features,model[key])
    if(d<score){score=d;best=key}
  }
  return best
}
export function calibrate(frames,name='Mi voz'){
  const count=SEGMENT*1000/STEP
  check(frames.length===count*GUIDE.length,'Usa la toma guiada completa de 12 segundos.')
  // Discard boundaries so reaction time does not move the sampling window.
  const section=i=>frames.slice(i*count+20,(i+1)*count-15)
  const noise=Math.max(-96,quantile(section(0).map(f=>f.db),.9))
  const model={},metrics=[],warnings=[]
  let voice=0
  for(const [i,v] of VOWELS.entries()){
    const part=section(i+1)
    const dbs=part.map(f=>f.db)
    const typical=quantile(dbs,.7)
    const clipped=part.reduce((s,f)=>s+f.clipped,0)/(part.length*HOP)
    const key=v.toUpperCase()
    check(clipped<.01,'La '+key+' satura. Baja la entrada del micrófono y repite la toma.')
    check(typical>=-68,'No se distingue la '+key+'. Acércate al micrófono y sostén la vocal.')
    check(typical-noise>=10,'La '+key+' está demasiado cerca del ruido. Deja silencio al inicio y repite en un lugar tranquilo.')
    const voiced=part.filter(f=>f.db>=Math.max(typical-12,noise+6))
    check(voiced.length>=25,'Sostén la '+key+' durante el intervalo completo.')
    const level=quantile(voiced.map(f=>f.db),.2)
    voice=Math.min(voice,level)
    model[v]=Array.from({length:BANDS},(_,j)=>round(quantile(voiced.map(f=>f.features[j]),.5),3))
    metrics.push({key,db:round(level),ms:voiced.length*STEP})
    if(clipped>.0001)warnings.push('Hay picos altos en '+key+'. Prueba con menos volumen.')
  }
  check(voice-noise>=8,'No hay margen suficiente entre las vocales y el ruido de fondo.')
  for(let i=0;i<VOWELS.length;i++){
    for(const b of VOWELS.slice(i+1)){
      const a=VOWELS[i]
      const diff=Math.sqrt(distance(model[a],model[b])/BANDS)
      check(diff>.35,'Las vocales '+a.toUpperCase()+' y '+b.toUpperCase()+' son casi idénticas. Repite pronunciando las cinco en orden.')
      if(diff<2.3)warnings.push('Pueden confundirse '+a.toUpperCase()+' y '+b.toUpperCase()+'.')
    }
  }
  // Place the gate 6–18 dB below the quietest vowel and at least 4 dB above noise.
  const threshold=clamp(Math.round(Math.max(noise+4,voice-clamp((voice-noise)*.45,6,18))),-76,-8)
  const settings={...DEFAULTS,threshold,hysteresis:clamp(Math.floor((threshold-noise)/2),2,5)}
  const profile=validateProfile({engine:ENGINE,name,model,settings})
  return {profile,noise:round(noise),voice:round(voice),margin:round(voice-noise),metrics,warnings}
}
export function createDetector(profile){
  let active=false,key='',smooth=null,choice='',age=0,quiet=0,motion=0
  return frame=>{
    const s=profile.settings
    const db=frame.db+s.gain
    const above=db>=s.threshold-(active?s.hysteresis:0)
    if(above){
      smooth=frame.features.map((v,i)=>smooth?v+(smooth[i]-v)*s.smoothing/100:v)
      const next=classify(smooth,profile.model)
      if(choice===next)age+=STEP
      else{age=0;choice=next}
      if(!active||age>=s.stable)key=next
      quiet=0
      active=true
    }else{
      quiet+=STEP
      if(quiet>s.hold){
        active=false
        choice=key=''
        smooth=null
        age=0
      }
    }
    motion+=(clamp((db-s.threshold)/24,0,1)-motion)*.26
    return {db:round(db),key,motion:round(motion,4),clipped:frame.clipped>0}
  }
}
export function replay(frames,profile){
  return frames.map(createDetector(profile))
}
export function wav(pcm){
  const buffer=new ArrayBuffer(44+pcm.length*2)
  const v=new DataView(buffer)
  function label(p,s){ for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i)) }
  label(0,'RIFF'); v.setUint32(4,buffer.byteLength-8,true); label(8,'WAVEfmt ')
  v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true)
  v.setUint32(24,RATE,true); v.setUint32(28,RATE*2,true); v.setUint16(32,2,true); v.setUint16(34,16,true)
  label(36,'data'); v.setUint32(40,pcm.length*2,true)
  for(let i=0;i<pcm.length;i++)v.setInt16(44+i*2,pcm[i],true)
  return buffer
}
