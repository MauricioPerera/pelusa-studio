import {clamp} from './format.mjs'

const rad=Math.PI/180
function target(hand,i,suit){
  const sign=i?1:-1
  const t=hand.lift??1
  const angle=(hand.angle*.78*t+sign*(1-t)*30)*rad
  const size=hand.scale*(suit?1.04:1)
  const edge=Math.max(54,(137+67*Math.abs(Math.sin(angle)))*size-114)
  const x=(1-t)*(500+sign*281)+t*clamp(500+850*(hand.x-.5)+101*sign,i?305:edge,i?1000-edge:695)
  const y=(1-t)*(suit?970:1110)+t*clamp(195+hand.y*740,210,918)
  const radius=56*size
  // Rotate round the palm, and join the wrist to the forearm even in a wave.
  return {x,y,angle,size,wx:x-radius*Math.sin(angle),wy:y+radius*Math.cos(angle)}
}
function link(ctx,img,x0,y0,x1,y1,thickness){
  const dx=x1-x0,dy=y1-y0
  const length=Math.hypot(dx,dy)
  if(length<3)return
  ctx.save()
  ctx.translate(x0,y0)
  ctx.rotate(Math.atan2(-dx,dy))
  // The isolated yarn cylinder is the last cell of the 3 by 2 sheet.
  const w=thickness*512/152,h=(length+thickness*.85)*512/438
  ctx.drawImage(img,img.width*2/3,img.height/2,img.width/3,img.height/2,-w/2,-(h-length)*.5,w,h)
  ctx.restore()
}
function woolArm(ctx,img,i,pose,gesture,anchor,behind){
  const {x,y,wx,wy,size,angle}=pose
  const sign=i?1:-1
  const shoulder=anchor+sign*97
  const elbowX=clamp(.31*shoulder+.69*wx+sign*(83+(900-wy)*.16),-24,1024)
  const elbowY=clamp(967-(920-wy)*.16,790,945)
  const width=91*size
  if(behind)return link(ctx,img,shoulder,876,elbowX,elbowY,width)
  link(ctx,img,elbowX,elbowY,wx,wy,width*.97)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(-sign*size,size)
  const w=img.width/3,h=img.height/2
  const sx=(gesture%3)*w,sy=Math.floor(gesture/3)*h
  ctx.drawImage(img,sx,sy,w,h,-150,-187,300,300)
  ctx.restore()
}
function stroke(ctx,color,w){
  ctx.lineWidth=w
  ctx.strokeStyle=color
  ctx.stroke()
}
function gradient(ctx,x0,y0,x1,y1,...colors){
  const ramp=ctx.createLinearGradient(x0,y0,x1,y1)
  colors.forEach((color,i)=>ramp.addColorStop(i/(colors.length-1),color))
  return ramp
}
function paint(ctx,fill,line,width=8){
  ctx.fillStyle=fill;ctx.fill()
  if(line)stroke(ctx,line,width)
}
function oval(ctx,x,y,rx,ry,angle,fill,line,width){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,2*Math.PI)
  paint(ctx,fill,line,width)
}
function round(ctx,x,y,w,h,r,fill,line,width){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r)
  paint(ctx,fill,line,width)
}
function paw(ctx,shape,suit,line){
  const fur=gradient(ctx,-55,-90,48,72,...(suit?['#ffbb64','#ff9f49','#de702a']:['#fff','#f5f1ff','#c4b9ed']))
  const toe=suit?'#ffad55':'#fdfbff'
  const inner=suit?'#f98266':'#d9caf7'
  const seam=suit?'#a7461c':'#8172a7'
  const beans=shape===0||shape===2||shape===4
  const fingers=shape===0?[0,1,2]:shape===2?[0,1]:shape===4?[1]:[]
  // The three fingers and thumb are individual round silhouettes. Extend
  // only the fingers involved in the detected sign.
  for(const k of fingers){
    ctx.save()
    const spread=shape===2?[-.32,.32,0]:[-.24,0,.24]
    ctx.translate(shape===2?(k?25:-25):(k-1)*50,-30)
    ctx.rotate(spread[k])
    const h=shape===0?(k===1?75:60):124
    round(ctx,-27,-h,54,h+50,27,toe,line,9)
    if(suit)oval(ctx,0,23-h,15,18,0,inner)
    ctx.restore()
  }
  if(shape===3){
    const thumb=new Path2D('M 5 -19 C 46 -41 11 -124 49 -125 C 91 -126 88 -43 83 9 Q 78 60 39 63 Z')
    ctx.fillStyle=fur;ctx.fill(thumb)
    ctx.lineWidth=9;ctx.strokeStyle=line;ctx.stroke(thumb)
  }else if(shape===0){
    oval(ctx,72,-2,28,45,.65,fur,line,9)
    if(suit)oval(ctx,80,-13,13,16,.65,inner)
  }
  ctx.beginPath()
  ctx.moveTo(-79,-12)
  ctx.bezierCurveTo(-83,-50,-43,-60,-5,-57)
  ctx.bezierCurveTo(54,-57,77,-41,77,4)
  ctx.bezierCurveTo(77,51,54,72,1,73)
  ctx.bezierCurveTo(-56,75,-79,45,-79,-12)
  paint(ctx,fur,line,9)
  if(beans){
    // Blend the base of each raised digit into the palm.
    for(const k of fingers)oval(ctx,shape===2?(k?25:-25):(k-1)*48,k===1?-49:-38,22,24,0,toe)
    if(suit&&shape===0){
      const pad=new Path2D('M -46 13 C -42 2 -30 1 -20 -14 Q 0 -37 20 -13 C 28 -1 44 1 46 16 C 49 42 20 35 3 34 C -12 33 -38 47 -46 26 Z')
      ctx.fillStyle=inner;ctx.fill(pad)
    }
    if(shape!==0){
      oval(ctx,49,-16,27,40,-.11,fur,line,7)
      oval(ctx,18,5,46,23,-.27,fur,line,7)
    }
  }else if(shape===3){
    for(let j=0;j<3;j++)round(ctx,-84,-53+j*36,96-j*5,41,22,fur,line,7)
  }else{
    for(let j=0;j<3;j++)oval(ctx,-49+46*j,-24,26,37,.02,fur,line,7)
    oval(ctx,33,4,49,25,-.25,fur,line,7)
  }
  if(!suit&&shape===0){
    ctx.beginPath();ctx.moveTo(-26,-14);ctx.quadraticCurveTo(6,-9,19,25)
    stroke(ctx,seam,5)
  }
}
function drawnArm(ctx,pose,i,shape,suit,anchor){
  const {wx,wy,x,y,size,angle}=pose
  const sign=i?1:-1,line=suit?'#491906':'#352856'
  const sx=suit?(i?735:265):anchor+sign*117
  const sy=suit?866:921
  const ex=clamp(wx*.62+sx*.38+sign*63,0,1000)
  const ey=clamp(960-(912-wy)*.26,774,930)
  const thickness=suit?131:112
  ctx.save()
  ctx.lineCap='round'
  ctx.lineJoin='round'
  const sleeve=gradient(ctx,ex-sign*70,0,ex+sign*66,0,...(suit?
    ['#fff0df','#fff7ec','#ffecdc','#e4c1ad']:['#8365bc','#c6acff','#aa8bef','#755aac']))
  ctx.beginPath()
  ctx.moveTo(sx,sy)
  ctx.bezierCurveTo(sx+sign*52,sy+18,ex-sign*28,ey+13,ex,ey)
  ctx.bezierCurveTo(ex+sign*30,ey-36,wx-Math.sin(angle)*56,wy+Math.cos(angle)*56,wx,wy)
  stroke(ctx,line,thickness+17)
  stroke(ctx,sleeve,thickness)
  if(suit){
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(sx-sign*35,sy+40)
    ctx.quadraticCurveTo(sx+sign*2,sy-44,sx+sign*68,sy-34)
    stroke(ctx,'#865d48',4)
    ctx.restore()
    ctx.save()
    ctx.translate(sx+sign*10,sy-34);ctx.rotate(sign*.38)
    round(ctx,-29,-13,58,27,7,'#4fb6ad',line,5)
    ctx.restore()
  }
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(-sign*size,size)
  const cuff=gradient(ctx,-70,0,70,0,...(suit?['#187975','#70d4cc','#37a098']:['#6146a5','#aa97fc','#624598']))
  round(ctx,-77,47,154,43,18,cuff,line,9)
  paw(ctx,shape,suit,line)
  ctx.restore()
}
export function drawArms(ctx,rig,hands,behind=false){
  if(!hands||behind&&!rig.assets.manos)return
  const {art,pivot}=rig.manifest
  const sheet=rig.assets.manos
  for(const [i,hand] of hands.entries()){
    if(!hand)continue
    const pose=target(hand,i,art==='miso')
    ctx.save()
    ctx.globalAlpha=clamp((hand.lift??1)*2.8,0,1)
    if(sheet)woolArm(ctx,sheet,i,pose,hand.gesture,pivot[0],behind)
    else drawnArm(ctx,pose,i,hand.gesture,art==='miso',pivot[0])
    ctx.restore()
  }
}
