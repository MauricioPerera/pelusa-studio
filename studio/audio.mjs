import {RATE,STEP,MAX_SECONDS,createExtractor,toPCM} from './dsp.mjs'
import {check} from './format.mjs'

export function audioEngine(devices,events){
  let ctx,stream,node,player,timer,job,reader,openToken=0,playToken=0,deviceBusy=false
  function context(){
    if(!ctx||ctx.state==='closed')ctx=new AudioContext({sampleRate:RATE})
    return ctx
  }
  function stopMic(){
    openToken++
    deviceBusy=false
    if(node){node.port.onmessage=null;node.disconnect();node.port.close();node=null}
    stream?.getTracks().forEach(track=>track.stop())
    stream=null
    events.mic(false)
  }
  async function enable(){
    if(stream)return true
    if(deviceBusy)return false
    stopPlayback()
    const token=++openToken
    deviceBusy=true
    events.mic(false,'Esperando permiso…',true)
    try{
      const audio=context()
      await audio.resume()
      if(!job)job=audio.audioWorklet.addModule('/studio/audio-worklet.mjs').catch(e=>{job=null;throw e})
      await job
      if(token!==openToken)return false
      const acquired=await navigator.mediaDevices.getUserMedia({video:false,audio:{
        ...devices.constraints('audio'),channelCount:{ideal:1},sampleRate:{ideal:RATE},
        echoCancellation:false,noiseSuppression:false,autoGainControl:false
      }})
      if(token!==openToken){acquired.getTracks().forEach(t=>t.stop());return false}
      stream=acquired
      devices.refresh()
      const track=stream.getAudioTracks()[0]
      track.onended=()=>{if(token===openToken){stopMic();events.lost('El micrófono se desconectó. Vuelve a elegir la entrada.')}}
      const input=audio.createMediaStreamSource(stream)
      node=new AudioWorkletNode(audio,'pelusa-audio',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]})
      const mute=audio.createGain()
      mute.gain.value=0
      input.connect(node).connect(mute).connect(audio.destination)
      const extract=createExtractor()
      node.port.onmessage=({data})=>{if(token===openToken)events.frame(data,extract(data))}
      events.mic(true,track.label||'Micrófono activo')
      return true
    }catch(e){
      if(token!==openToken)return false
      stopMic()
      throw e
    }finally{if(token===openToken)deviceBusy=false}
  }
  function stopPlayback(){
    playToken++
    clearInterval(timer)
    if(player){
      player.onended=null
      player.stop()
      player.disconnect()
      player=null
      events.playing(false)
    }
  }
  async function play(pcm,start){
    stopPlayback()
    if(stream||deviceBusy)stopMic()
    const id=++playToken
    const audio=context()
    await audio.resume()
    if(id!==playToken)return
    const buf=audio.createBuffer(1,pcm.length,RATE)
    const dest=buf.getChannelData(0)
    for(let i=0;i<pcm.length;i++)dest[i]=pcm[i]/32768
    player=audio.createBufferSource()
    player.buffer=buf
    player.connect(audio.destination)
    player.onended=()=>{
      if(id!==playToken)return
      stopPlayback()
      events.end()
    }
    const when=audio.currentTime
    player.start(when,start)
    events.playing(true)
    let previous=-1
    function tick(){
      const index=Math.floor((audio.currentTime-when+start)*1000/STEP)
      if(index!==previous){
        previous=index
        events.position(index)
      }
    }
    tick()
    timer=setInterval(tick,16)
  }
  async function read(file){
    check(file.size<=64*1024*1024,'El archivo debe pesar como máximo 64 MiB.')
    const audio=context()
    await audio.resume()
    let buf
    try{buf=await audio.decodeAudioData(await file.arrayBuffer())}
    catch{throw Error('No se pudo leer el audio. Prueba con WAV, MP3 o MP4 con sonido.')}
    check(buf.duration>=.1&&buf.duration<=MAX_SECONDS,'Usa un audio de 0,1 a 120 segundos.')
    const samples=new Float32Array(buf.length)
    for(let c=0;c<buf.numberOfChannels;c++){
      const channel=buf.getChannelData(c)
      for(let i=0;i<samples.length;i++)samples[i]+=channel[i]/buf.numberOfChannels
    }
    const pcm=toPCM(samples)
    const frames=await new Promise((resolve,reject)=>{
      reader=new Worker('/studio/extract-worker.mjs',{type:'module'})
      reader.onmessage=({data})=>data.frames?resolve(data.frames):reject(Error(data.error))
      reader.onerror=()=>reject(Error('No se pudo iniciar el análisis de audio.'))
      reader.postMessage(pcm)
    }).finally(()=>{reader?.terminate();reader=null})
    return {pcm,frames}
  }
  return {enable,stopMic,read,play,stopPlayback,
    get active(){return !!stream},get playing(){return !!player},get busy(){return deviceBusy},
    close(){stopPlayback();stopMic();reader?.terminate();reader=null;ctx?.close();ctx=null;job=null}
  }
}
