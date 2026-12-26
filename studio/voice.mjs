import { $,all,icon,download,toast,fillRange } from './ui.mjs'
import {clamp} from './format.mjs'
import {STEP,HOP,RATE,MAX_SECONDS,GUIDE,SEGMENT,DURATION,createDetector,createExtractor,replay,calibrate,wav} from './dsp.mjs'
import {deviceMessage} from './devices.mjs'
import {audioEngine} from './audio.mjs'
import {setupProfiles} from './profiles.mjs'
import {quickCalibration} from './quick-calibration.mjs'
import {render} from './rig.mjs'

const pad=n=>n.toFixed(1).replace('.',',')
const pct=db=>clamp((db+80)/80,0,1)
const buttons=['#record','#openAudio','#loadTest','#play','#erase','#audioFile','#analyze']
const idle={key:'',motion:0,db:-120}
const needed=DURATION*RATE
export function setupVoice(devices,actor,send){
  let detect,profileNow,take=null,recording=null,starting=false,reading=false,analysis=null,position=0
  let micName='',ticks=0,quiet=0,lastKey=''
  const status=$('#micStatus'),recStatus=$('#recStatus'),scrub=$('#scrub')
  const levels=all('.level'),labels=all('.db'),steps=all('.steps span')
  const audio=audioEngine(devices,{mic:micState,lost,frame,position:tick,playing:playState,end:()=>seek(0)})
  const profiles=setupProfiles(devices,updateProfile)
  const quick=quickCalibration(profiles)
  function updateProfile(p){
    profileNow=p
    detect=createDetector(p)
    if(take)compare('current')
  }
  function compare(mode){
    $('#comparison').value=mode
    const p=mode==='suggested'?analysis.profile:mode==='before'?take.before:profileNow
    take.threshold=p.settings.threshold
    take.output=replay(take.frames,p)
    const open=take.output.filter(v=>v.key).length
    $('#runScore').textContent='Umbral '+take.threshold+' dB · Boca activa '+Math.round(open*100/take.output.length)+' %'
    seek(position)
  }
  $('#comparison').onchange=e=>compare(e.target.value)
  function meter(v){
    const level=pct(v.db)*100
    for(const bar of levels){
      bar.style.width=level+'%'
      bar.style.backgroundSize=(10000/Math.max(level,1))+'% 100%'
    }
    for(const l of labels)l.textContent=(v.db<-90?'−∞':Math.round(v.db))+' dB'
  }
  function micState(active,text='',busy=false){
    micName=text
    quiet=ticks=0
    $('#mic').setAttribute('aria-checked',String(active))
    $('#mic').setAttribute('aria-busy',String(busy))
    $('#mic').setAttribute('aria-label',active?'Apagar micrófono':'Activar micrófono')
    $('#toggleVoice').setAttribute('aria-pressed',String(active))
    status.className='status'+(active?' ok':'')
    status.textContent=text||'Micrófono apagado'
    if(!active){
      meter(idle)
      send(idle,false)
    }
    if(profileNow)detect=createDetector(profileNow)
    lock()
  }
  function lock(){
    const busy=reading||starting||!!recording
    quick.available(audio.active&&!busy&&!audio.busy,micName)
    devices.disable('audio',busy||audio.busy)
    for(const id of buttons)$(id).disabled=busy||audio.busy
    $('#mic').disabled=$('#toggleVoice').disabled=busy||audio.busy
    $('#freeRec').disabled=starting||reading||audio.busy
    $('#freeRec').hidden=recording?.mode==='guide'
    $('#record').hidden=!!recording
    $('#cancelRec').hidden=!recording
    $('#freeRec').innerHTML=recording?.mode==='free'?icon('Square')+'Finalizar':icon('Mic')+'Grabación libre'
    $('#cancelRec').innerHTML=icon('X')+'Cancelar toma'
    $('#analyze').disabled=busy||!take||take.pcm.length!==needed
    $('#analyze').title=take?.pcm.length===needed?'Calcular con los seis intervalos de la guía':'Se necesita el WAV de la guía de 12 s'
  }
  function lost(message){
    if(recording)finish(true)
    status.textContent=message
    status.className='status dangerText'
    recStatus.textContent=message
    toast(message)
  }
  async function enable(){
    try{return await audio.enable()}
    catch(e){lost(deviceMessage(e,'audio'));return false}
    finally{lock()}
  }
  async function toggle(){
    if(audio.active)audio.stopMic()
    else if(await enable())recStatus.textContent=micName+' · Entrada activa'
  }
  $('#mic').onclick=$('#toggleVoice').onclick=toggle
  devices.change('audio',async()=>{
    const resume=audio.active
    if(resume)audio.stopMic()
    profiles.deviceChanged()
    if(resume)await enable()
  })
  function frame(pcm,features){
    const v=detect(features)
    quick.sample(v.db)
    quiet=v.key?0:quiet+STEP
    if((++ticks)%3===0){
      meter(v)
      const silent=quiet>=3500
      const message=v.clipped?'Entrada saturada · Baja el volumen del micrófono':
        silent?(v.db<-86?'Sin señal · Comprueba la entrada':'Nivel bajo · Habla o sube la sensibilidad'):
        v.key?'Voz detectada · '+v.key.toUpperCase():micName
      status.className='status '+(silent||v.clipped?'dangerText':'ok')
      status.textContent=message
    }
    if(recording){
      // A countdown and all subsequent cues advance only by captured sample count.
      if(recording.pre>0){
        recording.pre-=pcm.length
        $('#cueText').textContent='Prepárate · '+Math.max(1,Math.ceil(recording.pre/RATE))
        return
      }
      const r=recording
      r.pcm.set(pcm,r.length)
      r.length+=pcm.length
      r.frames.push(r.extract(pcm))
      if(r.length>=r.pcm.length){finish(false);return}
      if(r.frames.length%5===0)updateCue(r)
      return
    }
    send(v,true)
  }
  function updateCue(r){
    const s=r.length/RATE
    const guided=r.mode==='guide',segment=Math.floor(s/SEGMENT)
    $('#remaining').textContent=pad(s)+' / '+(guided?DURATION:MAX_SECONDS)+' s'
    $('#bar').style.width=r.length/r.pcm.length*100+'%'
    $('#cueText').textContent=guided?(segment?'Sostén la '+GUIDE[segment].toUpperCase():'Guarda silencio'):'Grabando tu prueba'
    $('#cueHint').textContent=guided?(segment<5?'A continuación, '+GUIDE[segment+1].toUpperCase():'Mantén el sonido hasta terminar.'):'Habla con normalidad y pulsa Finalizar. Máximo dos minutos.'
    steps.forEach((el,i)=>el.className=guided?(i<segment?'done':i===segment?'active':''):'')
  }
  function resetCue(){
    steps.forEach(el=>el.className='')
    $('#bar').style.width='0%'
    $('#remaining').textContent='0 / 12 s'
    $('#cueText').textContent='Empieza con dos segundos de silencio'
    $('#cueHint').textContent='Después, sostén cada vocal dos segundos a tu volumen habitual. Sigue el indicador.'
  }
  async function begin(mode){
    if(starting||recording||reading)return
    if(take&&!take.saved&&!confirm('La nueva toma sustituirá el audio en memoria. ¿Continuar?'))return
    audio.stopPlayback()
    starting=true;lock()
    const wasOn=audio.active
    recStatus.textContent='Preparando el micrófono…'
    const ready=await enable()
    starting=false
    if(!ready){lock();return}
    const guided=mode==='guide'
    recording={mode,wasOn,length:0,pre:guided?RATE*2:0,
      pcm:new Int16Array((guided?DURATION:MAX_SECONDS)*RATE),frames:[],extract:createExtractor()}
    send(idle,false)
    lock()
    resetCue()
    updateCue(recording)
    if(guided)$('#cueText').textContent='Prepárate · 2'
    recStatus.textContent='Grabando en memoria · '+micName
    $('#cue').classList.add('recording')
    $('#cue').scrollIntoView({block:'nearest'})
  }
  function finish(cancel){
    const r=recording
    if(!r)return
    recording=null
    if(!r.wasOn)audio.stopMic()
    detect=createDetector(profileNow)
    resetCue()
    $('#cue').classList.remove('recording')
    lock()
    if(cancel||r.length<.1*RATE){
      recStatus.textContent=cancel?'Se canceló la toma.':'Graba al menos una décima de segundo.'
      return
    }
    const guided=r.mode==='guide'
    useTake({pcm:r.pcm.slice(0,r.length),frames:r.frames,name:guided?'Calibración':'Grabación libre',saved:false})
    recStatus.textContent='Toma completa. Descarga el WAV para repetir la prueba más adelante.'
    if(guided)analyze()
    else $('#takePanel').scrollIntoView({block:'nearest'})
  }
  $('#record').onclick=()=>begin('guide')
  $('#freeRec').onclick=()=>recording?finish(false):begin('free')
  $('#cancelRec').onclick=()=>finish(true)
  function useTake(data){
    take=data
    take.before=structuredClone(profileNow)
    analysis=null
    $('#comparison option[value=suggested]').hidden=true
    $('#analysis').hidden=true
    $('#takeError').textContent=''
    $('#takePanel').hidden=false
    $('#takeName').textContent=data.name
    scrub.max=data.pcm.length/RATE
    position=0
    compare('current')
    lock()
  }
  function analyze(){
    if(!take)return
    audio.stopPlayback()
    $('#analysis').hidden=true
    $('#takeError').textContent=''
    try{
      analysis=calibrate(take.frames)
      $('#comparison option[value=suggested]').hidden=false
      const {noise,voice,metrics,warnings,profile}=analysis
      $('.metrics').innerHTML=[['Ruido',noise],['Voz suave',voice],['Umbral',profile.settings.threshold]].map(([label,n])=>'<div>'+label+'<b>'+n+' dB</b></div>').join('')
      $('#results').innerHTML=metrics.map(m=>'<div><b>'+m.key+'</b>'+m.db+' dB</div>').join('')
      $('#analysisNote').textContent=warnings.join(' ')||'Las cinco vocales tienen señal suficiente. Aplica el perfil para probarlas.'
      $('#analysis').hidden=false
      compare('suggested')
    }catch(e){
      analysis=null
      $('#takeError').textContent=e.message+' El perfil actual se conserva.'
    }
    $('#takePanel').scrollIntoView({block:'nearest'})
  }
  $('#analyze').onclick=analyze
  $('#applyProfile').onclick=()=>{if(analysis)profiles.apply(analysis.profile)}
  $('#csv').onclick=()=>{
    const rows=['inicio_ms,duracion_ms,entrada_dBFS,analisis_dBFS,umbral_dBFS,boca,pico']
    for(const [i,v] of take.output.entries()){
      const duration=Math.min(HOP,take.pcm.length-i*HOP)*1000/RATE
      rows.push([i*STEP,+duration.toFixed(3),take.frames[i].db.toFixed(2),v.db.toFixed(1),take.threshold,v.key.toUpperCase()||'reposo',Number(v.clipped)].join(','))
    }
    download(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv'}),'pelusa-mediciones.csv')
  }
  $('#saveAudio').onclick=()=>{
    download(new Blob([wav(take.pcm)],{type:'audio/wav'}),'pelusa-'+(take.pcm.length===needed?'guia':'prueba')+'.wav')
    take.saved=true
  }
  $('#erase').onclick=()=>{
    if(!take.saved&&!confirm('¿Descartar esta toma sin guardar el audio?'))return
    audio.stopPlayback()
    take=analysis=null
    $('#takePanel').hidden=true
    recStatus.textContent='Audio descartado. El perfil guardado se conserva.'
  }
  function playState(active){
    $('#stopClip').hidden=!active
    $('#play').innerHTML=active?icon('Pause')+'Pausar':icon('Play')+'Reproducir'
    if(!active){meter(idle);send(idle,false)}
  }
  function tick(i){
    if(!take)return
    seek(i)
    const v=take.output[position]||idle
    meter(v)
    send(v,true)
  }
  function seek(i){
    if(!take)return
    position=clamp(i,0,take.frames.length-1)
    scrub.value=position*STEP/1000
    $('#atTime').textContent=Number(scrub.value).toFixed(2).replace('.',',')+' / '+pad(take.pcm.length/RATE)+' s'
    const value=take.output[position]
    $('#atVowel').textContent=(value.key.toUpperCase()||'Reposo')+' · '+(value.db<-90?'−∞':Math.round(value.db))+' dB'
    fillRange(scrub)
    if(lastKey!==take.output[position].key||position===0||actor.id!==$('#monitor').dataset.id){
      lastKey=take.output[position].key
      render($('#monitor'),actor.rig,lastKey)
      $('#monitor').dataset.id=actor.id
    }
    const c=$('#wave'),ctx=c.getContext('2d'),w=c.width,h=c.height
    if(take.plotted!==take.output){
      const sheet=document.createElement('canvas')
      sheet.width=w;sheet.height=h
      const g=sheet.getContext('2d')
      const n=take.output.length,graph=h-56
      for(let x=0;x<w;x+=4){
        const start=Math.floor(n*x/w),end=Math.ceil(n*(x+4)/w)
        let max=-130,active=false
        for(let k=start;k<end;k++){
          max=Math.max(max,take.output[k].db)
          if(take.output[k].key)active=true
        }
        g.fillStyle=active?'#79e6c5':'#46465b'
        const size=Math.max(3,pct(max)*graph)
        g.fillRect(x,graph-size,3,size)
      }
      g.fillStyle='#dbbcff'
      g.fillRect(0,graph*(1-pct(take.threshold)),w,3)
      const shades={a:'#b9a5ff',e:'#f6aeab',i:'#ffda83',o:'#80e5d6',u:'#a2c8ff'}
      g.textAlign='center'
      g.font='bold 32px system-ui'
      for(let i=0;i<n;){
        const v=take.output[i].key
        let end=i+1
        while(end<n&&take.output[end].key===v)end++
        if(v){
          const x=i*w/n,width=(end-i)*w/n
          g.fillStyle=shades[v]
          g.fillRect(x,graph+7,Math.max(1,width-2),46)
          if(width>43){
            g.fillStyle='#14121b'
            g.fillText(v.toUpperCase(),x+width/2,graph+41)
          }
        }
        i=end
      }
      take.sheet=sheet;take.plotted=take.output
    }
    ctx.clearRect(0,0,w,h)
    ctx.drawImage(take.sheet,0,0)
    ctx.fillStyle='#fff';ctx.fillRect(position/take.frames.length*w,0,4,h)
  }
  async function startClip(){
    if(!take)return
    if(audio.active){audio.stopMic();toast('Micrófono apagado durante la prueba. Puedes volver a activarlo al terminar.')}
    try{await audio.play(take.pcm,position*STEP/1000)}
    catch{toast('No se pudo reproducir la toma.')}
  }
  scrub.oninput=()=>{if(audio.playing)audio.stopPlayback();seek(Math.round(scrub.valueAsNumber*1000/STEP))}
  const wave=$('#wave')
  function locate(e){
    if(audio.playing)audio.stopPlayback()
    const rect=wave.getBoundingClientRect()
    seek(Math.floor(take.frames.length*(e.clientX-rect.left)/rect.width))
  }
  wave.onpointerdown=e=>{wave.setPointerCapture(e.pointerId);locate(e)}
  wave.onpointermove=e=>{if(wave.hasPointerCapture(e.pointerId))locate(e)}
  $('#play').onclick=()=>audio.playing?audio.stopPlayback():startClip()
  $('#stopClip').onclick=()=>{audio.stopPlayback();seek(0)}
  let auto=false
  function open(test){
    if(recording||reading)return
    if(take&&!take.saved&&!confirm('El archivo sustituirá la grabación en memoria. ¿Continuar?'))return
    auto=test
    $('#audioFile').click()
  }
  $('#loadTest').onclick=()=>open(true)
  $('#openAudio').onclick=()=>open(false)
  $('#audioFile').onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(!file)return
    audio.stopPlayback()
    reading=true;lock()
    recStatus.textContent='Analizando audio local…'
    const label=$('#loadTest').innerHTML
    $('#loadTest').textContent='Analizando…'
    try{
      const clip=await audio.read(file)
      useTake({...clip,name:file.name,saved:true})
      recStatus.textContent='Audio cargado · '+pad(clip.pcm.length/RATE)+' s'
      if(auto)await startClip()
      else $('#takePanel').scrollIntoView({block:'nearest'})
    }catch(error){
      recStatus.textContent=error.message
      toast(error.message)
    }finally{reading=false;lock();$('#loadTest').innerHTML=label}
  }
  window.addEventListener('pagehide',()=>{recording=null;audio.close()})
  return {get recording(){return !!recording||starting},refresh(){if(take)seek(position)},cancel(){finish(true)}}
}
