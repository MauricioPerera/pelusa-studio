import {$,all,paintIcons,showHelp,store,toast,notice} from './ui.mjs'
import {createActor} from './rig.mjs'
import {deviceSelectors} from './devices.mjs'
import {setupCharacters} from './characters.mjs'
import {output} from './output.mjs'
import {setupVoice} from './voice.mjs'
import {setupCamera} from './camera.mjs'

paintIcons()
const actor=createActor($('#actor'))
const devices=deviceSelectors()
let voiceKey='',manual='',motion=0,face=null,voiceOn=false
const keys=all('[data-key]')
const sender=output(actor,()=>({face,key:manual||voiceKey,scale:1+motion*.023,running:!!(face||voiceOn||manual),audio:!!(voiceOn||manual)}))
let displayed=''
function refresh(){
  const key=manual||voiceKey
  if(displayed!==key){
    displayed=key
    keys.forEach(b=>b.classList.toggle('on',b.dataset.key===key))
  }
  sender.refresh()
}
const voice=setupVoice(devices,actor,(v,active)=>{
  voiceOn=active
  voiceKey=v.key
  motion=v.motion
  refresh()
})
setupCamera(devices,f=>{face=f;refresh()},()=>manual||voiceKey)
const characters=setupCharacters(actor,()=>{voice.refresh();refresh()})
characters.refresh()
function selectPage(){
  const target=location.hash.slice(1)
  const page=['estudio','voz','personajes'].includes(target)?target:'estudio'
  if(voice.recording&&page!=='voz'){
    toast('Termina o cancela la toma para cambiar de sección.')
    location.replace('#voz')
    return
  }
  all('nav a').forEach(a=>a.hash==='#'+page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
  $('#work').hidden=page==='voz'
  $('#devices').hidden=page!=='estudio'
  $('#characters').hidden=page!=='personajes'
  $('#voice').hidden=page!=='voz'
  $('#chooseCharacter').title=page==='personajes'?'Volver al estudio':'Cambiar personaje'
  if(page==='voz')voice.refresh()
  window.scrollTo(0,0)
}
window.addEventListener('hashchange',selectPage)
selectPage()
$('#toStudio').onclick=()=>location.hash='estudio'
$('#chooseCharacter').onclick=()=>location.hash=$('#characters').hidden?'personajes':'estudio'
for(const b of all('[data-help]'))b.onclick=()=>showHelp(b.dataset.help)
function background(id){
  $('#stage').dataset.bg=id
  all('.palette button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.bg===id))
  store.set('background',id)
}
all('.palette button').forEach(b=>b.onclick=()=>background(b.dataset.bg))
background(store.get('background','studio'))
$('#fullscreen').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await $('#stage').requestFullscreen()
  }catch{toast('El navegador no permite pantalla completa.')}
}
function press(k){manual=k;refresh()}
for(const b of keys){
  b.title='Mantén pulsada la tecla '+b.dataset.key.toUpperCase()
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.key)}
  b.onlostpointercapture=()=>press('')
  b.onclick=e=>{if(e.detail===0){press(b.dataset.key);setTimeout(()=>press(''),350)}}
}
$('#blink').onclick=sender.blink
function key(e){
  if(e.code==='Space')return 'a'
  return /^[aeiou]$/i.test(e.key)?e.key.toLowerCase():''
}
window.addEventListener('keydown',e=>{
  if(!key(e)||e.ctrlKey||e.altKey||e.metaKey||e.repeat||$('#work').hidden||$('dialog[open]'))return
  if(e.target.closest('input,textarea,select')||(e.code==='Space'&&e.target.closest('button,a')))return
  e.preventDefault()
  press(key(e))
})
window.addEventListener('keyup',e=>{if(key(e)===manual&&manual)press('')})
window.addEventListener('blur',()=>press(''))
if(!navigator.mediaDevices)notice('Falta acceso a los dispositivos. Abre la URL local desde Chrome o Edge.')
