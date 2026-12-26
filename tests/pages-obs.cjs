// Browser integration test. The controller and the OBS canvas live in different
// profiles, so BroadcastChannel cannot accidentally make this test pass.
// Replace the socket before any script runs. Never connect to a real OBS here.
const {chromium}=require('playwright')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const serve=require('./pages.cjs')
const digest=value=>createHash('sha256').update(value).digest('base64')
const testPassword='Prueba local de OBS'
const expected=digest(digest(testPassword+'sal')+'reto')
const fakeOBS=({expected})=>{
  window.calls=[]
  window.credentials=[]
  window.frames=[]
  window.sources=[]
  window.requests=[]
  window.copied=''
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v}}})
  const media=navigator.mediaDevices
  const capture=media.getUserMedia.bind(media)
  media.getUserMedia=async c=>{
    const stream=await capture(c)
    window.requests.push(...stream.getTracks())
    return stream
  }
  window.WebSocket=class{
    constructor(address,protocol){
      window.address=address
      window.protocol=protocol
      window.testSocket=this
      this.readyState=1
      this.emit(0,{rpcVersion:1,authentication:{salt:'sal',challenge:'reto'}})
    }
    close(){this.readyState=3}
    emit(op,d){setTimeout(()=>this.onmessage?.({data:JSON.stringify({op,d})}),0)}
    send(json){
      const {op,d}=JSON.parse(json)
      if(op===1){
        window.credentials.push(d)
        if(d.authentication!==expected)return setTimeout(()=>this.onclose?.({code:4009}),1)
        return this.emit(2,{negotiatedRpcVersion:1})
      }
      const {requestType:type,requestData:body,requestId}=d
      let responseData={}
      if(type==='CallVendorRequest'){
        const {vendorName,requestType,requestData}=body
        window.vendor=[vendorName,requestType,requestData.event_name]
        window.frames.push(requestData.event_data.frame)
      }else{
        window.calls.push([type,body])
        if(type==='GetCurrentProgramScene')responseData={currentProgramSceneName:'Prueba'}
        else if(type==='GetVideoSettings')responseData={baseWidth:1920,baseHeight:1080}
        else if(type==='GetInputList')responseData={inputs:window.sources}
        else if(type==='CreateInput'){
          window.sources.push(body)
          responseData={sceneItemId:3}
        }else if(type==='GetInputSettings')responseData=window.sources[0]
        else if(type==='GetSceneItemList')responseData={sceneItems:[{sourceName:window.sources[0].inputName,sceneItemEnabled:true}]}
        else if(!['SetSceneItemEnabled','SetSceneItemTransform'].includes(type))throw Error('Unexpected '+type)
      }
      this.emit(7,{requestId,requestStatus:{result:true,code:100},responseData})
    }
  }
}
async function overlay(browser,url){
  const page=await browser.newPage({viewport:{width:800,height:800}})
  const requests=[]
  page.on('request',req=>requests.push(req.url()))
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw Error('An OBS source must not open devices')}
    window.obsstudio={}
  })
  await page.goto(url)
  await page.waitForFunction(()=>[...document.querySelectorAll('canvas')].filter(c=>c.offsetWidth>0).every(c=>
    c.getContext('2d').getImageData(620,600,1,1).data[3]>190))
  assert.equal(await page.locator('button,input,select,video,audio').count(),0)
  assert.equal(await page.evaluate(()=>document.body.innerText.trim()),'')
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)')
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('canvas')].every(c=>
    c.getContext('2d').getImageData(0,0,1,1).data[3]===0)))
  assert.ok(requests.every(link=>!/(voice|camera|vision|live|socket|panel)/.test(link)))
  return page
}
async function check(browser,url){
  const errors=[]
  const page=await browser.newPage({viewport:{width:1440,height:950}})
  page.setDefaultTimeout(16000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.method()!=='GET'||!r.url().startsWith(url))errors.push(r.url())})
  await page.addInitScript(fakeOBS,{expected})
  await page.goto(url)
  await page.click('.go-obs')
  await page.waitForSelector('#obs-form')
  assert.equal(await page.evaluate(()=>window.testSocket),undefined)
  await page.click('#obs-copy')
  assert.equal(await page.evaluate(()=>window.copied),url+'obs.html')
  const output=await overlay(browser,url+'obs.html')
  const fixed=await overlay(browser,url+'obs.html?avatar=miso')
  const emit=(target,frame)=>target.evaluate(frame=>window.dispatchEvent(new CustomEvent('pelusaStudioMotionV1',{detail:{frame}})),frame)
  for(const width of [1440,1120,981,920,811,768,515,390,320]){
    await page.setViewportSize({width,height:900})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  await page.setViewportSize({width:1440,height:950})
  await page.fill('#obs-password','Clave de ejemplo incorrecta')
  await page.click('#obs-connect')
  await page.waitForSelector('#obs-error')
  assert.match(await page.textContent('#obs-error'),/contraseña/)
  assert.equal(await page.inputValue('#obs-password'),'')
  await page.fill('#obs-password',testPassword)
  await page.fill('#obs-port','4466')
  await page.click('#obs-connect')
  await page.waitForSelector('#obs[data-status=connected]')
  await page.waitForFunction(()=>window.frames.length>0)
  assert.equal(await page.evaluate(()=>window.address),'ws://127.0.0.1:4466')
  assert.deepEqual(await page.evaluate(()=>window.credentials.at(-1)),{rpcVersion:1,eventSubscriptions:0,authentication:expected})
  assert.deepEqual(await page.evaluate(()=>window.vendor),['obs-browser','emit_event','pelusaStudioMotionV1'])
  assert.equal(await page.evaluate(()=>window.calls.length+window.requests.length),0)
  assert.equal(await page.inputValue('#obs-password'),'')
  await page.click('#obs-add')
  await page.waitForFunction(()=>document.querySelector('#obs-result').textContent.includes('añadida'))
  const source=await page.evaluate(()=>window.sources[0])
  assert.equal(source.sceneName,'Prueba')
  assert.equal(source.inputKind,'browser_source')
  assert.equal(source.sceneItemEnabled,false)
  assert.equal(source.inputSettings.url,url+'obs.html')
  assert.equal(source.inputSettings.width,1080)
  const placement=await page.evaluate(()=>window.calls.find(([k])=>k==='SetSceneItemTransform')[1])
  assert.deepEqual(placement.sceneItemTransform,{alignment:10,positionX:1882,positionY:1058,scaleX:.46,scaleY:.46})
  await page.click('#obs-add')
  await page.waitForFunction(()=>document.querySelector('#obs-result').textContent.includes('ya está'))
  assert.equal(await page.evaluate(()=>window.sources.length),1)
  console.log('✓ Conexión local simulada, autenticación, creación explícita y sin duplicados')
  for(const mode of ['pelusa','miso','duo']){
    await page.click('[data-show='+mode+']')
    await page.waitForFunction(m=>JSON.parse(window.frames.at(-1))[0]===m,mode)
    const frame=await page.evaluate(()=>window.frames.at(-1))
    assert.ok(!frame.includes(testPassword))
    await emit(output,frame)
    await emit(fixed,frame)
    await output.waitForFunction(m=>document.body.dataset.mode===m,mode)
    assert.equal(await fixed.getAttribute('body','data-mode'),'miso')
    assert.equal(await output.locator('canvas:visible').count(),mode==='duo'?2:1)
  }
  await emit(output,'{"bad":[]}')
  assert.equal(await output.getAttribute('body','data-mode'),'duo')
  console.log('✓ Transparencia, fuente independiente sin controles, dúo y selección fija')
  await page.click('#open-gestures')
  await page.waitForFunction(()=>JSON.parse(window.frames.at(-1))[3]?.[0]===100)
  const smileFrame=await page.evaluate(()=>window.frames.at(-1))
  assert.deepEqual(JSON.parse(smileFrame)[3],[100,0,0,0,0,0,0,0,0])
  for(const target of [output,fixed]){
    const outcomes=await target.evaluate(async packet=>{
      const canvas=Array.from(document.querySelectorAll('canvas')).filter(c=>c.offsetWidth>0)
      const draw=async values=>{
        const frame=JSON.stringify(values)
        window.dispatchEvent(new CustomEvent('pelusaStudioMotionV1',{detail:{frame}}))
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        return canvas.map(c=>c.toDataURL())
      }
      const full=JSON.parse(packet),legacy=full.slice(0,3)
      const idle=await draw(legacy)
      const smile=await draw(full)
      const invalid=await draw([...legacy,[151,...full[3].slice(1)]])
      return idle.map((image,i)=>image!==smile[i]&&image===invalid[i])
    },smileFrame)
    assert(outcomes.length&&outcomes.every(Boolean))
  }
  await page.click('#close-gestures')
  console.log('✓ Las expresiones cambian ambos dibujos y la fuente fija. Se ignoran valores fuera de rango')
  await page.click('#microphone')
  await page.waitForSelector('#microphone[aria-checked=true]:not(.pending)')
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
    window.frames.length=0
  })
  await page.waitForFunction(()=>new Set(window.frames.map(frame=>JSON.parse(frame)[1][0])).size>2)
  assert.ok(await page.evaluate(()=>window.requests.every(t=>t.readyState==='live')))
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
  await page.click('#obs-stop')
  assert.equal(await page.evaluate(()=>window.frames.at(-1)),'idle')
  assert.ok(await page.evaluate(()=>window.requests.every(t=>t.readyState==='ended')))
  assert.equal(await page.evaluate(()=>window.testSocket.readyState),3)
  await page.click('#obs-back')
  await page.waitForSelector('.intro:visible')
  assert.deepEqual(errors,[])
  console.log('✓ Movimiento en segundo plano, permisos y desconexión')
}
;(async()=>{
  const {url,server}=process.argv.includes('--public')?{url:'https://mauricioperera.github.io/pelusa-studio/'}:await serve()
  let browser
  try{
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome',args:[
      '--mute-audio','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture='+require('node:path').resolve('build/pa.wav')
    ]})
    await check(browser,url)
  }finally{
    await browser?.close()
    server?.closeAllConnections()
    server?.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1})
