import {RATE,HOP,DEFAULTS,createDetector,createExtractor} from '../studio/dsp.mjs'

// The worklet has silent output. Only the current vowel, motion and volume
// cross the message port. No raw audio is retained outside the analysis window.
class DemoVoice extends AudioWorkletProcessor{
  constructor(){
    super()
    this.settings={...DEFAULTS}
    this.detect=createDetector({model:PELUSA_MODEL,settings:this.settings})
    this.extract=createExtractor()
    this.port.onmessage=({data})=>{
      if(Number.isFinite(data))this.settings.threshold=Math.max(-70,Math.min(-20,data))
    }
    this.frame=new Int16Array(HOP)
    this.i=0
    this.step=sampleRate/RATE
    this.position=0
    this.previous=0
  }
  process(inputs){
    const input=inputs[0]?.[0]
    if(!input)return true
    // Keep the studio's exact 48 kHz window on 44.1 and 96 kHz devices too.
    for(let i=0;i<input.length;i++){
      const current=input[i]
      while(this.position<1){
        const v=this.previous+(current-this.previous)*this.position
        this.frame[this.i++]=Math.max(-32768,Math.min(32767,Math.round(v*32768)))
        if(this.i===HOP){
          const {db,key,motion}=this.detect(this.extract(this.frame))
          this.port.postMessage({db,key,motion})
          this.i=0
        }
        this.position+=this.step
      }
      this.position--
      this.previous=current
    }
    return true
  }
}
registerProcessor('pelusa-demo',DemoVoice)
