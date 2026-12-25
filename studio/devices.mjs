import {$,all,store,toast} from './ui.mjs'
export function deviceSelectors(){
  const groups={audio:[$('#device'),$('#guideDevice')],video:[$('#camDevice')]}
  const choices={audio:store.get('audio',localStorage.getItem('pelusaInput')||''),video:store.get('video','')}
  const listeners={}
  const labels={audio:'Micrófono',video:'Cámara'}
  let revision=0
  async function refresh(){
    if(!navigator.mediaDevices?.enumerateDevices)return
    const id=++revision
    let list
    try{list=await navigator.mediaDevices.enumerateDevices()}catch{return}
    if(id!==revision)return
    for(const kind of Object.keys(groups)){
      const options=list.filter(d=>d.kind===kind+'input' && d.deviceId && d.deviceId!=='default')
      const value=choices[kind]
      const anyNamed=options.some(d=>d.label)
      for(const selector of groups[kind]){
        selector.replaceChildren(new Option('Predeterminad'+(kind==='audio'?'o':'a')+' del sistema',''))
        options.forEach((item,i)=>selector.add(new Option(item.label||labels[kind]+' '+(i+1),item.deviceId)))
        if(value&&!options.some(d=>d.deviceId===value)){
          selector.add(new Option(anyNamed?'Selección no disponible':labels[kind]+' guardad'+(kind==='audio'?'o':'a'),value))
        }
        selector.value=value
        selector.title=selector.selectedOptions[0].text
      }
    }
  }
  for(const [kind,group] of Object.entries(groups)){
    for(const selector of group){
      selector.addEventListener('change',()=>{
        choices[kind]=selector.value
        store.set(kind,selector.value)
        for(const el of group){
          el.value=selector.value
          el.title=el.selectedOptions[0].text
        }
        listeners[kind]?.(selector.value)
      })
    }
  }
  for(const button of all('[data-refresh]'))button.onclick=async()=>{
    await refresh()
    toast(groups[button.dataset.refresh][0].length<2?'Activa el dispositivo para autorizar la lista de entradas.':'Lista actualizada.')
  }
  navigator.mediaDevices?.addEventListener('devicechange',refresh)
  refresh()
  return {
    refresh,
    constraints(kind){return choices[kind]?{deviceId:{exact:choices[kind]}}:{}},
    id(kind){return choices[kind]},
    change(kind,handler){listeners[kind]=handler},
    disable(kind,flag){groups[kind].forEach(d=>d.disabled=flag)}
  }
}
export function deviceMessage(error,kind){
  const name=kind==='video'?'la cámara':'el micrófono'
  if(error.name==='NotAllowedError')return 'Permite '+name+' en el navegador y vuelve a intentarlo.'
  if(error.name==='OverconstrainedError'||error.name==='NotFoundError')return 'La entrada no está disponible. Elige otra o usa la predeterminada.'
  if(error.name==='NotReadableError')return 'No se pudo abrir '+name+'. Comprueba si otra aplicación lo está usando.'
  return 'No se pudo iniciar '+name+'. Abre Pelusa Studio en Chrome o Edge.'
}
