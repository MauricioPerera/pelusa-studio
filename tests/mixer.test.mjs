import test from 'node:test'
import assert from 'node:assert/strict'
import {createMixer} from '../studio/mixer.mjs'
const id='11111111-1111-1111-1111-111111111111'
const face=[0,1,1,.2,.1,0,0,6,0]
const voice=[3,1.01,0,0,0,0,0,0,0]
test('Mezcla la cámara anterior y el micrófono nuevo sin perder vocales',()=>{
 const m=createMixer()
 m.receive(face,0)
 m.receive({id,data:voice,audio:true},10)
 m.receive([2,1.02,...face.slice(2)],20)
 assert.deepEqual(m.view(25).state,[3,1.01,...face.slice(2)])
 m.receive({id,data:[0,1,0,0,0,0,0,0,0],audio:true},30)
 assert.deepEqual(m.view(40).state,face)
 assert.equal(m.view(1900).state,null)
})
test('No deja la boca abierta al apagar, rechaza paquetes inválidos',()=>{
 const m=createMixer()
 m.receive({id,data:voice,audio:true},0)
 m.receive({id,data:voice,audio:false},20)
 assert.equal(m.view(21).state,null)
 assert.throws(()=>m.receive({id,data:[10,...voice.slice(1)],audio:true},0))
})
