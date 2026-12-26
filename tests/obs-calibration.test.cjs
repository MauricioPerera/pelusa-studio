const assert=require('node:assert/strict')
const {test}=require('node:test')
const {measure,duration,quietMs}=require('../obs/calibration.cjs')
const {devices}=require('../obs/devices.cjs')

function readings(noise=-62,voice=-32){
  return Array.from({length:duration/100},(_,i)=>{
    const ms=50+i*100
    return {ms,db:ms<quietMs||i%7===0?noise:voice}
  })
}
test('Ajuste repetible, sensible al volumen de la voz y al ruido de fondo',()=>{
  const normal=measure(readings(),50)
  assert.deepEqual(normal,{noise:-62,voice:-32,threshold:-45,level:55,previous:50})
  const noisy=measure(readings(-45),50)
  const soft=measure(readings(-62,-44),50)
  assert(noisy.level<normal.level)
  assert(soft.level>normal.level)
  assert.equal(measure(readings(),54).level,54) // Same quantized threshold
  const knocks=readings()
  for(const i of [14,23,59,66])knocks[i].db=-8
  assert.deepEqual(measure(knocks,50),normal)
  for(let noise=-100;noise<=-15;noise++){
    for(let voice=noise;voice<0;voice++){
      const result=measure(readings(noise,voice),50)
      if(result.error)continue
      assert(Number.isInteger(result.level)&&result.level>=0&&result.level<=100)
      assert.equal(-23-Math.round(result.level*.4),result.threshold)
      assert(result.threshold>=noise+5&&result.threshold<=voice-3)
    }
  }
})
test('Sin cambios con silencio, impulsos, saturación, pausas largas o lecturas incompletas',()=>{
  const burst=readings(-68,-68)
  burst[52].db=-8
  const short=readings(-68,-68)
  for(let i=46;i<=61;i++)short[i].db=-35
  const missed=readings().filter(({ms})=>ms<5000||ms>5800)
  const bad=readings()
  bad[14].db=NaN
  for(const entries of [[],burst,short,bad,missed,readings().slice(0,75),readings(-100,-100),
    readings(-47,-41),readings(-65,-1),readings(-24,-9),readings(-95,-67)]){
    const result=measure(entries,50)
    assert(result.error)
    assert.equal(result.level,undefined)
  }
})
test('El detector de la boca responde a la voz suave y vuelve a cerrar con ruido',async()=>{
  const {createDetector,DEFAULTS}=await import('../studio/dsp.mjs')
  const {generic}=await import('../scripts/defaults.mjs')
  const model=generic()
  for(const [noise,voice] of [[-75,-54],[-36,-22]]){
    const {threshold}=measure(readings(noise,voice),50)
    const detect=createDetector({settings:{...DEFAULTS,threshold},model})
    const sample=db=>detect({db,features:model.a,clipped:0}).key
    assert.equal(sample(noise),'')
    assert.equal(sample(voice),'a')
    // Allow the worklet's short hold time to elapse, including hysteresis.
    for(let i=0;i<6;i++)sample(noise)
    assert.equal(sample(noise),'')
  }
})

function session(t){
  let now=0
  const sent=[]
  const broker=devices(command=>sent.push(command),()=>{},()=>now)
  const settings={mic:'Voz',camera:'Cámara',micSlot:1,camSlot:1,audio:true,video:true,
    audioState:'ready',videoState:'ready',capture:true,sensitivity:50,micRevision:1,calibrated:-1}
  function configure(patch){broker.receive('!settings '+JSON.stringify(Object.assign(settings,patch)))}
  function list(labels=['Voz','Voz USB']){broker.receive('!devices '+JSON.stringify({audio:labels,video:['Cámara']}))}
  configure({})
  list()
  t.after(()=>broker.close())
  const post=url=>broker.handle('POST',url,(status,data)=>({status,...data}))
  const mic=broker.snapshot().audio.selected
  const start=()=>post('/input/calibration/start/'+mic)
  const finish=id=>post('/input/calibration/finish/'+id)
  const cancel=id=>post('/input/calibration/cancel/'+id)
  function feed(entries){
    const base=now
    for(const {ms,db} of entries){
      now=base+ms
      broker.receive('!level '+db)
    }
    now=base+duration
  }
  return {start,finish,cancel,post,feed,configure,list,sent,broker}
}
test('Solo una orden de nivel tras la confirmación de ambas etapas',t=>{
  const {start,finish,feed,sent}=session(t)
  const {id,quietMs,speechMs}=start()
  assert.equal(quietMs+speechMs,9000)
  feed(readings())
  assert.deepEqual(sent,['WATCH 1'])
  assert.equal(finish('f'.repeat(24)).status,409)
  assert.equal(finish(id).level,55)
  assert.equal(finish(id).status,409)
  assert.deepEqual(sent,['WATCH 1','SET calibrated 55 1'])
})
test('Una calibración igual al nivel anterior se guarda y los mensajes de otra entrada se descartan',t=>{
  const s=session(t)
  s.configure({sensitivity:55})
  const {id}=s.start()
  s.feed(readings())
  assert.equal(s.finish(id).level,55)
  assert.equal(s.sent.at(-1),'SET calibrated 55 1')
  s.configure({hasProfile:true,calibrated:55})
  assert.equal(s.broker.snapshot().calibrated,55)
  assert.equal(s.post('/input/level/38/1').status,202)
  assert.equal(s.sent.at(-1),'SET level 38 1')
  s.configure({mic:'Voz USB',micRevision:2,sensitivity:50,hasProfile:false,calibrated:-1})
  assert.equal(s.broker.snapshot().calibrated,null)
  assert.equal(s.post('/input/level/99/1').status,409)
  assert.equal(s.post('/input/undo/70/1').status,409)
  assert.equal(s.post('/input/level/70').status,400)
  s.configure({audio:false,micRevision:3})
  assert.equal(s.post('/input/level/100/3').status,409)
  assert.equal(s.sent.at(-1),'SET level 38 1')
})
test('Cancelación, sustitución de prueba y cambios de fuente invalidan las muestras',t=>{
  const s=session(t)
  const old=s.start().id
  const next=s.start().id
  s.cancel(old)
  s.feed(readings(-55,-54))
  assert.equal(s.finish(old).status,409)
  assert.equal(s.finish(next).status,422)
  assert.equal(s.finish(s.start().id).status,409)
  for(const change of [
    id=>s.cancel(id),
    ()=>{s.configure({capture:false});assert.equal(s.start().status,409);s.configure({capture:true})},
    ()=>{s.configure({mic:'Voz USB'});s.configure({mic:'Voz'})},
    ()=>{s.configure({audioState:'missing'});s.configure({audioState:'ready'})},
    ()=>{s.list(['Voz USB']);s.list()},
    ()=>{s.configure({sensitivity:80});s.configure({sensitivity:50})}
  ]){
    const {id}=s.start()
    s.feed(readings())
    change(id)
    assert.equal(s.finish(id).status,409)
  }
  assert.deepEqual(s.sent,['WATCH 1'])
})
