import {DEFAULTS,ENGINE,RANGES,validateProfile} from './dsp.mjs'
import {$,store,fillRange,download,toast} from './ui.mjs'
import {validateName,check} from './format.mjs'

const controls={
  threshold:['Umbral de voz','dB','Con un valor más bajo, la boca responde a voces más suaves.'],
  gain:['Ganancia de análisis','dB','Ajusta el nivel que usa el detector. El WAV original se conserva.'],
  hold:['Tiempo de cierre','ms','Mantiene la boca abierta durante pausas breves.'],
  stable:['Cambio de vocal','ms','Espera antes de pasar de una forma de boca a otra.'],
  smoothing:['Suavizado','%','Reduce el temblor entre vocales.'],
  hysteresis:['Margen de cierre','dB','Baja el umbral al hablar para evitar cortes.']
}
export function setupProfiles(devices,onChange){
  const initial=validateProfile({engine:ENGINE,name:'Pelusa',model:profile,settings:DEFAULTS})
  const data=store.get('profiles',{})
  const entries=new Map()
  entries.set('default',{p:initial,baseline:{...DEFAULTS}})
  for(const [id,entry] of Object.entries(data.entries||{})){
    try{
      const p=validateProfile(entry.p)
      if(id==='default')p.model=initial.model
      entries.set(id,{p,baseline:validateProfile({...p,settings:entry.baseline}).settings})
    }catch{/* Ignore incomplete settings from earlier versions. */}
  }
  const assignment=new Map(Object.entries(data.assignment||{}))
  const levels=new Map()
  const valid=t=>Number.isInteger(t)&&t>=-76&&t<=-8
  for(const [key,value] of Object.entries(data.levels||{})){
    if(valid(value?.threshold))levels.set(key,{threshold:value.threshold,
      calibrated:valid(value.calibrated)?value.calibrated:null})
  }
  const input=()=>devices.id('audio')||'system'
  const selected=()=>entries.has(assignment.get(input()))?assignment.get(input()):'default'
  let active=selected(),pending=null
  // Two microphones may share a vowel model without sharing a noise gate.
  const slot=()=>JSON.stringify([input(),active])
  const current=()=>{
    const p=entries.get(active).p
    const threshold=levels.get(slot())?.threshold??p.settings.threshold
    return {...p,settings:{...p.settings,threshold}}
  }
  const ui=$('#profileName')
  function save(){
    assignment.set(input(),active)
    store.set('profiles',{entries:Object.fromEntries(entries),assignment:Object.fromEntries(assignment),levels:Object.fromEntries(levels)})
  }
  function display(){
    const p=current()
    ui.replaceChildren(...[...entries].map(([id,{p}])=>new Option(p.name,id)))
    ui.value=active
    $('#footerProfile').textContent='Voz · '+p.name
    for(const [key,value] of Object.entries(p.settings)){
      const range=$('#s-'+key)
      range.value=value
      fillRange(range)
      $('#value-'+key).textContent=value+' '+controls[key][1]
    }
    const sensitivity=$('#sensitivity')
    sensitivity.value=-p.settings.threshold
    fillRange(sensitivity)
    $('#sensitivityValue').textContent=p.settings.threshold+' dB'
    for(const g of document.querySelectorAll('.gate'))g.style.left=((p.settings.threshold+80)/80*100)+'%'
    onChange(p)
  }
  function update(key,value,calibrated=false){
    if(key==='threshold'){
      if(!valid(value))return
      levels.set(slot(),{threshold:value,calibrated:calibrated?value:levels.get(slot())?.calibrated??null})
    }else entries.get(active).p.settings[key]=value
    display()
    save()
  }
  for(const [key,[label,unit,desc]] of Object.entries(controls)){
    const [min,max,step]=RANGES[key]
    const control=document.createElement('div')
    control.className='control'
    control.innerHTML='<div class="row between"><label for="s-'+key+'">'+label+'</label><output id="value-'+key+'"></output></div><input type="range" id="s-'+key+'" min="'+min+'" max="'+max+'" step="'+step+'"><small>'+desc+'</small>'
    control.querySelector('input').oninput=e=>update(key,e.target.valueAsNumber)
    $('#settings').append(control)
  }
  $('#sensitivity').oninput=e=>update('threshold',-e.target.valueAsNumber)
  ui.onchange=()=>{active=ui.value;display();save()}
  $('#resetSettings').onclick=()=>{
    const entry=entries.get(active)
    entry.p.settings={...entry.baseline,threshold:entry.p.settings.threshold}
    update('threshold',entry.baseline.threshold)
    toast('Ajustes originales del perfil restaurados.')
  }
  function unique(name){
    const names=[...entries.values()].map(e=>e.p.name)
    for(let i=1;;i++){
      const candidate=i===1?name:name.slice(0,40)+' '+i
      if(!names.includes(candidate))return candidate
    }
  }
  function add(p){
    active=crypto.randomUUID()
    entries.set(active,{p:validateProfile(p),baseline:{...p.settings}})
    display();save()
    toast('Perfil activado · '+current().name)
  }
  function nameProfile(p,proposedName){
    pending=structuredClone(p)
    $('#newName').value=unique(proposedName)
    $('#nameError').textContent=''
    $('#saveName').showModal()
    $('#newName').select()
  }
  $('#saveAs').onclick=()=>nameProfile(current(),'Mi voz')
  $('#cancelName').onclick=()=>$('#saveName').close()
  $('#nameForm').onsubmit=e=>{
    e.preventDefault()
    try{
      const name=validateName($('#newName').value)
      check(unique(name)===name,'Ya existe un perfil con ese nombre.')
      add({...pending,name})
      $('#saveName').close()
    }catch(e){$('#nameError').textContent=e.message}
  }
  $('#exportProfile').onclick=()=>download(new Blob([JSON.stringify(current(),null,2)+'\n'],{type:'application/json'}),current().name+'.voz.json')
  $('#importProfile').onclick=()=>$('#profileFile').click()
  $('#profileFile').onchange=async e=>{
    const file=e.target.files[0]
    e.target.value=''
    if(!file)return
    try{
      check(file.size<65536,'El perfil supera el límite de 64 KiB.')
      const p=validateProfile(JSON.parse(await file.text()))
      add({...p,name:unique(p.name)})
    }catch(e){toast(e instanceof SyntaxError?'El archivo no contiene un perfil JSON válido.':e.message)}
  }
  display()
  return {current,apply:p=>nameProfile(p,'Mi voz'),deviceChanged(){active=selected();display()},
    lastCalibration:()=>levels.get(slot())?.calibrated,calibrate:value=>update('threshold',value,true)}
}
