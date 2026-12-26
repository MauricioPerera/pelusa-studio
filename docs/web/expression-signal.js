// This runs in the face worker. Only integer strengths reach the controller.
const unit=x=>Math.min(1,Math.max(0,x))
const percent=x=>Math.round(unit(x)*100)
let patch

// The landmark model has no tongue channel. Look for a contiguous, pinker
// region below the lower lip relative to both sides of the same chin.
// This optional estimate is off for animation until explicitly enabled.
export function tongueContrast(pixels){
  const width=40
  function redness(x,y){
    const i=4*(y*width+x),r=pixels[i],g=pixels[i+1],b=pixels[i+2]
    if(r<38||r+g+b<86)return null
    return (r-.67*g-.33*b)/(r+g+b)
  }
  let run=0,best=0
  for(let y=3;y<25;y++){
    const outer=[]
    for(const x of [2,3,4,5,6,33,34,35,36,37]){
      const v=redness(x,y)
      if(v!==null)outer.push(v)
    }
    if(outer.length<6){run=0;continue}
    outer.sort((a,b)=>a-b)
    const reference=outer[Math.floor(outer.length*.6)]
    let count=0,strength=0,span=0,longest=0
    for(let x=12;x<28;x++){
      const v=redness(x,y)
      if(v!==null&&v>.09&&v-reference>.051){
        count++
        strength+=unit((v-reference-.025)/.11)
        longest=Math.max(longest,++span)
      }else span=0
    }
    if(count>=6&&longest>=5)run+=strength/count*Math.min(1,count/10)
    else run=0
    best=Math.max(best,run)
  }
  return unit((best-1.7)/8)
}

function tongue(bitmap,p){
  if(!bitmap||!p?.[291]||!p[17]||!p[61]||typeof OffscreenCanvas==='undefined')return 0
  const width=bitmap.videoWidth||bitmap.width,height=bitmap.videoHeight||bitmap.height
  const dx=(p[291].x-p[61].x)*width,dy=(p[291].y-p[61].y)*height
  const size=Math.hypot(dx,dy)
  if(!(size>=19))return 0
  try{
    patch??=new OffscreenCanvas(40,26).getContext('2d',{willReadFrequently:true})
    const x=p[17].x*width,y=p[17].y*height
    patch.setTransform(1,0,0,1,0,0)
    patch.clearRect(0,0,40,26)
    patch.translate(20,3)
    patch.rotate(-Math.atan2(dy,dx))
    patch.scale(34/size,34/size)
    patch.drawImage(bitmap,-x,-y)
    return tongueContrast(patch.getImageData(0,0,40,26).data)
  }catch{return 0}
  finally{
    if(patch){patch.setTransform(1,0,0,1,0,0);patch.clearRect(0,0,40,26)}
  }
}

export function readExpressionSignals(result,bitmap,withTongue=false){
  const list=result.faceBlendshapes?.[0]?.categories
  if(!list?.length)return null
  const scores=Object.fromEntries(list.map(({categoryName,score})=>[categoryName,score]))
  const score=k=>Number.isFinite(scores[k])?unit(scores[k]):0
  const pair=k=>(score(k+'Left')+score(k+'Right'))/2
  const raised=side=>.78*score('browOuterUp'+side)+.22*score('browInnerUp')
  return {
    smile:percent(pair('mouthSmile')),jaw:percent(score('jawOpen')),
    pucker:percent(Math.max(score('mouthPucker'),.73*score('mouthFunnel'))),
    browdown:percent(pair('browDown')),browleft:percent(raised('Left')),browright:percent(raised('Right')),
    puff:percent(score('cheekPuff')),sad:percent(pair('mouthFrown')),
    tongue:withTongue?percent(tongue(bitmap,result.faceLandmarks?.[0])):0
  }
}
