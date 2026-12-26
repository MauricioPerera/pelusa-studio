const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const prefix='/pelusa-studio/'
const latest='https://github.com/MauricioPerera/pelusa-studio/releases/latest/download/Pelusa-Studio-Windows-x64.zip'
const mime={
  '.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg',
  '.gz':'application/gzip'
}
async function servePages(){
  const server=http.createServer((req,res)=>{
    const route=new URL(req.url,'http://127.0.0.1').pathname
    const name=route.slice(prefix.length)||'index.html'
    const type=mime[path.extname(name)]
    if(!route.startsWith(prefix)||!type||!/^(web\/(vision\/)?)?[\w.-]+$/.test(name))return res.writeHead(404).end()
    const stream=fs.createReadStream(path.join('docs',name))
    stream.once('error',()=>res.writeHead(404).end())
    stream.once('open',()=>{res.writeHead(200,{'Content-Type':type});stream.pipe(res)})
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return {url:'http://127.0.0.1:'+server.address().port+prefix,server}
}
module.exports=servePages
async function check(browser,url){
  const ctx=await browser.newContext({viewport:{width:1440,height:920}})
  const errors=[]
  ctx.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(url))errors.push(req.url())})
  ctx.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  await ctx.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copiedText=v}}})
    window.deviceRequests=0
    if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{window.deviceRequests++;throw Error('Unexpected capture')}
  })
  const page=await ctx.newPage()
  page.setDefaultTimeout(25000)
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(url)
  await page.waitForSelector('#demo.ready')
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.locator('#live [role="switch"][aria-checked=false]').count(),2)
  assert.deepEqual(await page.locator('a[href$=".exe"],a[href*="/download/"]').evaluateAll(links=>links.map(a=>a.href)),[latest,latest])
  assert.equal(await page.evaluate(()=>new Set([...document.querySelectorAll('[id]')].map(e=>e.id)).size===document.querySelectorAll('[id]').length),true)
  assert.ok(await page.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].every(el=>document.querySelector(el.hash))))
  const stage=page.locator('#demo')
  await page.click('#motion')
  assert.equal(await stage.getAttribute('data-paused'),'true')
  const pixels=()=>page.evaluate(()=>[...document.querySelectorAll('canvas')].map(c=>{
    const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height)
    let sum=0
    for(let i=0;i<data.length;i+=136)sum+=data[i]
    return sum
  }))
  // Count actual redraws. Chromium can round alpha values differently when
  // a canvas changes from accelerated to software readback.
  await page.evaluate(()=>{
    window.redraws=0
    for(const c of document.querySelectorAll('.performer canvas')){
      const ctx=c.getContext('2d'),clear=ctx.clearRect.bind(ctx)
      ctx.clearRect=(...args)=>{window.redraws++;return clear(...args)}
    }
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(()=>window.redraws),0)
  for(const action of ['wink','talk','wave']){
    const start=await pixels()
    await page.click('[data-action="'+action+'"]')
    await page.waitForTimeout(350)
    const moved=await pixels()
    assert.ok(moved.every((p,i)=>Math.abs(p-start[i])>35),action+' should move both actors')
    await page.waitForSelector('.controls .active',{state:'hidden'})
  }
  await page.focus('.pelusa')
  await page.keyboard.press('Enter')
  assert.equal(await stage.getAttribute('data-mode'),'pelusa')
  assert.ok(await page.locator('.miso').isHidden())
  await page.click('#back-to-duo')
  await page.click('.miso')
  assert.ok(await page.locator('.pelusa').isHidden())
  await page.click('.miso')
  assert.equal(await stage.getAttribute('data-mode'),'duo')
  await page.click('#motion')
  assert.equal(await stage.getAttribute('data-paused'),'false')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('[data-paused=true]')
  console.log('✓ Dos personajes, tres gestos, pausa, teclado y movimiento reducido')
  await page.click('.portable summary')
  await page.click('#copy')
  assert.equal(await page.evaluate(()=>window.copiedText),'http://127.0.0.1:17843/obs.html')
  await page.click('.portable summary')
  await page.click('.screen')
  await page.waitForSelector('dialog[open]')
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('dialog'),false)
  await page.locator('.faq summary').first().click()
  assert.equal(await page.locator('details[open]').count(),1)
  for(const width of [1536,1280,1120,1024,921,811,810,768,580,430,390,360,320]){
    await page.setViewportSize({width,height:840})
    const result=await page.evaluate(()=>{
      const title=document.querySelector('h1')
      return {width:document.documentElement.scrollWidth,lines:Math.round(title.offsetHeight/parseFloat(getComputedStyle(title).lineHeight))}
    })
    assert.deepEqual(result,{width,lines:2},'Layout at '+width)
  }
  assert.equal(await page.evaluate(()=>window.deviceRequests),0)
  assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>
    /\/vision\/|vision-worker|voice-worklet|camera\.js/.test(r.name)).map(r=>r.name)),[])
  await ctx.close()
  assert.deepEqual(errors,[])
  console.log('✓ Descarga estable, dirección OBS, ampliación, FAQ y 13 anchos sin accesos a dispositivos')
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  await mobile.goto(url)
  await mobile.waitForSelector('#demo.ready[data-paused=true]')
  await mobile.tap('.miso')
  await mobile.tap('[data-action=wave]')
  assert.equal(await mobile.getAttribute('#demo','data-mode'),'miso')
  await mobile.tap('#back-to-duo')
  assert.equal(await mobile.getAttribute('#demo','data-mode'),'duo')
  await mobile.close()
  const basic=await browser.newPage({javaScriptEnabled:false})
  await basic.goto(url)
  assert.ok(await basic.locator('.download').isVisible())
  assert.ok(await basic.locator('#fallback').isVisible())
  await basic.close()
  console.log('✓ Pantalla táctil y alternativa sin JavaScript')
}
if(require.main===module)(async()=>{
  const {server,url}=process.argv.includes('--public')?{url:'https://mauricioperera.github.io/pelusa-studio/'}:await servePages()
  let browser
  try{
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome'})
    await check(browser,url)
  }finally{
    await browser?.close()
    server?.closeAllConnections()
    server?.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1})
