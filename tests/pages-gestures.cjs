// Drive the real camera, worker, tracker and renderer with fake devices.
// Only the model inference is replaced. No special cases in production code.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const serve=require('./pages.cjs')
const names=['smile','jaw','pucker','browdown','browleft','browright','puff','sad','tongue']

function model(){
  const channel=new BroadcastChannel('test-facial-gestures')
  let score={mouthSmileLeft:.06,mouthSmileRight:.06}
  channel.onmessage=e=>{score=e.data}
  return {async createFromOptions(){
    return {detectForVideo(){
      if(!score)return {}
      const p=Array.from({length:478},()=>({x:.5,y:.5}))
      for(const [a,b,u,l,i,x] of [[362,263,386,374,473,.65],[33,133,159,145,468,.35]]){
        p[a].x=x-.065;p[b].x=x+.065;p[i].x=p[u].x=p[l].x=x
        p[u].y-=.017;p[l].y+=.017
      }
      const categories=Object.entries(score).map(([categoryName,score])=>({categoryName,score}))
      return {faceLandmarks:[p],faceBlendshapes:[{categories}],
        facialTransformationMatrixes:[{data:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}]}
    }}
  }}
}

async function check(browser,url){
  const context=await browser.newContext({viewport:{width:1366,height:850},reducedMotion:'reduce'})
  await context.route('**/vision/vision.js',route=>route.fulfill({contentType:'text/javascript',
    body:'export const FaceLandmarker=('+model.toString()+')(),HandLandmarker={}'}))
  const page=await context.newPage(),errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(r.method()!=='GET'||!r.url().startsWith(url)))errors.push(r.url())
  })
  await page.addInitScript(()=>{
    const media=navigator.mediaDevices,get=media.getUserMedia.bind(media)
    window.streams=[]
    media.getUserMedia=async options=>{
      const stream=await get(options)
      window.streams.push(...stream.getTracks())
      return stream
    }
    window.faceChannel=new BroadcastChannel('test-facial-gestures')
    window.outputChannel=new BroadcastChannel('pelusaStudioMotionV1')
    window.poses=[]
    outputChannel.onmessage=event=>{
      if(event.data!=='idle')poses.push(JSON.parse(event.data))
      if(poses.length>500)poses.shift()
    }
  })
  await page.goto(url+'#expresiones')
  await page.waitForSelector('#gesture-grid button')
  assert.equal(await page.locator('#gesture-grid button img').count(),9)
  assert.equal(await page.evaluate(()=>new Set(Array.from(document.querySelectorAll('#gesture-grid img'),i=>i.src)).size),9)
  await page.click('[data-gesture=smile]')
  await page.waitForSelector('#gesture-try.active')
  assert(await page.isDisabled('#gesture-calibrate'))
  assert.equal(await page.evaluate(()=>streams.length),0)
  await page.click('a.go-obs')
  await page.waitForSelector('#obs-form')
  const choose=async key=>{
    await page.selectOption('#gesture-choice',key)
    await page.click('#gesture-try')
    await page.waitForFunction(i=>window.poses.at(-1)?.[3]?.[i]===100,names.indexOf(key))
  }
  for(const key of names)await choose(key)
  assert.equal(await page.inputValue('#gesture-level'),'0')
  for(const width of [1366,1080,830,768,460,390,355,320]){
    await page.setViewportSize({width,height:820})
    assert.deepEqual(await page.evaluate(()=>['html','#demo','#gesture-grid','#gesture-panel'].filter(s=>{
      const el=document.querySelector(s)
      return el.scrollWidth>el.clientWidth
    })),[])
  }
  await page.setViewportSize({width:1366,height:850})
  await page.keyboard.press('Escape')
  await page.waitForSelector('#open-gestures')
  assert.equal(await page.evaluate(()=>streams.length),0)
  console.log('✓ Nueve vistas previas en la demo y la salida, sin pedir permisos')
  await page.click('#settings')
  await page.uncheck('#use-hands')
  await page.fill('#left-gain','190')
  await page.fill('#right-gain','105')
  await page.click('#settings')
  await page.click('#open-gestures')
  await page.selectOption('#gesture-choice','smile')
  await page.click('#camera')
  const text=(selector,value)=>page.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[selector,value])
  const signal=value=>page.evaluate(value=>faceChannel.postMessage(value),value)
  const smile=n=>signal({mouthSmileLeft:n,mouthSmileRight:n})
  const phase=v=>text('#guide-title',v)
  await text('#gesture-value','6 %')
  await page.click('#gesture-calibrate')
  await phase('2 de 3')
  await smile(.64)
  await phase('3 de 3')
  await smile(.06)
  await phase('Gesto medido')
  await text('#guide-hint','Gesto 64 %')
  await page.click('#guide-apply')
  await text('#gesture-hint','Calibrado')
  await smile(.64)
  await page.waitForFunction(()=>poses.at(-1)?.[3]?.[0]>=97)
  await page.fill('#gesture-level','0')
  await page.waitForFunction(()=>poses.at(-1)?.[3]?.[0]===0)
  await page.fill('#gesture-level','140')
  await smile(.06)
  await page.click('#gesture-calibrate')
  await phase('2 de 3')
  await signal(null)
  await phase('Prueba incompleta')
  assert(await page.isHidden('#guide-apply'))
  await page.click('#guide-repeat')
  await page.keyboard.press('Escape')
  assert.equal(await page.inputValue('#gesture-level'),'140')
  await smile(.06)
  await text('#gesture-value','6 %')
  assert.equal(await page.evaluate(()=>streams.length),1)
  console.log('✓ Reposo, gesto, confirmación, desactivación, pérdida del rostro y reintento')
  await choose('browleft')
  await page.check('#gesture-assist')
  await signal({browOuterUpLeft:1})
  await page.waitForSelector('#gesture-try.active',{state:'hidden'})
  await page.waitForFunction(()=>poses.at(-1)?.[1]?.[8]>.9&&poses.at(-1)[1][9]===0)
  await signal({browOuterUpLeft:1,browOuterUpRight:1})
  await page.waitForFunction(()=>poses.at(-1)?.[1]?.[8]===0&&poses.at(-1)?.[3]?.[5]>92)
  await page.click('#settings')
  await page.waitForSelector('#video-device option:nth-child(3)',{state:'attached'})
  await page.selectOption('#video-device',{index:2})
  await page.waitForFunction(()=>streams.length===2&&document.querySelector('#left-gain').value==='100')
  await page.selectOption('#video-device',{index:1})
  await page.waitForFunction(()=>streams.length===3&&document.querySelector('#left-gain').value==='190')
  assert.equal(await page.inputValue('#right-gain'),'105')
  await page.click('#settings')
  await page.click('#open-gestures')
  assert(await page.isChecked('#gesture-assist'))
  await choose('smile')
  assert.equal(await page.inputValue('#gesture-level'),'140')
  await text('#gesture-value','6 %')
  console.log('✓ Guiño asistido unilateral y ajustes independientes al alternar dos cámaras')
  await smile(.74)
  await page.click('#microphone')
  await page.waitForSelector('#microphone[aria-checked=true]:not(.pending)')
  await page.evaluate(()=>{poses.length=0})
  await page.waitForFunction(()=>new Set(poses.filter(p=>p[3]?.[0]>97).map(p=>p[1][0])).size===6)
  assert(await page.evaluate(()=>poses.every(p=>p[1][0]===p[2][0])))
  await page.click('#motion')
  await page.waitForFunction(()=>streams.every(t=>t.readyState==='ended'))
  assert(await page.isDisabled('#gesture-calibrate'))
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0)
  assert.deepEqual(errors,[])
  console.log('✓ Sonrisa con cinco vocales y reposo. Pausa libera los dispositivos. Sin almacenamiento persistente')
  await context.close()
}

;(async()=>{
  const {url,server}=process.argv.includes('--public')?{url:'https://mauricioperera.github.io/pelusa-studio/'}:await serve()
  let browser
  try{
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome',args:[
      '--mute-audio','--use-fake-device-for-media-stream=device-count=2','--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture='+path.resolve('build/pa.wav')
    ]})
    await check(browser,url)
  }finally{
    await browser?.close()
    server?.closeAllConnections()
    server?.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1})
