import {clamp} from './format.mjs'

// A separate presentation clock keeps voice and eyelids responsive when
// hand landmarks arrive less often than the camera or the display refresh.
export function movement(){
  const arms=[null,null]
  let last=-Infinity
  function reset(){arms.fill(null);last=-Infinity}
  function sample(face,now){
    const dt=clamp(now-last,0,75)
    last=now
    let pending=false
    const hands=[0,1].map(i=>{
      const goal=face?.hands?.[i]
      if(!goal&&!arms[i])return null
      if(!arms[i])arms[i]={...goal,lift:0}
      const hand=arms[i]
      const seconds=goal?155:140
      hand.lift=clamp(hand.lift+(goal?1:-1)*dt/seconds,0,1)
      if(!goal&&hand.lift<=0){arms[i]=null;return null}
      if(goal){
        hand.gesture=goal.gesture
        for(const key of ['x','y','angle','scale']){
          const d=goal[key]-hand[key]
          if(Math.abs(d)<(key==='angle'?.5:.001))hand[key]=goal[key]
          else{
            hand[key]+=d*(1-Math.exp(-dt/30))
            pending=true
          }
        }
      }
      if(hand.lift<1)pending=true
      const t=hand.lift**2*(3-2*hand.lift)
      return {...hand,lift:t}
    })
    const pose=hands.some(Boolean)?{...face,hands}:face
    return {pose,pending}
  }
  return {sample,reset}
}
