import {clamp} from './format.mjs'

// All coordinates are in the editor's 1000-unit square. The two included
// busts have their own jaw lines. Imported one-piece bases use a shallow arc.
export function jaw(manifest){
  const {art,pivot:[x,y]}=manifest
  const p=new Path2D()
  if(art==='miso'){
    const line=[[0,928],[225,923],[250,934],[291,948],[332,959],[370,967],[430,977],
      [480,982],[555,984],[630,983],[704,983],[769,980],[829,973],[879,965],
      [928,955],[965,945],[1008,929],[1035,919],[1254,925]]
    for(const [i,[u,v]] of line.entries()){
      const px=u*1000/1254,py=y+(v-983)*1000/1254
      if(i)p.lineTo(px,py)
      else p.moveTo(px,py)
    }
  }else if(art==='pelusa'){
    p.moveTo(0,y-10)
    p.lineTo(275,y-10)
    p.bezierCurveTo(318,y-22,323,y-23,348,y-19)
    p.bezierCurveTo(370,y-10,375,y-23,396,y-9)
    p.bezierCurveTo(412,y+1,434,y-21,448,y-4)
    p.bezierCurveTo(470,y+7,489,y-14,501,y+1)
    p.bezierCurveTo(520,y+9,528,y-1,555,y-10)
    p.bezierCurveTo(591,y-16,602,y-18,637,y-26)
    p.lineTo(700,y-11)
    p.lineTo(1000,y-11)
  }else{
    p.moveTo(0,y-38)
    p.bezierCurveTo(x*.49,y-38,x*.57,y,x,y)
    p.bezierCurveTo(x+(1000-x)*.43,y,x+(1000-x)*.51,y-38,1000,y-38)
  }
  return p
}
function plane(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1254
  const ctx=canvas.getContext('2d')
  ctx.scale(1.254,1.254)
  return ctx
}
const plates=new WeakMap()
function prepare(rig){
  const {manifest:m,assets:a}=rig
  const cache=plates.get(rig)
  const key=[m.art,...m.pivot,...m.layers.base].join()
  if(cache&&cache.key===key&&cache.base===a.base&&cache.body===a.cuerpo)return cache
  const head=plane(),body=plane()
  if(a.cuerpo){
    head.drawImage(a.base,...m.layers.base)
    body.drawImage(a.cuerpo,0,0,1000,1000)
  }else{
    const top=jaw(m),bottom=new Path2D(top)
    top.lineTo(1000,0);top.lineTo(0,0);top.closePath()
    bottom.lineTo(1000,1000);bottom.lineTo(0,1000);bottom.closePath()
    head.save()
    head.clip(top)
    head.drawImage(a.base,...m.layers.base)
    head.restore()
    // Extend only the material below the jaw behind the head. Turning or
    // lifting it must never reveal a second chin, a pupil, or a transparent gap.
    const [x,y]=m.pivot
    if(m.art==='miso'){
      body.lineWidth=11
      body.strokeStyle='#4e1a0c'
      body.beginPath()
      body.ellipse(500,y-31,303,78,0,0,2*Math.PI)
      const c=body.createLinearGradient(195,0,805,0)
      c.addColorStop(0,'#eee0d6');c.addColorStop(.064,'#fff0e1')
      c.addColorStop(.065,'#206963');c.addColorStop(.5,'#398e88')
      c.addColorStop(.935,'#206963');c.addColorStop(.936,'#fff0e1');c.addColorStop(1,'#eee0d6')
      body.fillStyle=c;body.fill();body.stroke()
    }else if(m.art==='pelusa'){
      // One continuous neck. Start below the last hanging wool strands
      // and extend the top of the knitting upwards under the moving chin.
      const seam=1140*1000/1254
      body.save()
      body.beginPath()
      body.roundRect(327,753,308,seam-735,[112,112,0,0])
      body.clip()
      body.drawImage(a.base,0,1077,1254,63,0,753,1000,seam-753)
      body.globalCompositeOperation='source-atop'
      const shade=body.createLinearGradient(0,765,0,seam)
      shade.addColorStop(0,'#00172195');shade.addColorStop(1,'#00172100')
      body.fillStyle=shade;body.fillRect(325,751,315,170)
      body.restore()
      body.drawImage(a.base,0,1140,1254,114,0,seam,1000,1000-seam)
    }else{
      // Mirror a small band of the neck upwards, around the attachment point.
      body.save()
      body.beginPath()
      body.ellipse(x,y-15,135,72,0,0,Math.PI*2)
      body.clip()
      body.translate(0,y*2+1);body.scale(1,-1)
      body.drawImage(a.base,...m.layers.base)
      body.restore()
    }
    if(m.art!=='pelusa'){
      body.save()
      body.clip(bottom)
      if(m.art==='miso'){
        // Exclude the two thin ends of the cheek outline from the collar.
        body.beginPath()
        body.moveTo(0,799);body.lineTo(182,789);body.lineTo(182,762)
        body.lineTo(201,749);body.lineTo(241,763);body.lineTo(500,788)
        body.lineTo(756,765);body.lineTo(798,749);body.lineTo(813,763)
        body.lineTo(813,790);body.lineTo(1000,797);body.lineTo(1000,1000);body.lineTo(0,1000)
        body.closePath();body.clip()
      }
      body.drawImage(a.base,...m.layers.base)
      body.restore()
    }
  }
  const data={key,base:a.base,body:a.cuerpo,skull:head.canvas,torso:body.canvas}
  plates.set(rig,data)
  return data
}
function coverPaw(ctx,right){
  ctx.save()
  if(right){ctx.translate(1000,0);ctx.scale(-1,1)}
  ctx.moveTo(-20,805)
  ctx.bezierCurveTo(140,805,151,802,222,782)
  ctx.bezierCurveTo(277,799,323,864,337,913)
  ctx.lineTo(334,1010)
  ctx.lineTo(-20,1010);ctx.closePath()
  ctx.restore()
}
export function drawBust(ctx,rig,face,motion,drawFeatures){
  const hands=face?.hands||[]
  const roll=(face?.roll||0)*Math.PI/180
  const yaw=(face?.yaw||0)*Math.PI/180,pitch=(face?.pitch||0)*Math.PI/180
  const {art,pivot:[x,y]}=rig.manifest
  const suit=art==='miso'
  const [left,right]=hands
  const still=!roll&&!pitch&&!yaw&&motion===1&&!left&&!right
  if(still&&!ctx.canvas.dataset.live&&!rig.assets.cuerpo){
    ctx.drawImage(rig.assets.base,...rig.manifest.layers.base)
    drawFeatures()
    return
  }
  const {skull,torso}=prepare(rig)
  if(suit&&(left||right)){
    // Continue the pressure suit behind each raised sleeve.
    ctx.save()
    ctx.fillStyle='#ffefde'
    ctx.strokeStyle='#501d0b'
    ctx.lineWidth=10
    ctx.beginPath()
    ctx.moveTo(319,820)
    ctx.bezierCurveTo(264,842,230,930,278,966)
    ctx.bezierCurveTo(322,1001,678,1001,722,966)
    ctx.bezierCurveTo(770,930,736,842,681,820)
    ctx.closePath()
    ctx.fill();ctx.stroke();ctx.restore()
  }
  ctx.save()
  if(suit&&(left||right)){
    ctx.beginPath()
    ctx.rect(-50,-50,1100,1100)
    if(left)coverPaw(ctx,false)
    if(right)coverPaw(ctx,true)
    ctx.clip('evenodd')
  }
  ctx.drawImage(torso,0,0,1000,1000)
  ctx.restore()
  // Orthographic projection of a head pivoting at the top of a fixed neck.
  // Only this plane breathes with the voice. Arms are in stage space.
  const hinge=y-(suit?88:34)
  const ax=Math.sin(yaw),ay=Math.sin(pitch),lift=ay*(suit?51:67)
  ctx.save()
  ctx.translate(x+ax*(suit?63:76),hinge+lift)
  ctx.rotate(roll*(suit?.78:.86))
  ctx.transform(Math.cos(.82*yaw),0,ax*ay,Math.cos(.8*pitch)*clamp(motion,1,1.045),0,0)
  ctx.translate(-x,-hinge)
  ctx.drawImage(skull,0,0,1000,1000)
  drawFeatures()
  ctx.restore()
}
