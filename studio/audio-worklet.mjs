// Neither rendering nor timer throttling can move an audio block boundary.
class VoiceInput extends AudioWorkletProcessor{
  constructor(){
    super()
    this.frame=new Int16Array(960)
    this.i=0
  }
  process(inputs){
    const channels=inputs[0]
    if(!channels?.length)return true
    for(let i=0;i<channels[0].length;i++){
      let x=0
      for(const channel of channels)x+=channel[i]/channels.length
      this.frame[this.i++]=Math.max(-32768,Math.min(32767,Math.round(x*32768)))
      if(this.i===this.frame.length){
        this.port.postMessage(this.frame,[this.frame.buffer])
        this.frame=new Int16Array(960)
        this.i=0
      }
    }
    return true
  }
}
registerProcessor('pelusa-audio',VoiceInput)
