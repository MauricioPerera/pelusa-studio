import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calibrate,extractAll,replay,RATE,toPCM,createDetector,wav,validateProfile,DEFAULTS,ENGINE} from '../studio/dsp.mjs'

function testTone(amp=.18,noise=.0008){
  const x=new Float64Array(RATE*12)
  for(let i=0;i<x.length;i++){
    const k=Math.floor(i/RATE/2)
    const f=[0,300,500,900,1650,2800][k]
    x[i]=(k?amp*Math.sin(i*2*Math.PI*f/RATE):0)+noise*Math.sin(i*.137)
  }
  return toPCM(x)
}
test('Reanálisis idéntico, WAV y perfil JSON reproducibles',()=>{
  const input=testTone()
  const frames=extractAll(input)
  const a=calibrate(frames)
  const w=wav(input)
  const reload=new Int16Array(w,44)
  assert.deepEqual(reload,input)
  const b=calibrate(extractAll(reload))
  assert.deepEqual(a,b)
  const imported=validateProfile(JSON.parse(JSON.stringify(a.profile)))
  const output=replay(frames,imported)
  assert.equal(output.length,600)
  assert.deepEqual(output,replay(frames,b.profile))
  assert.deepEqual([50,150,250,350,450,550].map(i=>output[i].key),['','a','e','i','o','u'])
})
test('Rechaza una toma incompleta, saturación, ruido, ausencia de voz o una única vocal',()=>{
  const frame=(db,clipped=0)=>({db,clipped,features:Array(18).fill(2)})
  const fake=(silence,voice)=>[...Array(100).fill(silence),...Array(500).fill(voice)]
  assert.throws(()=>calibrate([]),/12 segundos/)
  assert.throws(()=>calibrate(fake(frame(-60),frame(-88))),/No se distingue/)
  assert.throws(()=>calibrate(fake(frame(-60),frame(-3,40))),/satura/)
  assert.throws(()=>calibrate(fake(frame(-35),frame(-32))),/ruido/)
  assert.throws(()=>calibrate(fake(frame(-70),frame(-20))),/idénticas/)
})
test('Histéresis, retención y tiempo de cambio en bloques completos',()=>{
  const model=Object.fromEntries([...'aeiou'].map((k,i)=>[k,Array(18).fill(i)]))
  const p={name:'Prueba',engine:ENGINE,model,settings:{...DEFAULTS,smoothing:0}}
  const detect=createDetector(validateProfile(p))
  const step=(db,v='a')=>detect({features:model[v],db,clipped:0}).key
  assert.equal(step(-45),'')
  assert.equal(step(-41),'a')
  assert.equal(step(-45),'a')
  assert.equal(step(-21,'e'),'a')
  assert.equal(step(-21,'e'),'a')
  assert.equal(step(-21,'e'),'e')
  for(let i=0;i<4;i++)assert.equal(step(-85),'e')
  assert.equal(step(-85),'')
  assert.throws(()=>validateProfile({...p,settings:{...DEFAULTS,hold:-20}}),/rango/)
  assert.throws(()=>validateProfile({...p,model:{...model,a:[1,2]}}),/vocal/)
})
