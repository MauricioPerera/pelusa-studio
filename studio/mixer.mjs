import {check,isPose} from './format.mjs'

// One owner per channel. Old panels send a bare array. A modern sender takes
// precedence over them without silencing a separate camera-only panel.
export function createMixer(){
  const sources=new Map()
  let sequence=0
  function receive(body,now){
    const legacy=Array.isArray(body)
    const id=legacy?'legacy':body?.id
    const data=legacy?body:body?.data
    check(legacy||(typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id)&&typeof body.audio==='boolean'),'Panel incorrecto.')
    check(isPose(data),'Movimiento incorrecto.')
    const source=sources.get(id)||{}
    const audio=legacy?(!!data[0]||data[1]!==1):body.audio
    source.audio=audio?(source.audio||(legacy?1:2+sequence++)):0
    source.camera=data[2]?(source.camera||(legacy?1:2+sequence++)):0
    source.seen=now
    source.data=data
    if(source.audio||source.camera)sources.set(id,source)
    else sources.delete(id)
    if(sources.size>16)sources.delete(sources.keys().next().value)
  }
  function view(now){
    let mic,cam
    for(const [id,s] of sources){
      if(now-s.seen>1800){sources.delete(id);continue}
      if(s.audio>(mic?.audio||0))mic=s
      if(s.camera>(cam?.camera||0))cam=s
    }
    const state=mic||cam?[mic?.data[0]||0,mic?.data[1]||1,...(cam?cam.data.slice(2):[0,0,0,0,0,0,0])]:null
    return {state,legacy:sources.has('legacy'),controllers:sources.size}
  }
  return {view,receive}
}
