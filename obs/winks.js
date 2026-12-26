'use strict'

// Raw closure is measured by the face worker before either sensitivity is
// applied. We only need a short continuous hold and a return to open eyes.
function winkTest(side,start){
  const eye=side==='left'?'rawLeft':'rawRight'
  const other=side==='left'?'rawRight':'rawLeft'
  const label=side==='left'?'izquierdo':'derecho'
  const result={side,label,phase:'open',progress:0,reason:''}
  let since=start,last=start,first,frame,rest,opposite,reference,level
  let samples=[]
  const mid=(items,key,frac=.5)=>{
    const list=items.map(item=>item[key]).sort((a,b)=>a-b)
    return list[Math.floor((list.length-1)*frac)]
  }
  function reset(reason){
    samples=[]
    result.progress=0
    result.reason=reason
    return result
  }
  function fail(reason){
    result.phase='error'
    return reset(reason)
  }
  function step(phase,now){
    since=now
    result.phase=phase
    return reset('')
  }
  function hold(p,now,ms,count){
    if(!samples.length)first=now
    samples.push(p)
    const progress=Math.min((now-first)/ms,samples.length/count)
    result.progress=Math.min(100,Math.floor(100*progress))
    result.reason=''
    return progress>=1
  }
  function update(p,now){
    if(result.phase==='result'||result.phase==='error')return result
    if(now-since>(result.phase==='close'?10000:6500)){
      if(result.phase==='close')return fail('No se distinguió el guiño. Cierra solo tu ojo '+label+'.')
      return fail('Mira al frente con los dos ojos abiertos e inténtalo otra vez.')
    }
    if(now-last>650&&result.phase!=='open')return fail('Se perdió la señal. Repite la prueba mirando al frente.')
    if(!p||p.status!=='found'||!Number.isSafeInteger(p.frame)||
       ![p.rawLeft,p.rawRight].every(n=>Number.isInteger(n)&&n>=0&&n<=100))
      return reset('Busca buena luz y mira al frente.')
    // A cached meter sample must never count as several observations.
    if(frame===p.frame)return result
    if(frame!==undefined&&p.frame<frame)return fail('La cámara se reinició. Vuelve a intentarlo.')
    frame=p.frame
    if(now-last>340)reset('')
    last=now
    const value=p[eye],partner=p[other]
    if(result.phase==='open'){
      if(Math.max(value,partner)>20)return reset('Abre los dos ojos y mira al frente.')
      if(!hold(p,now,850,7))return result
      rest=mid(samples,eye,.85)
      opposite=mid(samples,other,.85)
      reference=['roll','yaw','pitch'].map(k=>mid(samples,k))
      return step('close',now)
    }
    if(['roll','yaw','pitch'].some((k,i)=>Math.abs(p[k]-reference[i])>9))
      return reset('Vuelve al centro y mantén la cabeza quieta.')
    if(result.phase==='close'){
      if(partner>Math.max(17,opposite+10))return reset('Deja abierto el otro ojo.')
      if(value<Math.max(21,rest+15,partner+12))return reset('')
      if(!hold(p,now,620,6))return result
      // Place the filter's ~40 % activation between rest and a conservative
      // estimate of sustained closure. Keep headroom for normal eye movement.
      const closed=mid(samples,eye,.25)
      const factor=Math.min(2.5,80/(rest+closed),24/Math.max(1,rest))
      level=Math.max(60,5*Math.round(20*factor))
      if(closed*level<4800||rest*level>2500)
        return fail('El cambio fue muy pequeño. Repite el guiño con luz frontal.')
      return step('release',now)
    }
    if(value>Math.max(12,rest+6)||partner>Math.max(15,opposite+6))return reset('')
    if(hold(p,now,360,4)){
      result.phase='result'
      result.level=level
      samples=[]
    }
    return result
  }
  return {result,update}
}

if(typeof module!=='undefined')module.exports={winkTest}
