'use strict'

// Shared by the dock, the private capture page and the local controller.
// Calibrations are percentages. No facial geometry is kept in a profile.
;(()=>{
  const gestures={
    smile:['Sonrisa','Sonríe como lo harías en directo.',16,74,13],
    jaw:['Abrir la boca','Abre la boca sin hablar.',9,52,10],
    pucker:['Beso','Frunce los labios como para dar un beso.',29,80,14],
    browdown:['Fruncir el ceño','Junta las cejas y bájalas ligeramente.',23,70,10],
    browleft:['Ceja izquierda','Levanta la ceja izquierda.',24,67,9],
    browright:['Ceja derecha','Levanta la ceja derecha.',24,67,9],
    puff:['Inflar las mejillas','Infla las mejillas con la boca cerrada.',25,72,12],
    sad:['Boca triste','Baja las comisuras de los labios.',19,63,10],
    tongue:['Sacar la lengua · Experimental','Saca la lengua hacia abajo, con luz frontal.',32,80,22]
  }
  const names=Object.keys(gestures)
  const unit=n=>Math.min(1,Math.max(0,n))
  const smooth=n=>n*n*(3-2*n)
  function defaults(name){
    return {name,gain:name==='tongue'?0:100,rest:0,peak:0,assist:0}
  }
  function setting(list,name){
    return list?.find(p=>p.name===name)??defaults(name)
  }
  function valid({name,gain,rest,peak,assist}){
    return names.includes(name)&&[gain,rest,peak,assist].every(Number.isInteger)&&
      gain>=0&&gain<=200&&gain%5===0&&rest>=0&&peak<=100&&
      ((rest===0&&peak===0)||peak-rest>=gestures[name][4])&&
      (assist===0||(assist===1&&['browleft','browright'].includes(name)))
  }
  function encode(p){return [p.name,p.gain,p.rest,p.peak,p.assist].join('/')}
  function decode(code){
    const [name,gain,rest,peak,assist]=code.split('/')
    return {name,gain:+gain,rest:+rest,peak:+peak,assist:+assist}
  }
  function response(p,signal){
    const spec=gestures[p.name],range=p.peak-p.rest
    const floor=range?p.rest+Math.max(2,range*.14):spec[2]
    const peak=p.peak||spec[3]
    return smooth(unit((signal-floor)*p.gain/(100*(peak-floor))))
  }
  function mixer(){
    let profile={},state={},last=0,lastVoice=-Infinity
    function configure(items){
      profile=Object.fromEntries(names.map(k=>[k,setting(items,k)]))
    }
    function update(raw,now,voice){
      if(voice)lastVoice=now
      const speaking=now-lastVoice<135
      // Process the native vowel on every audio tick. The webcam can shape
      // its expression but can never replace the phoneme during speech.
      const dt=Math.max(0,Math.min(200,now-last))
      last=now
      if(!raw){state={};return {}}
      const next={}
      for(const name of names){
        const p=profile[name],level=response(p,raw[name]||0)
        const previous=state[name]||0
        const rate=level>previous?(name==='tongue'?145:62):97
        const value=p.gain?previous+(level-previous)*(1-Math.exp(-dt/rate)):0
        next[name]=value<.015?0:value
      }
      state=next
      const out={...next}
      if(speaking){out.jaw=0;out.tongue=0;out.pucker*=.26;out.puff*=.2}
      else if(out.tongue<.45)out.tongue=0
      const joy=out.smile
      out.smile=Math.max(0,joy-out.sad*.75)
      out.sad=Math.max(0,out.sad-joy*.75)
      for(const [key,other,side] of [['browleft','browright','left'],['browright','browleft','right']]){
        if(profile[key].assist){
          const isolated=unit((out[key]-.38)/.46)*unit((out[key]-out[other]-.08)/.34)
          out[side]=smooth(isolated)
        }
      }
      return out
    }
    configure([])
    return {configure,update}
  }

  function guide(name,start){
    const delta=gestures[name][4],r={phase:'rest',progress:0,hint:''}
    let since=start,last=start,frame,first,values=[],rest,peak
    const quantile=fraction=>values.slice().sort((a,b)=>a-b)[Math.floor((values.length-1)*fraction)]
    function clear(hint=''){
      values=[]
      r.hint=hint
      r.progress=0
      return r
    }
    function fail(text){r.phase='error';return clear(text)}
    function step(phase,now){since=now;r.phase=phase;return clear()}
    function hold(v,now,ms,count){
      if(!values.length)first=now
      values.push(v)
      r.hint=''
      r.progress=Math.min(100,Math.floor(100*Math.min((now-first)/ms,values.length/count)))
      return r.progress===100
    }
    function update(p,now){
      if(r.phase==='result'||r.phase==='error')return r
      if(now-since>(r.phase==='pose'?12000:8000))
        return fail(r.phase==='pose'?'Señal insuficiente. Repite el gesto con buena luz.':'No hubo una referencia estable. Mira al frente.')
      if(now-last>800&&r.phase!=='rest')return fail('Se perdió el rostro. Repite la prueba.')
      const value=p?.signals?.[name]
      if(!p||p.status!=='found'||!Number.isSafeInteger(p.frame)||!Number.isInteger(value)||value<0||value>100)
        return clear('Mira a la cámara con buena luz.')
      if(frame===p.frame)return r
      if(frame!==undefined&&p.frame<frame)return fail('La cámara se reinició. Repite la prueba.')
      if(now-last>375)clear()
      last=now
      frame=p.frame
      if(p.talk&&['smile','jaw','pucker','puff','sad','tongue'].includes(name))
        return clear('Haz el gesto en silencio un momento.')
      if(r.phase==='rest'){
        if(now-since<420)return r
        if(!hold(value,now,950,8))return r
        rest=quantile(.85)
        if(rest>100-delta||rest-quantile(.15)>16)return clear('Relaja el rostro y mantente quieto.')
        return step('pose',now)
      }
      if(r.phase==='pose'){
        if(value<rest+delta)return clear()
        if(!hold(value,now,650,6))return r
        peak=quantile(.60)
        return step('release',now)
      }
      if(value>rest+Math.max(4,.30*(peak-rest)))return clear()
      if(hold(value,now,350,4)){
        values=[]
        Object.assign(r,{phase:'result',rest,peak})
      }
      return r
    }
    return {result:r,update}
  }
  const api={gestures,names,defaults,setting,valid,encode,decode,response,mixer,guide}
  if(typeof module!=='undefined')module.exports=api
  else globalThis.PelusaExpressions=api
})()
