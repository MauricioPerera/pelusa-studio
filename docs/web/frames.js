// Only the parameters drawn by the two puppets travel to OBS. This protocol
// carries neither input device data nor arbitrary properties from trackers.
export const eventName='pelusaStudioMotionV1'
export const modes=['duo','pelusa','miso']
const vowels=['','a','e','i','o','u']
const limit=(n,min,max,fallback=0)=>Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback
const unit=v=>limit(v,0,1)
const round=n=>Math.round(n*1000)/1000
function hand(h){
  return h?[h.x,h.y,h.angle,h.scale,h.gesture,h.lift].map(round):null
}
export function encodeActor(mouth,lift,f){
  const face=[f.x,f.y,f.roll,f.pitch,f.yaw,f.blink,f.left,f.right].map(n=>round(n||0))
  return [vowels.indexOf(mouth),round(lift),...face,hand(f.hands?.[0]),hand(f.hands?.[1])]
}
function readHand(h){
  if(!Array.isArray(h)||h.length!==6||!h.every(Number.isFinite))return null
  const [x,y,angle,scale,gesture,lift]=h
  return {x:unit(x),y:unit(y),angle:limit(angle,-80,80),scale:limit(scale,.7,1.3),
    gesture:Math.round(limit(gesture,0,4)),lift:unit(lift)}
}
function decodeActor(a){
  if(!Array.isArray(a)||a.length!==12||!a.slice(0,10).every(Number.isFinite))return null
  const [v,scale,x,y,roll,pitch,yaw,blink,left,right,l,r]=a
  return {mouth:vowels[v]||'',scale:limit(scale,.98,1.04,1),face:{
    x:limit(x,-1,1),y:limit(y,-1,1),roll:limit(roll,-16,16),pitch:limit(pitch,-18,18),
    yaw:limit(yaw,-24,24),blink:unit(blink),left:unit(left),right:unit(right),
    hands:[readHand(l),readHand(r)]
  }}
}
export function decodeFrame(data,gestures,levels){
  if(typeof data!=='string'||data.length>1100)return null
  try{
    const a=JSON.parse(data)
    if(!Array.isArray(a)||!modes.includes(a[0]))return null
    const pelusa=decodeActor(a[1]),miso=decodeActor(a[2])
    if(!pelusa||!miso)return null
    // New web controllers append one bounded expression vector shared by
    // both actors. An installed dock can attach it to the OBS event instead.
    const scores=levels??a[3]
    if(gestures&&Array.isArray(scores)&&scores.length===gestures.length&&
       scores.every(v=>Number.isInteger(v)&&v>=0&&v<=100)){
      const values=Object.fromEntries(gestures.map((key,i)=>[key,scores[i]/100]))
      pelusa.face.expressions=miso.face.expressions=values
    }
    return {mode:a[0],pelusa,miso}
  }catch{return null}
}
