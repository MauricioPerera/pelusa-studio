import {PARTS,SIDES,filesFor,clamp,validateAvatar} from './format.mjs'
import {drawBust} from './articulation.mjs'
import {drawArms} from './arms.mjs'
import {movement} from './movement.mjs'
import {accents,expressiveMouth} from './expressions.mjs'

async function load(src){
  const img=new Image()
  img.src=src
  await img.decode()
  return img
}
function surface(w,h){
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  return c
}
export function fromBytes(bytes){
  const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
  return load(url).finally(()=>URL.revokeObjectURL(url))
}
// Adapt the original photographic assets to the same coordinate system as imported rigs.
async function pelusa(){
  const [photo,blank,blink,a,e,i,o,u]=await Promise.all(
    ['puppet-closed','neutral','blink','a','e','i','o','u'].map(id=>load('/'+id+'.png')))
  const base=surface(1254,1254),ctx=base.getContext('2d')
  ctx.drawImage(photo,0,0)
  ctx.drawImage(blank,450,700)
  const repo=surface(280,150),rest=repo.getContext('2d')
  rest.drawImage(photo,485,721,280,150,0,0,280,150)
  rest.globalCompositeOperation='destination-in'
  rest.translate(140,75)
  rest.scale(1,.5)
  const edge=rest.createRadialGradient(0,0,116,0,0,140)
  edge.addColorStop(0,'white')
  edge.addColorStop(1,'transparent')
  rest.fillStyle=edge
  rest.fillRect(-140,-150,280,300)
  const assets={base,reposo:repo,a,e,i,o,u,manos:await yarn()}
  const layers={base:[0,0,1254,1254],reposo:[485,721,280,150],a:[450,700,345,225],
    e:[469.5,731,307,126],i:[460,747,326,94],o:[535,698,176,192],u:[556,738,134,112]}
  for(const [side,x,white,center,offset] of [['izq',571,405,522,0],['der',684,744,724,270]]){
    const patch=surface(126,126),g=patch.getContext('2d')
    g.translate(63,63);g.scale(-1,1)
    g.drawImage(photo,white,503,100,126,-63,-63,126,126)
    const shade=g.createLinearGradient(-63,0,63,0)
    shade.addColorStop(0,x<600?'#36180838':'#36180800')
    shade.addColorStop(1,x<600?'#36180800':'#36180838')
    g.fillStyle=shade;g.fillRect(-63,-63,126,126)
    const gradient=g.createRadialGradient(0,0,44,0,0,63)
    gradient.addColorStop(0,'white');gradient.addColorStop(1,'transparent')
    g.globalCompositeOperation='destination-in'
    g.fillStyle=gradient;g.fillRect(-63,-63,126,126)
    ctx.drawImage(patch,x-63,503)
    const pupil=surface(86,90),p=pupil.getContext('2d')
    p.beginPath();p.ellipse(43,45,42,44,0,0,2*Math.PI);p.clip()
    p.drawImage(photo,x-43,521,86,90,0,0,86,90)
    const lid=surface(270,300)
    lid.getContext('2d').drawImage(blink,offset,0,270,300,0,0,270,300)
    assets['pupila-'+side]=pupil
    assets['parpado-'+side]=lid
    layers['pupila-'+side]=[center-43,521,86,90]
    layers['parpado-'+side]=[350+offset,410,270,300]
  }
  for(const k of PARTS)layers[k]=layers[k].map(n=>n*1000/1254)
  const manifest=validateAvatar({name:'Pelusa',version:1,art:'pelusa',layers,pivot:[480,858],travel:[35,30]})
  return {manifest,assets}
}
let builtIn,sheet
const yarn=()=>sheet??=load('/studio/manos.png').catch(e=>{sheet=null;throw e})
export async function useArt(rig,art){
  if(!rig.manifest.extras?.includes('manos')){
    rig.assets.manos=art==='pelusa'?await yarn():null
  }
  rig.manifest.art=art
}
export async function loadRig(id){
  if(id==='pelusa')return builtIn??=pelusa().catch(err=>{builtIn=null;throw err})
  const dir='/characters/'+encodeURIComponent(id)+'/'
  const manifest=validateAvatar(await (await fetch(dir+'avatar.json')).json())
  const assets={}
  await Promise.all(filesFor(manifest).map(async k=>assets[k]=await load(dir+k+'.png')))
  if(manifest.art==='pelusa'&&!assets.manos)assets.manos=await yarn()
  return {manifest,assets}
}

export function render(canvas,rig,key='',face=null,blend=null,motion=1){
  if(!rig)return
  const ctx=canvas.getContext('2d')
  ctx.resetTransform()
  ctx.clearRect(0,0,canvas.width,canvas.height)
  if(canvas.dataset.live){
    // Overscan for ears, yarn, and fingertips. The bottom stays anchored.
    ctx.scale(canvas.width/1250,canvas.height/1250)
    ctx.translate(125,250)
  }else ctx.scale(canvas.width/1000,canvas.height/1000)
  drawArms(ctx,rig,face?.hands,true)
  drawBust(ctx,rig,face,motion,()=>features(ctx,rig,key,face,blend))
  drawArms(ctx,rig,face?.hands)
}
function features(ctx,rig,key,face,blend){
  const {manifest:{layers,travel},assets}=rig
  for(const side of SIDES){
    const value=side==='izq'?face?.left:face?.right
    const blink=clamp(Math.max(face?.blink||0,value||0),0,1)
    const pupil='pupila-'+side,lid='parpado-'+side
    const [x,y,w,h]=layers[pupil]
    const [l,t,lw,lh]=layers[lid]
    if(blink<1)ctx.drawImage(assets[pupil],x+travel[0]*(face?.x||0),y+travel[1]*(face?.y||0),w,h)
    if(blink>0){
      ctx.save()
      ctx.beginPath()
      if(blink>=.995)ctx.rect(l,t,lw,lh)
      else{
        ctx.rect(l,t,lw,lh*.56*blink)
        ctx.rect(l,t+lh*(1-.44*blink),lw,lh*.44*blink)
      }
      ctx.clip()
      ctx.drawImage(assets[lid],l,t,lw,lh)
      ctx.restore()
    }
  }
  accents(ctx,rig,face?.expressions)
  function mouth(v,alpha){
    if(face?.expressions)return expressiveMouth(ctx,rig,v,face.expressions,alpha)
    const layer=v||'reposo'
    ctx.save()
    ctx.globalAlpha=alpha
    ctx.drawImage(assets[layer],...layers[layer])
    ctx.restore()
  }
  if(blend)mouth(blend.prev,1-blend.mix)
  mouth(key,blend?.mix??1)
}

export function createActor(canvas){
  canvas.dataset.live='true'
  const tween=movement()
  let rig=null,id='',key='',prev='',changed=-1000,blinkStart=-1000,face=null,queued=false,version=0,motion=1
  function request(){
    if(!queued){queued=true;requestAnimationFrame(paint)}
  }
  function paint(now){
    queued=false
    if(!rig)return
    const t=now-blinkStart,mix=clamp((now-changed)/44,0,1)
    const blink=clamp(Math.min(t/62,(185-t)/92),0,1)
    const {pose,pending}=tween.sample(face,now)
    const current=blink?{...pose,blink:Math.max(blink,pose?.blink||0)}:pose
    render(canvas,rig,key,current,mix<1?{mix,prev}:null,motion)
    if(t<185||mix<1||pending)request()
  }
  function blink(){
    blinkStart=performance.now()
    request()
  }
  function schedule(){
    setTimeout(()=>{if(!face||face.visible===false)blink();schedule()},2450+Math.random()*3400)
  }
  schedule()
  return {
    async select(next){
      const token=++version
      if(id===next && rig)return rig
      const data=await loadRig(next)
      if(token!==version)return
      id=next;rig=data
      tween.reset()
      canvas.setAttribute('aria-label',rig.manifest.name)
      request()
      return rig
    },
    update(next,tracking,scale=1){
      if(key!==next){prev=key;key=next;changed=performance.now();request()}
      if(face!==tracking||scale!==motion)request()
      face=tracking
      motion=scale
    },
    blink,
    get rig(){return rig},
    get id(){return id}
  }
}
export function thumbnail(canvas,rig){
  render(canvas,rig)
}
