// Synthetic inference, real camera stream, filters, audio worklet, UI and SSE.
const assert=require('node:assert/strict')
const path=require('node:path')
const run=require('./browser.cjs')
function simulatedFace(){
  return {detectForVideo(){
    const score=window.simulation
    if(!score)return {}
    const p=Array.from({length:478},()=>({x:.5,y:.5}))
    for(const [a,b,u,l,i,x] of [[362,263,386,374,473,.65],[33,133,159,145,468,.35]]){
      p[a].x=x-.065;p[b].x=x+.065;p[i].x=p[u].x=p[l].x=x
      p[u].y-=.017;p[l].y+=.017
    }
    // A neutral face still returns a nonempty set of blendshapes.
    const categories=Object.entries({_neutral:0,...score}).map(([categoryName,score])=>({categoryName,score}))
    return {faceLandmarks:[p],faceBlendshapes:[{categories}],
      facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]}
  }}
}
async function exercise({page:p,open,context,address,dir,packaged=false}){
  // Source checkouts may have a personal model trained with a different voice.
  if(!packaged){
    const {generic}=await import('../scripts/defaults.mjs')
    await p.route('**/profile.js',route=>route.fulfill({contentType:'text/javascript',
      body:'const profile = '+JSON.stringify(generic())}))
  }
  const overlay=await context.newPage()
  await overlay.goto(address+'/obs.html')
  await overlay.evaluate(()=>{
    window.poses=[]
    new EventSource('/events').onmessage=({data})=>{
      const pose=JSON.parse(data)
      if(pose)poses.push(pose)
      if(poses.length>900)poses.shift()
    }
  })
  await p.route('**/studio/vision.mjs',route=>route.fulfill({contentType:'text/javascript',
    body:'export const loadFace=async()=>('+simulatedFace.toString()+')();export const handDetector=()=>({start(){},stop(){},sample(){}})'}))
  await p.addInitScript(()=>{
    window.simulation={mouthSmileLeft:.06,mouthSmileRight:.06}
    window.streams=[]
    const media=navigator.mediaDevices
    const get=media.getUserMedia.bind(media)
    media.getUserMedia=async c=>{
      const stream=await get(c)
      streams.push(...stream.getTracks())
      return stream
    }
  })
  await open()
  const signal=value=>p.evaluate(x=>window.simulation=x,value)
  const text=(selector,value)=>p.waitForFunction(([s,v])=>document.querySelector(s).textContent.includes(v),[selector,value])
  const step=v=>text('#faceStep',v)
  const click=s=>p.click('#'+s)
  const key=k=>p.selectOption('#expressionChoice',k)
  const close=async()=>{await p.keyboard.press('Escape');await p.waitForSelector('#motionDialog',{state:'hidden'})}
  await click('expressionsOpen')
  await p.waitForSelector('#expressionPanel')
  const {EXPRESSION_KEYS}=await import('../studio/format.mjs')
  assert.equal(await p.locator('#expressionChoice option').count(),9)
  assert(await p.isDisabled('#expressionCalibrate'))
  for(const [index,name] of EXPRESSION_KEYS.entries()){
    await key(name)
    await click('expressionTry')
    await overlay.waitForFunction(i=>poses.at(-1)?.[24+i]===100,index)
  }
  assert.equal(await p.inputValue('#expressionGain'),'0')
  assert.equal(await p.evaluate(()=>streams.length),0)
  await key('browleft')
  await p.check('#assistedWink')
  await overlay.waitForFunction(()=>poses.at(-1)[9]>.95&&poses.at(-1)[10]===0)
  for(const width of [1366,768,390,320]){
    await p.setViewportSize({width,height:810})
    assert(await p.locator('#motionDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if([390,1366].includes(width))await p.screenshot({path:path.join(dir,'gesture-'+width+'.png')})
  }
  await p.setViewportSize({width:1366,height:820})
  await close()
  console.log('✓ Nueve expresiones por la salida local sin cámara, guiño asistido y cuatro tamaños')
  await click('camera')
  await text('#camStatus','Siguiendo')
  await click('center')
  await text('#camStatus','Cabeza centrada')
  await click('motionOpen')
  await p.click('[data-eye=left]')
  await step('2 de 3')
  await signal({eyeBlinkLeft:.51})
  await step('3 de 3')
  await signal({})
  await step('Medición lista')
  await click('faceApply')
  const left=await p.inputValue('#eyeAmount')
  assert(+left>100)
  assert.equal(await p.inputValue('#eyeRightAmount'),'100')
  await p.click('[data-eye=right]')
  await p.keyboard.press('Escape')
  assert(await p.isVisible('#movementPanel'))
  await click('expressionTab')
  await key('smile')
  await click('expressionCalibrate')
  await step('2 de 3')
  await signal({mouthSmileLeft:.64,mouthSmileRight:.64})
  await step('3 de 3')
  await signal({})
  await step('Medición lista')
  await click('faceApply')
  await text('#expressionHint','Calibrado')
  await p.fill('#expressionGain','145')
  await close()
  await signal({browOuterUpLeft:1})
  await overlay.waitForFunction(()=>poses.at(-1)[9]>.9&&poses.at(-1)[10]===0)
  await signal({browOuterUpLeft:1,browOuterUpRight:1})
  await overlay.waitForFunction(()=>poses.at(-1)[9]===0&&poses.at(-1)[29]>93)
  await p.waitForSelector('#camDevice option:nth-child(3)',{state:'attached'})
  await p.selectOption('#camDevice',{index:2})
  await text('#camStatus','Siguiendo')
  await click('motionOpen')
  assert.equal(await p.inputValue('#eyeAmount'),'100')
  await click('expressionTab')
  assert.equal(await p.inputValue('#expressionGain'),'100')
  await close()
  await p.selectOption('#camDevice','')
  await text('#camStatus','Siguiendo')
  await click('motionOpen')
  assert.equal(await p.inputValue('#eyeAmount'),left)
  await click('expressionTab')
  assert.equal(await p.inputValue('#expressionGain'),'145')
  await close()
  console.log('✓ Centrado, guía por ojo y gesto, cancelación y recuperación por cámara')
  await signal({mouthSmileLeft:.89,mouthSmileRight:.89,jawOpen:.91})
  await click('mic')
  await p.waitForSelector('#quickOpen:enabled')
  await overlay.evaluate(()=>{poses.length=0})
  await overlay.waitForFunction(()=>new Set(poses.filter(f=>f[24]>96).map(f=>f[0])).size===6)
    .catch(async error=>{
      console.log('Vocales con sonrisa',await overlay.evaluate(()=>[...new Set(poses.filter(f=>f[24]>96).map(f=>f[0]))]))
      throw error
    })
  await overlay.waitForFunction(()=>poses.at(-1)[0]!==0&&poses.at(-1)[25]===0)
  await signal(null)
  await overlay.waitForFunction(()=>poses.at(-1)[0]!==0&&poses.at(-1)[2]===0)
  await click('mic')
  await click('camera')
  await p.waitForFunction(()=>streams.every(t=>t.readyState==='ended'))
  await p.reload()
  await click('expressionsOpen')
  assert.equal(await p.inputValue('#expressionGain'),'145')
  await text('#expressionHint','Activa la cámara')
  await close()
  await overlay.close()
  console.log('✓ Sonrisa y cinco vocales simultáneas, pérdida del rostro, apagado y persistencia al recargar')
}
module.exports=exercise
if(require.main===module)run(exercise,{audio:'build/pa.wav',devices:2}).catch(e=>{console.error(e);process.exitCode=1})
