import test from 'node:test'
import assert from 'node:assert/strict'
import api from '../obs/expressions.js'
import {readExpressionSignals,tongueContrast} from '../docs/web/expression-signal.js'
import {mouthPose} from '../studio/expressions.mjs'
import {devices} from '../obs/devices.cjs'

function session(name){
  const run=api.guide(name,0)
  let frame=0,t=0
  return function hold(value,count,overrides={}){
    for(let i=0;i<count;i++)run.update({status:'found',signals:{[name]:value},frame:++frame,...overrides},t+=115)
    return {...run.result}
  }
}
test('Nine individually calibrated gestures, with measurable rest and release',()=>{
  for(const name of api.names){
    const hold=session(name)
    assert.equal(hold(8,18).phase,'pose')
    assert.equal(hold(10,14).phase,'pose')
    assert.equal(hold(55,11).phase,'release')
    const {phase,rest,peak}=hold(11,7)
    assert.deepEqual([phase,rest,peak],['result',8,55])
    const p={...api.defaults(name),gain:100,rest,peak}
    assert(api.valid(p))
    assert.deepEqual(api.decode(api.encode(p)),p)
    assert.equal(api.response(p,rest),0)
    assert.equal(api.response(p,peak),1)
    assert.equal(api.response({...p,gain:0},100),0)
    assert(api.response({...p,gain:135},29)>api.response(p,29))
  }
  assert.equal(api.names.length,9)
})
test('Speech, no face, no contrast, old frames or a device restart cannot apply a false calibration',()=>{
  for(const fault of [{talk:true},{status:'search'},{frame:1},{signals:null}]){
    const hold=session('smile')
    assert.equal(hold(0,75,fault).phase,'error')
  }
  for(const fault of [{},{talk:true},{frame:2},{status:'search'}]){
    const hold=session('jaw')
    assert.equal(hold(0,18).phase,'pose')
    assert.equal(hold(Object.keys(fault).length?90:3,130,fault).phase,'error')
  }
  const hold=session('pucker')
  assert.equal(hold(0,18).phase,'pose')
  assert.equal(hold(75,9).phase,'release')
  assert.equal(hold(72,75).phase,'error')
})
test('The voice has priority over every mouth shape, even during a smile',()=>{
  const m=api.mixer()
  m.configure([{...api.defaults('tongue'),gain:100}])
  const raw={smile:90,jaw:90,tongue:100,browleft:90,puff:90}
  assert(m.update(raw,200,'').tongue>.55)
  for(const [i,key] of ['a','e','i','o','u'].entries()){
    const e=m.update(raw,300+i*60,key)
    assert(e.smile>.8&&e.browleft>.8&&e.tongue===0&&e.jaw===0)
    const pose=mouthPose(key,e)
    assert.equal(pose.layer,key)
    assert.equal(pose.kind,'normal')
    assert(pose.sx>1)
  }
  assert.equal(m.update(raw,625,'').jaw,0)
  assert(m.update(raw,780,'').jaw>.9)
  assert.deepEqual(m.update(null,810,''),{})
  for(const [k,layer,kind] of [['smile','i','normal'],['jaw','a','normal'],['tongue','a','tongue'],
    ['pucker','u','kiss'],['sad','reposo','sad'],['puff','reposo','puff']]){
    const pose=mouthPose('',{[k]:1})
    assert.deepEqual([pose.layer,pose.kind],[layer,kind])
  }
})
test('Wink assistance is optional and isolated to the chosen brow',()=>{
  for(const side of ['left','right']){
    const m=api.mixer(),key='brow'+side
    assert(!m.update({[key]:100},200,'')[side])
    m.configure([{...api.defaults(key),assist:1}])
    const e=m.update({[key]:100},400,'a')
    assert(e[side]>.92)
    assert(!e[side==='left'?'right':'left'])
    assert(!m.update({browleft:95,browright:95},600,'')[side])
  }
})
test('The face worker produces bounded signals with the correct anatomical sides',()=>{
  const values={mouthSmileLeft:.9,mouthSmileRight:.7,jawOpen:1.1,browOuterUpLeft:1,
    mouthPucker:.42,mouthFunnel:.1,cheekPuff:.61,mouthFrownLeft:.5,browDownRight:.2}
  const categories=Object.entries(values).map(([categoryName,score])=>({categoryName,score}))
  assert.deepEqual(readExpressionSignals({faceBlendshapes:[{categories}]}),{
    smile:80,jaw:100,pucker:42,browdown:10,browleft:78,browright:0,puff:61,sad:25,tongue:0})
  assert.equal(readExpressionSignals({}),null)
})
test('Experimental tongue needs a contiguous contrast patch and ignores flat or dark areas',()=>{
  const pixels=new Uint8ClampedArray(40*26*4)
  assert.equal(tongueContrast(pixels),0)
  for(let i=0;i<pixels.length;i+=4)pixels.set([191,135,117,255],i)
  assert.equal(tongueContrast(pixels),0)
  for(let y=4;y<22;y++){
    for(let x=13;x<27;x+=2)pixels.set([227,65,89,255],4*(y*40+x))
  }
  assert.equal(tongueContrast(pixels),0)
  for(let y=4;y<22;y++){
    for(let x=14;x<27;x+=2)pixels.set([227,65,89,255],4*(y*40+x))
  }
  assert.equal(tongueContrast(pixels),1)
})
test('The private panel only writes recognized gestures to the active camera revision',()=>{
  const commands=[],broker=devices(line=>commands.push(line),()=>{})
  const settings={audio:true,video:true,capture:true,videoState:'ready',camRevision:7,
    expressions:[api.defaults('smile'),api.defaults('arbitrary')]}
  broker.receive('!settings '+JSON.stringify(settings))
  assert.deepEqual(broker.snapshot().expressions,[api.defaults('smile')])
  const post=path=>broker.handle('POST','/input/expression/'+path,status=>status)
  for(const s of ['xx/100/0/0/0','jaw/135/80/82/0','jaw/201/8/50/0','jaw/0/8/50/1','puff/5/12/103/0'])
    assert.equal(post(s+'/7'),400)
  assert.equal(post('browleft/115/0/50/1/6'),409)
  assert.equal(post('browleft/115/0/50/1/7'),202)
  broker.receive('!settings '+JSON.stringify({...settings,video:false}))
  assert.equal(post('jaw/100/0/0/0/7'),409)
  assert.deepEqual(commands,['SET expression browleft 115 0 50 1 7'])
  broker.close()
})
