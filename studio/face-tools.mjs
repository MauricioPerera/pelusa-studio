import {$,all,fillRange,store} from './ui.mjs'
import {clamp} from './format.mjs'
import {defaults,gestures,guide,mixer,names} from '../docs/web/expression-core.js'
import {readExpressionSignals} from '../docs/web/expression-signal.js'

function savedGesture(items,name){
  const p=Array.isArray(items)&&items.find(p=>p?.name===name)
  if(!p||![p.gain,p.rest,p.peak].every(Number.isInteger)||p.gain<0||p.gain>200||
     p.rest<0||p.peak>100||((p.rest||p.peak)&&p.peak-p.rest<gestures[name][4]))return defaults(name)
  return {name,gain:p.gain,rest:p.rest,peak:p.peak,
    assist:Number(p.assist===1&&['browleft','browright'].includes(name))}
}

// Keep the camera reference in memory and store only the configuration.
// Migrate the former shared eyelid control on the original camera.
export function faceTools(device,change,stop,preview){
  const dialog=$('#motionDialog'),choice=$('#expressionChoice'),gain=$('#expressionGain')
  const assist=$('#assistedWink'),hint=$('#expressionHint'),start=$('#expressionCalibrate')
  const apply=$('#faceApply'),repeat=$('#faceRepeat'),cancel=$('#faceCancel')
  const ranges=[['head','head'],['eyeLeft','eye'],['eyeRight','eyeRight']]
  const eyes=all('[data-eye]'),tabs=all('.motionTabs button')
  const options={}
  let id,items,mix,current='movement',run=null,found=false,frame=0
  const entry=()=>items.find(p=>p.name===choice.value)
  for(const n of names)choice.add(new Option(gestures[n][0],n))
  const key=()=> 'camera-settings:'+(id||'system')
  function load(next){
    const previous=id===undefined?store.get('movement',{}):{}
    id=next
    const data=store.get(key(),previous)||{}
    const percent=(value,min,max)=>Number.isFinite(value)?clamp(Math.round(value*20)*5,min,max):100
    Object.assign(options,{head:percent(data.head,0,160),
      eyeLeft:percent(data.eyeLeft??data.eyes,60,250),eyeRight:percent(data.eyeRight??data.eyes,60,250),
      mirror:data.mirror!==false,hands:data.hands!==false})
    items=names.map(n=>savedGesture(data.items,n))
    mix=mixer()
    mix.configure(items)
    if(previous?.eyes&&store.get(key())==null)save()
    found=false
    frame=0
    run=null
    sync()
  }
  function save(){
    store.set(key(),{head:options.head/100,eyeLeft:options.eyeLeft/100,eyeRight:options.eyeRight/100,
      hands:options.hands,mirror:options.mirror,items})
  }
  function update(){
    save()
    sync()
    change()
  }
  function describe(){
    const p=entry()
    const text=(!found?'Activa la cámara y mira de frente.':!p.gain?'Desactivado. Calibra o sube la sensibilidad.':
      p.peak?'Calibrado para esta cámara.':gestures[p.name][1])
    hint.textContent=(p.name==='tongue'?'Experimental. Usa luz frontal. ':'')+text
    start.disabled=!found
    eyes.forEach(b=>b.disabled=!found)
  }
  function sync(){
    for(const [key,prefix] of ranges){
      const input=$('#'+prefix+'Amount')
      input.value=options[key]
      $('#'+prefix+'Value').textContent=input.value+' %'
      fillRange(input)
    }
    $('#handsEnabled').setAttribute('aria-checked',options.hands)
    $('#mirrorEnabled').setAttribute('aria-checked',options.mirror)
    for(const tab of tabs){
      const selected=tab.id===current+'Tab'
      tab.setAttribute('aria-pressed',selected)
      tab.disabled=!!run
      $('#'+tab.getAttribute('aria-controls')).hidden=!selected||!!run
    }
    $('#faceGuide').hidden=!run
    all('[data-motion]').forEach(b=>b.disabled=!!run)
    const p=entry()
    gain.value=p.gain
    fillRange(gain)
    $('#expressionPercent').textContent=p.gain+' %'
    $('#assistedLabel').hidden=!['browleft','browright'].includes(p.name)
    $('#assistedLabel span').textContent='Guiñar el ojo '+(p.name==='browleft'?'izquierdo':'derecho')+' al levantar solo esta ceja'
    assist.checked=!!p.assist
    describe()
    if(!found)meter(null)
  }
  function meter(raw){
    const value=raw?.[choice.value]
    $('#expressionValue').textContent=value==null?'—':value+' %'
    $('#expressionMeter').style.width=(value||0)+'%'
  }
  function display(result){
    const {phase,label,reason,rest,peak,level,progress}=result
    const done=phase==='result'||phase==='error'
    const eye=!!run.side
    const title={open:'1 de 3 · Abre ambos ojos',rest:'1 de 3 · Relaja el rostro',
      close:'2 de 3 · Guiña el ojo '+label,pose:'2 de 3 · Haz el gesto',
      release:eye?'3 de 3 · Abre ambos ojos':'3 de 3 · Vuelve al reposo',
      result:'Medición lista',error:'Prueba incompleta'}[phase]
    const message=reason||result.hint||{open:'Mira al frente sin inclinar la cabeza.',rest:'Mira a la cámara sin hablar.',
      close:'Mantén el otro ojo abierto.',pose:gestures[choice.value][1]+' Mantén el gesto en silencio.',
      release:eye?'Mira al frente con los dos ojos abiertos.':'Relaja la cara de nuevo.',
      result:eye?'Sensibilidad sugerida para el ojo '+label+' · '+level+' %.':
        'Reposo '+rest+' % · Gesto '+peak+' %. El nuevo recorrido se aplicará al 100 %.'}[phase]
    if($('#faceStep').textContent!==title)$('#faceStep').textContent=title
    if($('#faceTip').textContent!==message)$('#faceTip').textContent=message
    $('#faceProgress').hidden=done
    $('#faceProgress').value=progress
    repeat.hidden=!done
    apply.hidden=phase!=='result'
  }
  function begin(side){
    stop()
    const time=performance.now()
    const test=side?window.winkTest(side,time):guide(choice.value,time)
    run={test,side}
    $('#faceName').textContent=side?'Ojo '+test.result.label:gestures[choice.value][0]
    sync()
    display(test.result)
    cancel.focus()
  }
  function finish(accept=false){
    if(!run)return
    const {test:{result},side}=run
    run=null
    if(accept&&result.phase==='result'){
      if(side)options[side==='left'?'eyeLeft':'eyeRight']=result.level
      else Object.assign(entry(),{rest:result.rest,peak:result.peak,gain:100})
      update()
    }else sync()
    if(dialog.open)(side?$('[data-eye='+side+']'):start).focus()
  }
  function selectTab(name){
    stop()
    finish()
    current=name
    sync()
  }
  function tryGesture(){
    const {name,assist}=entry()
    preview(name,assist,options.mirror,gestures[name][0])
  }
  for(const [key,prefix] of ranges){
    const input=$('#'+prefix+'Amount')
    input.oninput=()=>{options[key]=input.valueAsNumber;update()}
  }
  for(const field of ['hands','mirror'])$('#'+field+'Enabled').onclick=()=>{
    options[field]=!options[field]
    update()
  }
  $('#motionReset').onclick=()=>{
    Object.assign(options,{head:100,eyeLeft:100,eyeRight:100,hands:true,mirror:true})
    update()
  }
  choice.onchange=()=>{sync();tryGesture()}
  gain.oninput=()=>{entry().gain=gain.valueAsNumber;update()}
  assist.onchange=()=>{entry().assist=Number(assist.checked);update();tryGesture()}
  $('#expressionReset').onclick=()=>{stop();Object.assign(entry(),defaults(choice.value));update()}
  $('#expressionTry').onclick=tryGesture
  for(const tab of tabs)tab.onclick=()=>selectTab(tab===tabs[0]?'movement':'expression')
  for(const button of eyes)button.onclick=()=>begin(button.dataset.eye)
  start.onclick=()=>begin()
  repeat.onclick=()=>begin(run.side)
  cancel.onclick=()=>finish()
  apply.onclick=()=>finish(true)
  dialog.addEventListener('cancel',e=>{if(run){e.preventDefault();finish()}})
  dialog.addEventListener('close',()=>finish())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()})
  function sample(data,video,result,now,voice){
    const {pose,wink}=data
    const tongue=items.find(p=>p.name==='tongue').gain>0||(dialog.open&&current==='expression'&&choice.value==='tongue')
    const raw=pose?readExpressionSignals(result,video,tongue):null
    const levels=mix.update(raw,now,voice)
    if(found!==!!pose){found=!!pose;describe()}
    if(dialog.open&&current==='expression')meter(raw)
    frame++
    if(run)display(run.test.update({...pose,frame,status:pose?'found':'search',talk:!!voice,
      rawLeft:wink?.left,rawRight:wink?.right,signals:raw},now))
    if(!pose)return null
    const values=options.mirror?levels:{...levels,browleft:levels.browright,browright:levels.browleft}
    const close=(a,b)=>Math.max(pose[a]||0,levels[options.mirror?a:b]||0)
    return {...pose,expressions:values,left:close('left','right'),right:close('right','left')}
  }
  function lost(){
    found=false
    finish()
    mix.update(null,performance.now())
    describe()
    meter(null)
  }
  load(device)
  return {options,load,selectTab,sample,lost}
}
