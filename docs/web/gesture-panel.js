import {defaults,gestures,guide,mixer,names} from './expression-core.js?v=4'

const $=id=>document.getElementById(id)
const choices=[
  ['smile','Sonrisa'],['jaw','Boca abierta'],['pucker','Beso'],
  ['browleft','Ceja izquierda'],['puff','Mejillas'],['browright','Ceja derecha'],
  ['browdown','Ceño'],['sad','Boca triste'],['tongue','Lengua']
]
const motion=[['head','head-gain'],['eyeLeft','left-gain'],['eyeRight','right-gain']]
const profile=()=>({head:100,eyeLeft:100,eyeRight:100,items:names.map(defaults)})

// Only draw the art already loaded for the demo. Thumbnails don't open a
// stream, load a model, or depend on the visitor's camera or preferences.
function portraits(cast,render,choose){
  const surface=document.createElement('canvas')
  surface.width=surface.height=220
  for(const [i,[name,label]] of choices.entries()){
    const button=document.createElement('button')
    const {rig}=cast[i%2]
    render(surface,rig,'',{expressions:{[name]:1}})
    const image=new Image(220,220)
    image.src=surface.toDataURL('image/webp',.91)
    image.alt=''
    const caption=document.createElement('span')
    caption.textContent=label
    button.append(image,caption)
    button.type='button'
    button.dataset.gesture=name
    button.setAttribute('aria-label','Probar '+gestures[name][0].toLowerCase()+' en la demo')
    button.onclick=()=>choose(name,true)
    $('gesture-grid').append(button)
  }
}

export function gesturePanel(cast,render,play,clearAction){
  const panel=$('gesture-panel'),open=$('open-gestures'),back=$('close-gestures')
  const choice=$('gesture-choice'),level=$('gesture-level'),assist=$('gesture-assist')
  const start=$('gesture-calibrate'),again=$('guide-repeat'),apply=$('guide-apply')
  const meter=$('gesture-signal'),playButton=$('gesture-try'),hint=$('gesture-hint')
  const profiles=new Map()
  let current=profile(),animation=mixer(),control=null,run=null,lastSignal,found=false
  for(const [name] of choices)choice.add(new Option(gestures[name][0],name))
  const entry=()=>current.items.find(p=>p.name===choice.value)
  const closed=()=>panel.hidden
  function tune(){
    const {head,eyeLeft,eyeRight,items}=current
    animation.configure(items)
    const tongue=items.find(p=>p.name==='tongue').gain>0||(!closed()&&choice.value==='tongue')
    control?.tune({head,eyeLeft,eyeRight,expressions:true,tongue})
  }
  function describe(){
    const p=entry()
    const intro=!control?'Activa la cámara para calibrar.':!found?'Mira de frente a la cámara.':
      !p.gain?'Gesto desactivado.':p.peak?'Calibrado para esta cámara.':'Haz el gesto para ver la señal.'
    const msg=p.name==='tongue'?'Experimental. Usa luz frontal. '+intro:intro
    if(hint.textContent!==msg)hint.textContent=msg
  }
  function sync(){
    const p=entry()
    for(const [key,id] of motion){
      $(id).value=current[key]
      document.querySelector('output[for="'+id+'"]').textContent=current[key]+' %'
    }
    level.value=p.gain
    level.setAttribute('aria-valuetext',p.gain+' %')
    document.querySelector('output[for="gesture-level"]').textContent=p.gain+' %'
    $('gesture-link').hidden=!['browleft','browright'].includes(p.name)
    $('gesture-link').lastElementChild.textContent='Guiñar el ojo '+(p.name==='browleft'?'izquierdo':'derecho')+' al levantar solo esta ceja'
    assist.checked=!!p.assist
    const marker=meter.querySelector('b')
    marker.hidden=!p.gain||!!run
    marker.style.left=(p.peak?p.rest+Math.max(2,(p.peak-p.rest)*.14):gestures[p.name][2])+'%'
    lastSignal=null
    meter.hidden=!control
    start.disabled=!control
    choice.disabled=playButton.disabled=!!run
    $('gesture-options').hidden=!!run
    $('gesture-guide').hidden=!run
    describe()
    tune()
  }
  function announce(text){
    $('feedback').textContent=text
  }
  function cancel(){
    if(!run)return
    run=null
    sync()
    announce('Prueba cancelada. Se mantuvo el ajuste anterior.')
  }
  function close(){
    cancel()
    if(closed())return
    panel.hidden=true
    open.parentElement.hidden=false
    open.setAttribute('aria-expanded','false')
    tune()
  }
  function preview(){
    announce('Vista previa de '+gestures[choice.value][0].toLowerCase())
    play()
  }
  function choose(name,showPreview){
    cancel()
    if(!$('options').hidden)$('settings').click()
    choice.value=name
    open.parentElement.hidden=true
    panel.hidden=false
    open.setAttribute('aria-expanded','true')
    sync()
    choice.focus({preventScroll:true})
    $('demo').scrollIntoView({block:'center',behavior:'instant'})
    if(showPreview)preview()
  }
  function guideDisplay(r){
    const {phase,hint,rest,peak,progress}=r
    const result=phase==='result',done=result||phase==='error'
    const title={rest:'1 de 3 · Relaja el rostro',pose:'2 de 3 · Haz el gesto',
      release:'3 de 3 · Vuelve al reposo',result:'Gesto medido',error:'Prueba incompleta'}[phase]
    const help=hint||{rest:'Mira al frente sin hablar.',pose:gestures[choice.value][1]+' Mantén el gesto.',
      release:'Relaja el rostro de nuevo.',result:'Reposo '+rest+' % · Gesto '+peak+' %. Aplica el nuevo recorrido al 100 %.'}[phase]
    if($('guide-title').textContent!==title)$('guide-title').textContent=title
    if($('guide-hint').textContent!==help)$('guide-hint').textContent=help
    $('guide-progress').hidden=done
    $('guide-progress').value=progress
    apply.hidden=!result
    again.hidden=!done
  }
  function begin(){
    if(!control||closed())return
    clearAction()
    run=guide(choice.value,performance.now())
    sync()
    guideDisplay(run.result)
    $('guide-cancel').focus({preventScroll:true})
  }
  function goBack(){
    if(run){cancel();start.focus({preventScroll:true})}
    else{close();open.focus({preventScroll:true})}
  }
  for(const [key,id] of motion)$(id).oninput=()=>{
    current[key]=$(id).valueAsNumber
    sync()
  }
  open.disabled=false
  open.onclick=()=>choose(choice.value,true)
  back.onclick=goBack
  choice.onchange=()=>{sync();preview()}
  playButton.onclick=preview
  level.oninput=()=>{entry().gain=level.valueAsNumber;sync()}
  assist.onchange=()=>{entry().assist=Number(assist.checked);sync();preview()}
  $('gesture-reset').onclick=()=>{
    Object.assign(entry(),defaults(choice.value))
    sync()
    announce('Se restableció este gesto.')
  }
  start.onclick=again.onclick=begin
  $('guide-cancel').onclick=goBack
  apply.onclick=()=>{
    if(!control||run?.result.phase!=='result')return
    const {rest,peak}=run.result
    Object.assign(entry(),{rest,peak,gain:100})
    run=null
    sync()
    start.focus({preventScroll:true})
    announce('Calibración aplicada para esta cámara.')
  }
  $('demo').addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!closed()){e.preventDefault();goBack()}
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  window.addEventListener('pagehide',cancel)
  sync()

  function attach(id,camera){
    // Device identifiers and adjustments live only in this page's memory.
    if(!profiles.has(id))profiles.set(id,profiles.size?profile():current)
    current=profiles.get(id)
    control=camera
    animation=mixer()
    sync()
  }
  function detach(){
    run=control=null
    found=false
    sync()
  }
  function sample({voice,video},now,amount){
    const raw=video?.pose&&video.faceState==='found'?video.expressions:null
    const levels=animation.update(raw,now,voice?.key)
    if(found!==!!raw){found=!!raw;describe()}
    if(!closed()&&control){
      const value=raw?.[choice.value]
      if(value!==lastSignal){
        lastSignal=value
        meter.querySelector('i').style.transform='scaleX('+(value||0)/100+')'
        $('gesture-value').textContent=value==null?'—':value+' %'
      }
      if(run)guideDisplay(run.update({status:video?.faceState,frame:video?.faceFrame,
        talk:!!voice?.key,signals:raw},now))
    }
    if(amount){
      const {name,assist}=entry()
      const pose={[name]:amount}
      if(assist)pose[name==='browleft'?'left':'right']=amount
      return pose
    }
    return raw?levels:null
  }
  function navigate(){
    portraits(cast,render,choose)
    $('expresiones').hidden=false
    document.querySelector('.gesture-link').hidden=false
    document.querySelector('.try-gestures').onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey)return
      e.preventDefault()
      choose('smile',true)
    }
    if(location.hash==='#expresiones')$('expresiones').scrollIntoView({behavior:'instant'})
  }
  return {attach,detach,sample,cancel,close,navigate}
}
