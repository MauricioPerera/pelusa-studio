import {clamp} from './format.mjs'

const unit=n=>clamp(n,0,1)
const mix=(a,b,t)=>a+(b-a)*t
const signed=(n,m=1)=>clamp(n,-m,m)
const deg=180/Math.PI

// On a mirrored preview our left eye is on the viewer's left. Drop the
// closed eye from gaze estimation instead of following its displaced iris.
export function measureFace(result,aspect){
  const p=result.faceLandmarks?.[0]
  const m=result.facialTransformationMatrixes?.[0]?.data
  if(!p || !m || p.length<478)return null
  const scores=Object.fromEntries((result.faceBlendshapes?.[0]?.categories||[]).map(c=>[c.categoryName,c.score]))
  function eye(a,b,upper,lower,i,score){
    const dx=(p[b].x-p[a].x)*aspect,dy=p[b].y-p[a].y
    const width2=Math.max(1e-6,dx*dx+dy*dy)
    const x=(p[i].x-(p[a].x+p[b].x)/2)*aspect
    const y=p[i].y-(p[a].y+p[b].y)/2
    const vertical=p[i].y-(p[upper].y+p[lower].y)/2
    const horizontal=(p[i].x-(p[upper].x+p[lower].x)/2)*aspect
    const gap=Math.abs((p[lower].y-p[upper].y)*dx-(p[lower].x-p[upper].x)*aspect*dy)/width2
    return {x:-(x*dx+y*dy)/width2,y:(vertical*dx-horizontal*dy)/width2,gap,score:score||0}
  }
  return {
    left:eye(362,263,386,374,473,scores.eyeBlinkLeft),
    right:eye(33,133,159,145,468,scores.eyeBlinkRight),
    roll:Math.atan2(m[1],m[0]),yaw:-Math.atan2(m[8],m[10]),
    pitch:Math.atan2(-m[9],m[10]),cx:p[168].x,cy:p[168].y
  }
}
function lidSignal(eye,ref){
  const score=unit((eye.score-ref.score)/Math.max(.45,1-ref.score))
  const closed=unit(1-eye.gap/Math.max(.04,ref.gap))
  // Blending the landmark ratio with the classifier reduces spurious winks
  // while looking down. The guide measures this before gain and smoothing.
  return .64*score+.36*closed
}
function lid(signal,sensitivity){
  const progress=unit((signal*sensitivity-.17)/.39)
  return progress*progress*(3-2*progress)
}
export function faceFilter(){
  let base,last
  return {
    reset(){base=last=null},
    lost(){last=null},
    update(f,{head=1,eyes=1,eyeLeft=eyes,eyeRight=eyes,mirror=true,onEyes}={}){
      if(!base){
        if(Math.max(f.left.score,f.right.score)>.45||Math.min(f.left.gap,f.right.gap)<.065)return null
        base=f
      }
      const rawLeft=lidSignal(f.left,base.left),rawRight=lidSignal(f.right,base.right)
      onEyes?.(rawLeft,rawRight)
      const left=lid(rawLeft,eyeLeft),right=lid(rawRight,eyeRight)
      const l=(1-left)**2,r=(1-right)**2
      function gaze(axis,factor){
        if(l+r<.12)return last?.[axis]??0
        const delta=l*(f.left[axis]-base.left[axis])+r*(f.right[axis]-base.right[axis])
        const dir=axis==='x'&&!mirror?-1:1
        return signed(delta*factor*dir/(l+r))
      }
      const sign=mirror?1:-1
      const roll=f.roll-base.roll
      const next={
        roll:signed((Math.atan2(Math.sin(roll),Math.cos(roll))*38-(f.cx-base.cx)*32)*head*sign,13),
        yaw:signed((f.yaw-base.yaw)*44*head*sign,24),
        pitch:signed(((f.pitch-base.pitch)*42+(f.cy-base.cy)*44)*head,18),
        x:gaze('x',6.8),y:gaze('y',10),
        left:mirror?left:right,right:mirror?right:left
      }
      if(last)for(const key of Object.keys(next)){
        const eyelid=key==='left'||key==='right'
        if(!head&&['roll','pitch','yaw'].includes(key))continue
        const v=mix(last[key],next[key],eyelid?.86:.46)
        next[key]=eyelid?(v<.055?0:v>.84?1:v):v
      }
      next.blink=Math.min(next.left,next.right)
      last=next
      return next
    }
  }
}

const length=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0))
// Classify from joint geometry in 3D, independent of frame resolution and
// camera mirror. The atlas order is shared with GESTURES in format.mjs.
export function gesture(points){
  const d=(a,b)=>length(points[a],points[b])
  const fingers=[5,9,13,17].map(i=>{
    const span=d(i,i+1)+d(i+1,i+2)+d(i+2,i+3)
    return d(i,i+3)>.82*span&&d(0,i+3)>d(0,i+1)*1.08
  })
  const [index,middle,ring,pinky]=fingers
  if(index&&middle&&!ring&&!pinky)return 2
  if(index&&!middle&&!ring&&!pinky)return 4
  if(fingers.filter(Boolean).length>=2)return 0
  const thumb=d(4,17)>d(0,9)*.94&&d(4,9)>d(3,9)*1.03&&d(4,0)>d(3,0)*1.03
  return thumb?3:1
}
export function measureHands(result,aspect,mirror=true){
  const out=[]
  for(const [i,p] of (result.landmarks||[]).slice(0,2).entries()){
    if(p?.length!==21||p.some(q=>!Number.isFinite(q.x)||!Number.isFinite(q.y)))continue
    const world=result.worldLandmarks?.[i]
    const metric=world?.length===21?world:p.map(a=>({x:a.x*aspect,y:a.y,z:(a.z||0)*aspect}))
    const shape=gesture(metric)
    const center=axis=>.4*p[0][axis]+.15*(p[5][axis]+p[9][axis]+p[13][axis]+p[17][axis])
    const dir=mirror?-1:1
    const dx=(p[9].x-p[0].x)*aspect,dy=p[0].y-p[9].y
    const width=Math.hypot((p[5].x-p[17].x)*aspect,p[5].y-p[17].y)
    if(width<.015&&Math.hypot(dx,dy)<.035)continue
    const label=result.handedness?.[i]?.[0]||result.handednesses?.[i]?.[0]
    const hand=label?.categoryName
    const identity=label?.score>.75?(hand==='Left'?0:hand==='Right'?1:null):null
    // A thumbs-up graphic is already side-on. Follow its thumb, not the wrist.
    const from=shape===3?2:0,to=shape===3?4:9
    const angle=Math.atan2((p[to].x-p[from].x)*aspect*dir,p[from].y-p[to].y)*deg
    out.push({
      x:unit(mirror?1-center('x'):center('x')),y:unit(center('y')),
      angle:signed(angle,68),scale:clamp(.76+1.85*Math.max(width,Math.hypot(dx,dy)*.8),.84,1.17),
      gesture:shape,identity
    })
  }
  return out
}

// Keep sides stable when MediaPipe changes result order. A short hold masks
// one missed detection, then hands return to rest instead of freezing in OBS.
export function handFilter(){
  let slots=[null,null]
  const expiry=210
  function read(now){
    return slots.map((s,i)=>{
      if(!s||now-s.seen>expiry){slots[i]=null;return null}
      return s.hand
    })
  }
  function reset(){slots=[null,null]}
  function update(found,now){
    read(now)
    function cost(h,side){
      const prev=slots[side]
      const offset=Math.abs(h.x-(side?.78:.22))
      if(!prev)return .16+.43*offset
      const dist=Math.hypot(h.x-prev.hand.x,h.y-prev.hand.y)
      const mismatch=h.identity!=null&&prev.identity!=null&&h.identity!==prev.identity
      return dist+(mismatch?.23:0)+.035*offset
    }
    const [a,b]=found
    if(a){
      const reverse=cost(a,1)+(b?cost(b,0):0)<cost(a,0)+(b?cost(b,1):0)
      for(const [i,item] of (reverse?[b,a]:[a,b]).entries()){
        if(!item)continue
        const {identity,...hand}=item
        const prev=slots[i]
        if(prev){
          const delta=Math.hypot(hand.x-prev.hand.x,hand.y-prev.hand.y)
          const weight=clamp(.47+delta*2.5,.47,.86)
          for(const key of ['x','y','angle','scale']){
            hand[key]=mix(prev.hand[key],hand[key],key==='scale'?.3:weight)
          }
          if(item.gesture!==prev.pending)hand.gesture=prev.hand.gesture
        }
        slots[i]={hand,pending:item.gesture,seen:now,identity:identity??prev?.identity}
      }
    }
    return read(now)
  }
  return {reset,read,update}
}
