import test from 'node:test'
import assert from 'node:assert/strict'
import {faceControl} from '../docs/web/face-control.js'
import {faceFilter} from '../docs/web/tracking.js'
import {devices} from '../obs/devices.cjs'
import {winkTest} from '../obs/winks.js'

function eye(score=0){return {x:0,y:0,gap:.22*(1-score),score}}
function face(patch={}){
  return {cx:.5,cy:.5,roll:0,pitch:0,yaw:0,left:eye(),right:eye(),...patch}
}
const shifted=face({cx:.54,cy:.56,roll:.21,pitch:.15,yaw:-.25})
const options={head:100,eyes:100,center:42}

test('The neutral point changes only after a continuous open-eyed hold',()=>{
  const control=faceControl(faceFilter)
  assert.equal(control.update(face({left:eye(.8)}),0).pose,null)
  assert.equal(control.update(face(),20).pose.roll,0)
  control.configure(options,100)
  assert.equal(control.update(shifted,900).alignment.phase,'prepare')
  assert.equal(control.update(null,1000).alignment.phase,'search')
  assert.equal(control.update(face({right:eye(.6)}),1100).alignment.phase,'open')
  for(let t=1200;t<=1800;t+=100)assert.equal(control.update(shifted,t).alignment.phase,'hold')
  assert.equal(control.update(face(),1900).alignment.progress,0)
  assert.equal(control.update(shifted,2000).alignment.progress,0)
  assert.equal(control.update(shifted,2400).alignment.progress,0)
  for(let t=2500;t<=3100;t+=100){
    if(t===2700)control.configure({...options,head:120},t)
    const result=control.update(t===2800?{...shifted,yaw:-.21}:shifted,t)
    assert.equal(result.alignment.phase,'hold')
    assert.ok(result.pose.yaw<-5)
  }
  const result=control.update(shifted,3200)
  assert.deepEqual(result.alignment,{request:42,phase:'done',progress:100})
  for(const key of ['yaw','pitch','roll','x','y'])assert.equal(result.pose[key],0)
  assert.ok(control.update(face(),3300).pose.yaw>3)
  control.configure({...options,center:0},3400)
  assert.ok(control.update(face(),3500).pose.yaw>4)
})

test('Cancellation, missing face, timeout and a sparse camera preserve the old center',()=>{
  const control=faceControl(faceFilter)
  control.update(face(),0)
  control.configure(options,10)
  for(let t=1050;t<=8200;t+=450)assert.equal(control.update(shifted,t).alignment.progress,0)
  assert.equal(control.update(null,8510).alignment.phase,'timeout')
  assert.ok(control.update(shifted,8700).pose.yaw<-9)
  control.configure({...options,center:43},8800)
  control.update(shifted,9800)
  control.configure({...options,center:0},10300)
  for(let t=10300;t<11400;t+=100){
    const result=control.update(shifted,t)
    assert.equal(result.alignment.phase,'idle')
    assert.ok(result.pose.yaw<-9)
  }
  control.reset()
  assert.equal(control.update(shifted,11500).pose.yaw,0)
})

test('Head movement, gaze and independent eyelids respond live to separate gains',()=>{
  const control=faceControl(faceFilter)
  let time=0
  control.update(face(),time)
  function pose(head,eyes,left=0,right=0){
    control.configure({head,eyes,center:0},++time)
    let result
    for(let i=0;i<20;i++)result=control.update({...shifted,left:eye(left),right:{...eye(right),x:.1}},time+=50)
    return result.pose
  }
  const normal=pose(100,100),half=pose(50,100),high=pose(160,100)
  for(const k of ['roll','pitch','yaw']){
    assert.ok(Math.abs(half[k]-.5*normal[k])<.001)
    assert.ok(Math.abs(high[k]-1.6*normal[k])<.001)
  }
  const still=pose(0,150,.4)
  assert.deepEqual([still.roll,still.pitch,Math.abs(still.yaw),still.left,still.right],[0,0,0,1,0])
  assert.ok(still.x>.6)
  assert.ok(pose(0,60,.4).left<.1)
  const wink=pose(100,150,0,.4)
  assert.equal(wink.left,0)
  assert.equal(wink.right,1)
  assert.equal(pose(100,100,1,1).blink,1)
})

test('The dock rejects stale settings, ignores late frames and cancels only its own request',t=>{
  let now=0
  const sent=[]
  const bridge=devices(line=>sent.push(line),()=>{},()=>now)
  t.after(()=>bridge.close())
  const setup=(camRevision,videoState='ready',video=true)=>bridge.receive('!settings '+JSON.stringify({
    capture:true,video,videoState,camRevision,camera:'HD',head:115,eyes:80,mic:'USB',sensitivity:47
  }))
  const call=(url,expected=200)=>bridge.handle(url==='/meter'?'GET':'POST',url,(code,obj)=>{
    assert.equal(code,expected,url)
    return obj
  })
  setup(1)
  assert.deepEqual(bridge.snapshot().motion,{head:115,left:80,right:80})
  call('/input/motion/110/84/1',400)
  call('/input/motion/165/90/1',400)
  call('/input/motion/50/55/1',400)
  call('/input/motion/90/250/255/1',400)
  call('/input/motion/90/59/220/1',400)
  call('/input/motion/90/99/125/1',400)
  call('/input/motion/90/60/250/2',409)
  call('/input/motion/90/250/60/1',202)
  assert.equal(sent.pop(),'SET motion 90 250 60 1')
  call('/input/motion/0/150/1',202)
  const {id}=call('/input/center/1')
  assert.deepEqual(sent,['SET motion 0 150 150 1','WATCH 1','SET center '+id+' 1'])
  call('/input/center/1/cancel/'+(id+1))
  assert.equal(sent.length,3)
  call('/input/center/1/cancel/'+id)
  assert.equal(sent.at(-1),'SET center 0 1')
  bridge.receive('!level -33')
  const event='!face '+JSON.stringify({revision:1,status:'found',request:id,phase:'hold'})
  bridge.receive(event)
  assert.equal(call('/meter').face.request,id)
  assert.equal(call('/meter').db,-33)
  now=600
  assert.equal(call('/meter').face,null)
  setup(2,'nohands')
  bridge.receive(event)
  assert.equal(call('/meter').face,null)
  call('/input/center/1',409)
  call('/input/motion/70/75/1',409)
  assert.ok(call('/input/center/2').id)
  setup(2,'idle')
  call('/input/center/2',409)
  setup(3,'idle',false)
  call('/input/motion/70/75/3',409)
  assert.equal(bridge.snapshot().sensitivity,47)
})

test('Per-eye gains change only the desired lid and never bias the calibration signal',()=>{
  const c=faceControl(faceFilter)
  c.update(face(),0)
  let now=0
  function read(eyeLeft,eyeRight,l,r){
    c.configure({head:100,eyeLeft,eyeRight,center:0},now)
    let value
    for(let i=0;i<9;i++)value=c.update(face({left:eye(l),right:eye(r),yaw:.1}),now+=50)
    return value
  }
  const a=read(200,60,.3,.3)
  const b=read(60,200,.3,.3)
  assert.deepEqual(a.wink,{left:30,right:30})
  assert.deepEqual(a.wink,b.wink)
  assert.deepEqual([a.pose.left,a.pose.right,b.pose.left,b.pose.right],[1,0,0,1])
  assert.ok(Math.abs(a.pose.yaw-b.pose.yaw)<.03)
  assert.equal(read(250,60,1,1).pose.blink,1)
  assert.deepEqual(read(250,60,0,0).wink,{left:0,right:0})
  assert.equal(c.update(null,now+300).wink,null)
})

function session(side='left'){
  const {update,result}=winkTest(side,0)
  let frame=0,time=0
  function hold(count,rawLeft=0,rawRight=0,patch={}){
    for(let i=0;i<count;i++)update({status:'found',frame:++frame,rawLeft,rawRight,
      yaw:0,pitch:0,roll:0,...patch},time+=110)
    return result.phase
  }
  return {hold,result}
}
test('Guide requires an isolated steady wink and reopening before proposing either percentage',()=>{
  for(const [side,l,r,gain] of [['left',35,0,230],['right',0,90,90],['left',21,0,250],['right',0,100,80]]){
    const {hold,result}=session(side)
    assert.equal(hold(11,0,70),'open')
    assert.equal(hold(10),'close')
    assert.equal(hold(10,95,95),'close')
    assert.equal(hold(10,r,l),'close')
    assert.equal(hold(10,l,r,{roll:12}),'close')
    assert.equal(hold(3,l,r),'close')
    assert.equal(hold(4),'close')
    assert.equal(hold(10,l,r),'release')
    assert.equal(result.level,undefined)
    assert.equal(hold(6),'result')
    assert.equal(result.level,gain)
  }
})
test('Face loss, stale samples, tiny changes, blinks and insufficient separation are rejected',()=>{
  for(const [l,r,patch] of [[0,0,{status:'search'}],[17,0,{}],[79,80,{}],[70,0,{frame:15}],[99,-1,{}]]){
    const {hold,result}=session()
    assert.equal(hold(10),'close')
    assert.equal(hold(101,l,r,patch),'error')
    assert.equal(result.level,undefined)
  }
  const {hold,result}=session()
  assert.equal(hold(10,20,0),'close')
  assert.equal(hold(10,35,0),'error')
  assert.equal(result.level,undefined)
})
