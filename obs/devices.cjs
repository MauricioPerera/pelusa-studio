'use strict'
const {createHash,randomBytes}=require('node:crypto')
const {measure,quietMs,speechMs,duration}=require('./calibration.cjs')
const expressions=require('./expressions.js')

// A device choice is valid only if that kind, name and ordinal appeared in
// the current local inventory. The browser cannot supply a name to OBS.
function choices(kind,labels){
  const list=[]
  const counts=new Map()
  for(const label of labels){
    if(typeof label!=='string'||!label.trim()||label.length>240||/[\x00-\x1f\x7f]/.test(label))continue
    const name=label.trim().toLowerCase()
    const slot=(counts.get(name)||0)+1
    counts.set(name,slot)
    const id=createHash('sha256').update(JSON.stringify([kind,label,slot])).digest('hex').slice(0,24)
    list.push({name,label,slot,id})
  }
  return list.map(item=>({...item,title:item.label+(counts.get(item.name)>1?' · '+item.slot:'')}))
}

function devices(send,changed,clock=()=>performance.now()){
  let config,expiry,db=-100,at=0,loaded=false,error=false
  let take,face,faceAt=0,centering=0
  const available={audio:[],video:[]}
  function channel(kind,field,slot){
    const label=config[field]||''
    const name=label.trim().toLowerCase()
    const set=available[kind]
    const exact=set.filter(d=>d.name===name)
    const selected=(exact.length?exact:set.filter(d=>d.name.startsWith(name+' (')))[(config[slot]||1)-1]
    return {
      selected:config[kind]?selected?.id||'missing':'off',label,
      state:!config[kind]?'off':!config.capture?'idle':config[kind+'State'],
      options:set.map(({id,title})=>({id,title}))
    }
  }
  function snapshot(){
    if(!config)return null
    return {sensitivity:config.sensitivity,loaded,error,micRevision:config.micRevision,
      camRevision:config.camRevision,motion:{head:config.head??100,
        left:config.eyeLeft??config.eyes??100,right:config.eyeRight??config.eyes??100},
      expressions:(config.expressions||[]).filter(expressions.valid),
      hasProfile:!!config.hasProfile,calibrated:config.calibrated>=0?config.calibrated:null,
      audio:channel('audio','mic','micSlot'),video:channel('video','camera','camSlot')}
  }
  function canMeasure(id){
    if(!config||error||!loaded)return false
    const audio=channel('audio','mic','micSlot')
    return audio.state==='ready'&&audio.selected===id
  }
  function discard(){
    if(!take)return
    clearTimeout(take.timer)
    take=null
  }
  function calibration(url,reply){
    const start=url.match(/^\/input\/calibration\/start\/([a-f0-9]{24})$/)
    if(start){
      const mic=start[1]
      if(!canMeasure(mic))return reply(409,{error:'Elige un micrófono en uso y vuelve a intentarlo.'})
      watch()
      discard()
      const id=randomBytes(12).toString('hex')
      take={id,mic,revision:config.micRevision,previous:config.sensitivity,start:clock(),samples:[],timer:setTimeout(discard,duration+2000)}
      return reply(200,{id,quietMs,speechMs,previous:take.previous})
    }
    const action=url.match(/^\/input\/calibration\/(cancel|finish)\/([a-f0-9]{24})$/)
    if(!action)return reply(400,{error:'Acción no válida.'})
    if(action[1]==='cancel'){
      if(take?.id===action[2])discard()
      return reply(200,{})
    }
    // No automatic timer commits a setting. The same visible dock must
    // explicitly finish the take after both prompts with the same input.
    if(!take||take.id!==action[2])return reply(409,{error:'La medición se interrumpió. Comprueba la entrada y vuelve a empezar.'})
    const {mic,revision,previous,start:begin,samples}=take
    discard()
    const elapsed=clock()-begin
    if(elapsed<duration||elapsed>duration+1600||!canMeasure(mic)||previous!==config.sensitivity||revision!==config.micRevision)
      return reply(409,{error:'Cambió la entrada o se interrumpió la medición. Repite la prueba.'})
    const result=measure(samples,previous)
    if(result.error)return reply(422,result)
    // Even an unchanged percentage is now a verified calibration for this input.
    send('SET calibrated '+result.level+' '+revision)
    return reply(200,result)
  }
  function receive(line){
    if(line.startsWith('!settings ')){
      const next=JSON.parse(line.slice(10))
      if(!next.capture||!next.video||config?.camRevision!==next.camRevision||!['ready','nohands'].includes(next.videoState)){
        face=null
        centering=0
      }
      config=next
      if(!config.audio||!config.capture||config.audioState!=='ready')at=0
    }else if(line.startsWith('!devices ')){
      const data=JSON.parse(line.slice(9))
      for(const kind of ['audio','video'])available[kind]=choices(kind,data[kind])
      loaded=true
      error=!!data.error
    }else if(line.startsWith('!face ')){
      const data=JSON.parse(line.slice(6))
      if(config?.capture&&config.video&&config.camRevision===data.revision){
        face=data
        faceAt=clock()
      }
      return
    }else if(/^!level -?\d+$/.test(line)){
      db=Math.max(-100,Math.min(0,Number(line.slice(7))))
      at=Date.now()
      if(take){
        const ms=clock()-take.start
        if(ms<=duration&&take.samples.length<160)take.samples.push({ms,db})
      }
      return
    }else return
    if(take&&(!canMeasure(take.mic)||config.sensitivity!==take.previous||config.micRevision!==take.revision))discard()
    changed()
  }
  function watch(){
    if(!expiry)send('WATCH 1')
    clearTimeout(expiry)
    expiry=setTimeout(()=>{
      expiry=null
      discard()
      at=0
      face=null
      centering=0
      send('WATCH 0')
    },2000)
  }
  function handle(method,url,reply){
    if(method==='GET'&&url==='/meter'){
      watch()
      return reply(200,{db:Date.now()-at<550?db:-100,face:clock()-faceAt<550?face||null:null})
    }
    if(method!=='POST')return
    if(url==='/input/scan'){
      watch()
      send('SCAN')
      return reply(202,{})
    }
    if(!config)return
    const expression=url.match(/^\/input\/expression\/([a-z]+\/\d{1,3}\/\d{1,3}\/\d{1,3}\/[01])\/(\d+)$/)
    if(expression){
      const values=expressions.decode(expression[1])
      if(!expressions.valid(values))return reply(400,{error:'Ajuste de expresión fuera de rango.'})
      if(!config.video||Number(expression[2])!==config.camRevision)
        return reply(409,{error:'Cambió la cámara. Revisa la entrada actual.'})
      send('SET expression '+expressions.encode(values).split('/').join(' ')+' '+config.camRevision)
      return reply(202,{})
    }
    const motion=url.match(/^\/input\/motion\/(\d{1,3})\/(\d{1,3})(?:\/(\d{1,3}))?\/(\d+)$/)
    if(motion){
      const head=Number(motion[1]),left=Number(motion[2]),right=Number(motion[3]??motion[2])
      const revision=Number(motion[4]),limit=motion[3]?250:150
      if(head>160||head%5||[left,right].some(v=>v<60||v>limit||v%5))
        return reply(400,{error:'Sensibilidad de cámara fuera de rango.'})
      if(!config.video||revision!==config.camRevision)return reply(409,{error:'Cambió la cámara. Revisa la entrada actual.'})
      send('SET motion '+head+' '+left+' '+right+' '+revision)
      return reply(202,{})
    }
    const center=url.match(/^\/input\/center\/(\d+)(?:\/cancel\/(\d+))?$/)
    if(center){
      const revision=Number(center[1])
      if(revision!==config.camRevision)return reply(409,{error:'Cambió la cámara. Vuelve a elegirla.'})
      if(center[2]){
        if(centering&&centering===Number(center[2])){
          send('SET center 0 '+revision)
          centering=0
        }
        return reply(200,{})
      }
      if(!config.video||!config.capture||!['ready','nohands'].includes(config.videoState))
        return reply(409,{error:'Muestra la fuente y elige una cámara en uso.'})
      watch()
      centering=randomBytes(4).readUInt32LE()||1
      send('SET center '+centering+' '+revision)
      return reply(200,{id:centering})
    }
    if(url.startsWith('/input/calibration/'))return calibration(url,reply)
    const level=url.match(/^\/input\/(level|undo)\/(0|[1-9]\d?|100)\/(\d+)$/)
    if(level){
      if(!config.audio||Number(level[3])!==config.micRevision)
        return reply(409,{error:'Cambió el micrófono. Revisa la sensibilidad de la entrada actual.'})
      discard()
      send('SET '+level[1]+' '+level[2]+' '+config.micRevision)
      return reply(202,{})
    }
    const pick=url.match(/^\/input\/(audio|video)\/(off|[a-f0-9]{24})$/)
    if(!pick)return reply(400,{error:'Ajuste no válido.'})
    const [,kind,id]=pick
    if(kind==='audio')discard()
    if(id==='off')send('SET '+kind+' off')
    else{
      const item=available[kind].find(d=>d.id===id)
      if(!item)return reply(409,{error:'La entrada se desconectó. Actualiza la lista.'})
      send('SET '+kind+' '+item.slot+' '+item.label)
    }
    return reply(202,{})
  }
  return {snapshot,receive,handle,close:()=>{discard();clearTimeout(expiry)}}
}
module.exports={devices}
