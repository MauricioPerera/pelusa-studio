// A generic starting point for fresh checkouts and portable builds.
// Populate the same 18 frequency bands from broad, synthetic resonance peaks.
import {calibrate,extractAll,RATE,toPCM} from '../studio/dsp.mjs'
const shapes=[
  [780,1320,2590],[460,2100,2750],[300,2350,3030],[510,935,2560],[300,745,2250]
]
export function syntheticGuide(){
  const samples=new Float32Array(12*RATE)
  for(const [index,peaks] of shapes.entries()){
    const base=(index+1)*2*RATE
    for(let f=120;f<=3300;f+=60){
      const gain=peaks.reduce((sum,center,j)=>sum+[1,.76,.35][j]*Math.exp(-.5*((f-center)/[107,135,189][j])**2),.007)
      const mag=.04*gain*500/f
      const phase=f*.1
      const step=2*Math.PI*f/RATE
      for(let t=0;t<2*RATE;t++)samples[base+t]+=mag*Math.cos(t*step+phase)
    }
  }
  return toPCM(samples)
}
export function generic(){
  return calibrate(extractAll(syntheticGuide())).profile.model
}
