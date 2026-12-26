import test from 'node:test'
import assert from 'node:assert/strict'
import {faceFilter,measureFace,handFilter,measureHands} from '../studio/tracking.mjs'
import {encodePose,decodePose,isPose,validateAvatar,filesFor,EXPRESSION_KEYS} from '../studio/format.mjs'
import {createMixer} from '../studio/mixer.mjs'
import {movement} from '../studio/movement.mjs'
import {readFileSync} from 'node:fs'
import {names} from '../docs/web/expression-core.js'
import dock from '../obs/expressions.js'

test('Conserva las nueve expresiones con audio independiente y valida el rango de cada gesto',()=>{
  assert.deepEqual(EXPRESSION_KEYS,names)
  assert.deepEqual(EXPRESSION_KEYS,dock.names)
  const expressions=Object.fromEntries(names.map((name,i)=>[name,(i+1)/10]))
  const data=encodePose('',1,{expressions,left:.4,right:0})
  assert.equal(data.length,33)
  assert(isPose(data))
  const m=createMixer()
  m.receive({id:'a'.repeat(36),data,audio:false},0)
  m.receive({id:'b'.repeat(36),data:encodePose('o',1.02,null),audio:true},20)
  const [key,face,scale]=decodePose(m.view(30).state)
  assert.equal(key,'o')
  assert.equal(scale,1.02)
  assert.deepEqual(face.expressions,expressions)
  assert.equal(face.left,.4)
  assert(isPose(data.slice(0,24)))
  assert.equal(decodePose(data.slice(0,24))[1].expressions,undefined)
  for(const value of [undefined,null,'90',-1,100.5,101,Infinity]){
    const other=[...data]
    other[24]=value
    assert.equal(isPose(other),false)
    assert.deepEqual(decodePose(other),['',null,1])
  }
  assert(!isPose(data.slice(0,32)))
})

function landmarks(left=0,right=0){
  const p=Array.from({length:478},()=>({x:.5,y:.5}))
  for(const [a,b,u,l,i,x,score] of [[362,263,386,374,473,.65,left],[33,133,159,145,468,.35,right]]){
    p[a].x=x-.065;p[b].x=x+.065;p[i].x=p[u].x=p[l].x=x
    p[u].y-=.017*(1-score);p[l].y+=.017*(1-score)
  }
  return {
    faceLandmarks:[p],
    facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}],
    faceBlendshapes:[{categories:[{categoryName:'eyeBlinkLeft',score:left},{categoryName:'eyeBlinkRight',score:right}]}]
  }
}
const pose=(left,right)=>measureFace(landmarks(left,right),1)
const hand=(x,gesture=0,identity=null)=>({x,y:.49,angle:21,scale:1,gesture,identity})

test('Requiere dos ojos abiertos para centrar y distingue cada guiño del parpadeo',()=>{
  const f=faceFilter()
  assert.equal(f.update(pose(.97,0)),null)
  assert.equal(f.update(pose(0,.97)),null)
  assert.equal(f.update(pose(0,0)).blink,0)
  for(const [l,r] of [[1,0],[0,1],[1,1],[0,0]]){
    for(let n=0;n<3;n++)f.update(pose(l,r))
    const data=f.update(pose(l,r))
    assert.deepEqual([data.left,data.right,data.blink],[l,r,Math.min(l,r)])
  }
  f.reset()
  f.update(pose(0,0))
  assert.equal(f.update(pose(1,0),{mirror:false}).right,1)
  assert.equal(measureFace({},1.33),null)
})
test('Usa la pupila abierta al guiñar y separa la sensibilidad del giro',()=>{
  const f=faceFilter()
  f.update(pose(0,0))
  const data=pose(1,0)
  data.left.x=-.9;data.right.x=.1;data.roll=.3
  const actual=f.update(data)
  assert.ok(actual.x>0&&actual.roll>0)
  const fixed=f.update(data,{head:0})
  assert.equal(fixed.roll,0)
  assert.equal(fixed.left,1)
  f.lost()
  assert.ok(f.update(pose(.36,0),{eyes:1.5}).left>.8)
  f.lost()
  assert.ok(f.update(pose(.36,0),{eyes:.6}).left<.2)
})
test('Mantiene el lado al invertir el orden, filtra gestos breves y caduca por mano',()=>{
  const f=handFilter()
  const left=hand(.17,0,0),right=hand(.84,2,1)
  let slots=f.update([right,left],10)
  assert.deepEqual(slots.map(h=>h.gesture),[0,2])
  slots=f.update([hand(.2,1,0),right],80)
  assert.equal(slots[0].gesture,0)
  slots=f.update([right,hand(.3,1,0)],155)
  assert.equal(slots[0].gesture,1)
  assert.ok(slots[0].x>.17&&slots[0].x<.3)
  assert.ok(f.update([right],299)[0])
  assert.equal(f.read(379)[0],null)
  assert.equal(f.read(379)[1].gesture,2)
  assert.deepEqual(f.read(560),[null,null])
  assert.deepEqual(measureHands({landmarks:[[{x:.5,y:NaN}]]},1),[])
})
test('Conserva los valores de guiño y manos en OBS aunque la voz venga de otra ventana',()=>{
  const m=createMixer()
  const first=encodePose('',1,{x:.1,y:-.8,roll:6,pitch:-1,yaw:-.4,left:1,right:0,hands:[hand(.25,1),hand(.7,4)]})
  assert.ok(isPose(first))
  assert.ok(JSON.stringify(first).length<400)
  m.receive({id:'0'.repeat(36),data:first,audio:false},1)
  m.receive({id:'1'.repeat(36),data:encodePose('i',1.01,null),audio:true},20)
  const [key,face,scale]=decodePose(m.view(40).state)
  assert.equal(key,'i')
  assert.equal(scale,1.01)
  assert.equal(face.left,1)
  assert.equal(face.right,0)
  assert.equal(face.hands[0].gesture,1)
  assert.equal(face.hands[1].gesture,4)
  assert.deepEqual(decodePose([1,1,1,0,0,.9,4,5,6])[1].hands,[null,null])
  assert.equal(decodePose([1,1,1,0,0,.9,4,5,6])[1].right,.9)
  for(const [i,v] of [[1,12],[9,2],[10,-1],[11,.4],[12,2],[13,1.2],[14,-1],[15,90],[16,-1],[17,5],[18,2],[23,1.2]]){
    const bad=first.slice();bad[i]=v
    assert.equal(isPose(bad),false)
  }
  assert.equal(isPose(first.slice(0,22)),false)
  assert.equal(m.view(3000).state,null)
})
test('Entrada y salida gradual de brazos, sin demorar ojos ni dejar poses bloqueadas',()=>{
  const tween=movement()
  tween.sample(null,0)
  const target={left:1,hands:[hand(.1),null]}
  const {pose:p,pending}=tween.sample(target,30)
  assert.ok(pending&&p.hands[0].lift>0&&p.hands[0].lift<1)
  assert.equal(p.left,1)
  for(let t=40;t<=180;t+=20)tween.sample(target,t)
  assert.equal(tween.sample(target,200).pose.hands[0].lift,1)
  assert.ok(tween.sample(null,240).pending)
  tween.sample(null,300)
  assert.equal(tween.sample(null,380).pose,null)
})
test('Manifiestos previos, capas opcionales y validación de nombres',()=>{
  const m=JSON.parse(readFileSync('characters/miso/avatar.json'))
  delete m.art;m.pivot=[500,975]
  assert.ok(validateAvatar(m).pivot[1]<900)
  assert.equal(filesFor(validateAvatar(m)).length,11)
  m.extras=['cuerpo','manos']
  assert.equal(filesFor(validateAvatar(m)).length,13)
  for(const extras of [['manos','manos'],['../base'],['otra'],'manos'])assert.throws(()=>validateAvatar({...m,extras}))
})
