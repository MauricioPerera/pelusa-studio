// A real AudioWorklet and the published MediaPipe workers, driven only by
// synthetic audio and fake video. No production hooks or camera permissions.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {existsSync,readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const serve=require('./pages.cjs')
const wav=resolve('build/pa.wav')
const samples=['portrait','victory'].map(name=>resolve('build/fixtures/'+name+'.jpg'))
const photos=samples.every(name=>existsSync(name))?samples.map(name=>
  'data:image/jpeg;base64,'+readFileSync(name).toString('base64')):null

function simulate(input){
  const media=navigator.mediaDevices,real=media.getUserMedia.bind(media)
  window.requests=[]
  window.tracks=[]
  window.tilt=0
  async function video(){
    const [head,hand]=await Promise.all(input.map(async src=>{
      const image=new Image()
      image.src=src
      await image.decode()
      return image
    }))
    const c=document.createElement('canvas'),g=c.getContext('2d')
    c.width=640
    c.height=480
    const stream=c.captureStream(24)
    const paint=()=>{
      if(!stream.active)return clearInterval(timer)
      g.fillStyle='#111'
      g.fillRect(0,0,640,480)
      if(window.blank)return
      g.save()
      g.translate(180,218)
      g.rotate(window.tilt)
      g.drawImage(head,-180,-218,360,436)
      g.restore()
      g.drawImage(hand,360,90,280,304)
    }
    const timer=setInterval(paint,42)
    paint()
    return stream
  }
  media.getUserMedia=async constraints=>{
    window.requests.push([!!constraints.audio,!!constraints.video])
    if(window.deny)throw new DOMException('Permiso denegado','NotAllowedError')
    const stream=constraints.video&&input?await video():await real(constraints)
    window.tracks.push(...stream.getTracks())
    if(window.defer)await new Promise(resolve=>{window.grant=resolve})
    return stream
  }
}

// Inspect the layers actually drawn by the renderer, not merely the labels.
async function observe(){
  const {specs}=await import('./web/engine.js')
  window.actors={}
  for(const canvas of document.querySelectorAll('.performer canvas')){
    const id=canvas.parentElement.dataset.actor,layers=specs[id].manifest.layers
    const actor=window.actors[id]={mouths:new Set(),angle:0}
    const ctx=canvas.getContext('2d'),draw=ctx.drawImage.bind(ctx)
    ctx.drawImage=(image,...args)=>{
      const mouth=args.length===4&&['a','e','i','o','u','reposo'].find(key=>
        layers[key].every((n,i)=>Math.abs(n-args[i])<.001))
      if(mouth){
        actor.mouths.add(mouth)
        const m=ctx.getTransform()
        actor.angle=Math.atan2(m.b,m.a)
      }
      return draw(image,...args)
    }
  }
}
async function check(browser,url){
  const page=await browser.newPage({viewport:{width:1400,height:980},reducedMotion:'reduce'})
  const errors=[],paths=[]
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  page.context().on('request',r=>{
    if(!/^https?:/.test(r.url()))return
    if(r.method()!=='GET'||!r.url().startsWith(url))errors.push(r.method()+' '+r.url())
    paths.push(new URL(r.url()).pathname)
  })
  page.context().on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  const note=pattern=>page.waitForFunction(source=>new RegExp(source).test(
    document.querySelector('#live-note').textContent),pattern.source,{timeout:75000})
  const on=selector=>page.waitForSelector(selector+'[aria-checked=true]:not(.pending)')
  const off=selector=>page.waitForSelector(selector+'[aria-checked=false]')
  const ended=()=>page.waitForFunction(()=>window.tracks.every(t=>t.readyState==='ended'))
  await page.addInitScript(simulate,photos)
  await page.goto(url+'#demo')
  await page.waitForSelector('#demo.ready[data-paused=true]')
  await page.evaluate(observe)
  assert.deepEqual(await page.evaluate(()=>window.requests),[])
  await page.click('#microphone')
  await on('#microphone')
  await note(/Micrófono activo/)
  await page.waitForFunction(()=>Number(document.querySelector('#level').style.transform.slice(7,-1))>.1)
  await page.waitForFunction(()=>Object.values(window.actors).every(a=>a.mouths.size===6))
  assert.deepEqual(await page.evaluate(()=>window.requests),[[true,false]])
  assert.equal(paths.some(p=>/\/vision\/|\/camera\.js|\/vision-worker/.test(p)),false)
  console.log('✓ Las cinco vocales y el reposo llegan a las dos bocas sin cargar la cámara')
  await page.click('#settings')
  await page.waitForSelector('#audio-device option:nth-child(2)',{state:'attached'})
  await page.focus('#sensitivity')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.textContent('.sensitivity output'),'51 %')
  await page.selectOption('#audio-device',{index:1})
  await on('#microphone')
  assert.deepEqual(await page.evaluate(()=>window.tracks.map(t=>t.readyState)),['ended','live'])
  await page.uncheck('#use-hands')
  await page.click('#settings')
  await page.evaluate(()=>{window.deny=true})
  await page.click('#camera')
  await page.waitForSelector('#cam-error')
  assert.match(await page.textContent('#cam-error'),/Permite la cámara/)
  await on('#microphone')
  await page.evaluate(()=>{window.deny=false})
  await page.click('#camera')
  await note(photos?/Rostro detectado/:/Buscando rostro/)
  await on('#camera')
  assert.equal(await page.isVisible('#cam-error'),false)
  assert.equal(paths.some(p=>p.endsWith('hands.gz')),false)
  if(photos){
    await page.evaluate(()=>{window.tilt=.28})
    await page.waitForFunction(()=>Object.values(window.actors).every(a=>Math.abs(a.angle)>.09))
    await page.click('#center')
    await page.waitForSelector('#center:visible')
    await page.waitForFunction(()=>Object.values(window.actors).every(a=>Math.abs(a.angle)<.02))
    console.log('✓ Giro de la cabeza y centrado con el detector facial')
  }
  await page.click('#settings')
  await page.check('#use-hands')
  await page.click('#settings')
  if(photos)await note(/[12]\s+mano/)
  else await page.waitForFunction(()=>!document.querySelector('#live-note').textContent.includes('Cargando manos'))
  assert.doesNotMatch(await page.textContent('#live-note'),/no disponibles/)
  await page.evaluate(()=>Object.values(window.actors).forEach(a=>a.mouths.clear()))
  await page.waitForFunction(()=>Object.values(window.actors).every(a=>a.mouths.size>=4))
  assert.equal(await page.locator('video,audio').count(),0)
  const calls=await page.evaluate(()=>window.requests)
  for(const id of ['pelusa','miso']){
    await page.click('.'+id)
    assert.equal(await page.getAttribute('#demo','data-mode'),id)
    await page.click('#back-to-duo')
  }
  assert.deepEqual(await page.evaluate(()=>window.requests),calls)
  assert.ok(calls.every(([a,v])=>a!==v))
  if(photos){
    await page.evaluate(()=>{window.blank=true})
    await note(/Buscando rostro/)
    await page.waitForSelector('#center',{state:'hidden'})
    await page.evaluate(()=>{window.blank=false})
    await note(/Rostro detectado/)
  }
  console.log('✓ Voz, cámara y manos simultáneas, selección individual y dúo'+(photos?' con fotos de prueba':' sin rostro'))
  await page.click('#microphone')
  await off('#microphone')
  await on('#camera')
  await page.click('#microphone')
  await on('#microphone')
  await page.click('#motion')
  await ended()
  await off('#camera')
  await off('#microphone')
  await page.click('#motion')
  assert.doesNotMatch(await page.textContent('#live-note'),/pausa/)
  await page.evaluate(()=>{window.defer=true})
  await page.click('#camera')
  await page.waitForFunction(()=>!!window.grant)
  await page.click('#camera')
  await page.evaluate(()=>{window.defer=false;window.grant()})
  await ended()
  await page.click('#microphone')
  await on('#microphone')
  await page.evaluate(()=>{
    const t=window.tracks.at(-1)
    t.stop()
    t.dispatchEvent(new Event('ended'))
  })
  await page.waitForSelector('#mic-error')
  await off('#microphone')
  await page.click('#microphone')
  await on('#microphone')
  await page.locator('footer').scrollIntoViewIfNeeded()
  await ended()
  await off('#microphone')
  assert.deepEqual(errors,[])
  console.log('✓ Permiso denegado, cambio de entrada, pausa, cancelación, desconexión y salida de la demo')
}
;(async()=>{
  assert.ok(existsSync(wav),'Primero ejecuta node tests/recording.mjs')
  const {url,server}=process.argv.includes('--public')?{url:'https://mauricioperera.github.io/pelusa-studio/'}:await serve()
  let browser
  try{
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome',args:[
      '--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture='+wav
    ]})
    await check(browser,url)
  }finally{
    await browser?.close()
    server?.closeAllConnections()
    server?.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1})
