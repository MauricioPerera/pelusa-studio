// Same renderer and motion protocol as the public OBS page. Only local files
// can supply a new rig. The actor ID is opaque and never used as an arbitrary URL.
import * as engine from './web/engine.js'
import {loadActor} from './web/actors.js'
import {decodeFrame,eventName} from './web/frames.js'
import './expressions.js'

const canvas=document.querySelector('canvas')
const builtin=new Map(),custom=new Map()
const isUser=id=>typeof id==='string'&&/^user-[0-9a-f]{32}$/.test(id)
const built=id=>{
  if(!builtin.has(id))builtin.set(id,loadActor(canvas,id,engine).catch(e=>{builtin.delete(id);throw e}))
  return builtin.get(id)
}
async function readUser(id){
  if(!isUser(id))throw Error('ID incorrecto')
  const res=await fetch('./library/'+id+'.json')
  if(!res.ok)throw Error('Personaje no disponible')
  const {manifest,images}=await res.json()
  const assets={}
  const keys=['base','pupila-izq','pupila-der','parpado-izq','parpado-der','reposo','a','e','i','o','u']
  for(const k of ['cuerpo','manos'])if(manifest.extras?.includes(k))keys.push(k)
  await Promise.all(keys.map(async k=>{
    const img=new Image()
    img.src='data:image/png;base64,'+images[k]
    await img.decode()
    assets[k]=img
  }))
  if(manifest.art==='pelusa'&&!assets.manos)assets.manos=(await built('pelusa')).rig.assets.manos
  return {id,rig:{manifest,assets}}
}
async function actor(id){
  if(!isUser(id))return built(id)
  if(!custom.has(id)){
    const entry=readUser(id).catch(e=>{custom.delete(id);throw e})
    custom.set(id,entry)
    if(custom.size>2)custom.delete(custom.keys().next().value)
  }
  return custom.get(id)
}
let wanted='',current,latest,at=-Infinity,queued=false,retry=0
function idle(t){
  return {mouth:'',scale:1,face:{blink:Math.max(0,1-Math.abs(t%4.3-3)*11),
    roll:2*Math.sin(t*.8),pitch:1.2*Math.sin(t*1.4),x:.17*Math.sin(t),y:.07*Math.cos(t),hands:[]}}
}
function paint(){
  queued=false
  if(!current)return
  const now=performance.now()
  const pose=latest&&now-at<1600?latest[current.id==='miso'?'miso':'pelusa']:idle(now/1000)
  engine.render(canvas,current.rig,pose.mouth,pose.face,null,pose.scale)
}
function schedule(){
  if(!queued){queued=true;requestAnimationFrame(paint)}
}
async function choose(id){
  if(wanted===id)return
  wanted=id
  clearTimeout(retry)
  try{
    const next=await actor(id)
    if(wanted!==id)return
    // Do not clear the previous character while loading its replacement.
    current=next
    schedule()
  }catch{
    if(wanted!==id)return
    if(!current&&id!=='pelusa'){
      try{
        const fallback=await built('pelusa')
        if(wanted===id&&!current){current=fallback;schedule()}
      }catch{}
    }
    retry=setTimeout(()=>{if(wanted===id){wanted='';choose(id)}},5000)
  }
}
window.addEventListener(eventName,event=>{
  const message=event.detail
  if(message?.frame==='idle'){latest=null;at=-Infinity;schedule();return}
  const frame=decodeFrame(message?.frame)
  if(!frame)return
  const levels=message.expressions,{names}=globalThis.PelusaExpressions
  if(Array.isArray(levels)&&levels.length===names.length&&levels.every(n=>Number.isInteger(n)&&n>=0&&n<=100)){
    const values=Object.fromEntries(names.map((key,i)=>[key,levels[i]/100]))
    frame.pelusa.face.expressions=frame.miso.face.expressions=values
  }
  latest=frame
  at=performance.now()
  choose(isUser(message.avatar)?message.avatar:frame.mode==='miso'?'miso':'pelusa')
  schedule()
})
Promise.allSettled([built('pelusa'),built('miso')])
setTimeout(()=>{if(!wanted)choose('pelusa')},600)
setInterval(()=>{if(queued||performance.now()-at>=1600)paint()},65)
