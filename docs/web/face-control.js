// Only the face worker handles these measurements. Replacing the neutral
// pose is atomic: a lost face, blink or timeout leaves the old filter intact.
const hold=750,settle=850,limit=8500
function median(samples,key){
  const values=samples.map(s=>s[key]).sort((a,b)=>a-b)
  return values[Math.floor(values.length/2)]
}
function neutral(samples){
  const reference={}
  for(const key of ['cx','cy','yaw','roll','pitch'])reference[key]=median(samples,key)
  for(const side of ['left','right']){
    const eyes=samples.map(s=>s[side])
    reference[side]={}
    for(const key of ['x','y','gap','score'])reference[side][key]=median(eyes,key)
  }
  return reference
}
function steady(a,b){
  return Math.abs(a.yaw-b.yaw)<.085&&Math.abs(a.pitch-b.pitch)<.085&&Math.abs(a.roll-b.roll)<.075&&
    Math.abs(a.cx-b.cx)<.035&&Math.abs(a.cy-b.cy)<.045
}

export function faceControl(createFilter){
  let filter=createFilter(),settings={head:1,eyes:1},wink=null
  let request=0,phase='idle',progress=0,started,first,last,samples=[]
  function onEyes(left,right){
    wink={left:Math.round(left*100),right:Math.round(right*100)}
  }
  function configure({head=100,eyes=100,eyeLeft=eyes,eyeRight=eyes,center=0,mirror=true},now){
    settings={head:head/100,eyeLeft:eyeLeft/100,eyeRight:eyeRight/100,mirror,onEyes}
    if(center===request)return
    request=center
    started=now
    samples=[]
    progress=0
    phase=request?'prepare':'idle'
  }
  function align(f,now){
    if(!request||phase==='done'||phase==='timeout')return
    if(now-started>=limit){phase='timeout';progress=0;samples=[];return}
    if(now-started<settle)return
    if(!f||Math.max(f.left.score,f.right.score)>.4||Math.min(f.left.gap,f.right.gap)<.065){
      phase=f?'open':'search'
      progress=0
      samples=[]
      return
    }
    if(!samples.length||now-last>310||!steady(samples[0],f)){
      samples=[]
      first=now
    }
    samples.push(f)
    last=now
    phase='hold'
    progress=Math.min(99,Math.floor(100*Math.min((now-first)/hold,samples.length/7)))
    if(now-first<hold||samples.length<7)return
    const candidate=createFilter()
    if(!candidate.update(neutral(samples),settings))return
    filter=candidate
    phase='done'
    progress=100
    samples=[]
  }
  function update(features,now){
    align(features,now)
    wink=null
    if(!features)filter.lost()
    const pose=features?filter.update(features,settings):null
    return {pose,wink,detected:!!features,alignment:{request,phase,progress}}
  }
  return {configure,update,reset(){
    filter=createFilter()
    samples=[]
    request=progress=0
    phase='idle'
  }}
}
