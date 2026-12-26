'use strict'
const fs=require('node:fs')
const path=require('node:path')
const readline=require('node:readline')
const {chromium}=require('playwright-core')
const {names:gestures}=require('./expressions.js')

// Serve an allowlist from a private browser context, without a listening
// port, a public page, an OBS password or a persistent browser profile.
const origin='https://pelusa.invalid'
const assets=['camera.js','face-control.js','expression-signal.js','live.js','models.js','frames.js','engine.js','tracking.js',
  'voice-worklet.js','vision-worker.js','vision/vision.js','vision/loader.js',
  'vision/runtime.gz','vision/face.gz','vision/hands.gz']
async function launch(options,{root=__dirname,args=[],output=write}={}){
  const web=path.join(root,'web')
  const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true,timeout:25000,
    args:['--disable-background-networking',...args]})
  try{
    const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:false})
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.origin!==origin||req.method()!=='GET')return route.abort()
      const file=url.pathname.slice(1)
      if(!file)return route.fulfill({
        contentType:'text/html; charset=utf-8',
        headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob:; media-src blob:; base-uri 'none'; form-action 'none'"},
        body:'<!doctype html><meta charset="utf-8"><title>Pelusa · OBS</title><button>Activar</button>'
      })
      if(file==='inputs.js'||file==='expressions.js')return route.fulfill({path:path.join(root,file),contentType:'text/javascript'})
      if(!file.startsWith('web/')||!assets.includes(file.slice(4)))return route.abort()
      return route.fulfill({path:path.join(web,file.slice(4)),contentType:file.endsWith('.gz')?'application/gzip':'text/javascript'})
    })
    // Enumerating device names requires both permissions in this ephemeral
    // context. Only an enabled, visible input ever requests a media stream.
    await context.grantPermissions(['microphone','camera'],{origin})
    const page=await context.newPage()
    page.on('pageerror',()=>output('!error page'))
    await page.exposeFunction('report',message=>{
      if(/^(audio|video) [a-z]+$/.test(message))output('!'+message)
    })
    await page.exposeFunction('reportDevices',devices=>{
      // Keep the messages smaller than the private pipe buffer. Drop raw
      // hardware IDs and reject line breaks even in a driver-provided name.
      const list={audio:[],video:[],error:!!devices?.error}
      let size=0
      for(const kind of ['audio','video']){
        for(const label of devices?.[kind]||[]){
          if(typeof label!=='string'||!label.trim()||label.length>240||/[\x00-\x1f\x7f]/.test(label))continue
          size+=Buffer.byteLength(JSON.stringify(label))+1
          if(size>22000){list.error=true;break}
          list[kind].push(label)
        }
      }
      output('!devices '+JSON.stringify(list))
    })
    await page.exposeFunction('reportLevel',db=>{
      if(Number.isInteger(db)&&db>=-100&&db<=0)output('!level '+db)
    })
    await page.exposeFunction('reportFace',face=>{
      // Only bounded display values can cross the private pipe.
      const {revision,request,phase,progress,status,roll,yaw,pitch,left,right,frame,rawLeft,rawRight}=face
      if(!['idle','prepare','search','open','hold','done','timeout'].includes(phase)||
        !['loading','search','center','found'].includes(status)||
        ![revision,request,progress,roll,yaw,pitch,left,right,frame,rawLeft,rawRight].every(Number.isSafeInteger)||
        frame<0||[rawLeft,rawRight].some(n=>n< -1||n>100)||
        revision<1||request<0||request>0xffffffff||
        [progress,left,right].some(n=>n<0||n>100)||[roll,yaw,pitch].some(n=>Math.abs(n)>45))return
      const sample={revision,request,phase,progress,status,roll,yaw,pitch,left,right,frame,rawLeft,rawRight,talk:!!face.talk}
      if(face.signals&&gestures.every(k=>Number.isInteger(face.signals[k])&&face.signals[k]>=0&&face.signals[k]<=100))
        sample.signals=Object.fromEntries(gestures.map(k=>[k,face.signals[k]]))
      output('!face '+JSON.stringify(sample))
    })
    await page.exposeFunction('motion',(frame,levels)=>{
      if(typeof frame!=='string'||frame.length>=1100||!frame.startsWith('["pelusa",'))return
      const message={frame}
      if(Array.isArray(levels)&&levels.length===gestures.length&&levels.every(v=>Number.isInteger(v)&&v>=0&&v<=100))
        message.expressions=levels
      output(JSON.stringify(message))
    })
    await page.goto(origin+'/',{timeout:10000})
    await page.evaluate(async settings=>{
      const {start}=await import('./inputs.js')
      document.querySelector('button').onclick=()=>start(settings)
    },options)
    if(!closing){
      await page.click('button',{timeout:5000})
      await page.waitForFunction(()=>typeof window.configureCapture==='function',null,{timeout:5000})
    }
    return {browser,page}
  }catch(error){
    await browser.close().catch(()=>{})
    throw error
  }
}
module.exports={launch,assets}

let instance,closing=false,heartbeat
function write(line){
  if(closing)return
  try{fs.writeSync(1,line+'\n')}catch{shutdown()}
}
async function shutdown(){
  if(closing)return
  closing=true
  clearInterval(heartbeat)
  // Edge belongs solely to this session. Closing the page also releases any
  // pending device request. Playwright closes the temporary profile with it.
  if(!instance)return
  const {browser,page}=instance
  const limit=setTimeout(()=>process.exit(1),4500)
  await page.evaluate(()=>window.stopCapture?.()).catch(()=>{})
  await browser.close().catch(()=>{})
  clearTimeout(limit)
  process.exit(0)
}
function settings(line){
  const value=JSON.parse(line)
  if(!['audio','video','hands','capture','monitor'].every(key=>typeof value[key]==='boolean')||
    !Number.isInteger(value.sensitivity)||value.sensitivity<0||value.sensitivity>100||
    !['mic','camera'].every(key=>typeof value[key]==='string')||
    !['micSlot','camSlot'].every(key=>Number.isInteger(value[key])&&value[key]>0))throw Error('Invalid settings')
  return value
}
async function run(){
  process.on('SIGTERM',shutdown)
  process.on('SIGINT',shutdown)
  // A broken pipe means OBS stopped, the source was hidden, or the script
  // was unloaded. Probe it even while Edge or a device is starting up.
  let lastMotion=Date.now()
  heartbeat=setInterval(()=>{
    // If the renderer stalls while the Node process is still healthy, let
    // the OBS script restart both after a grace period.
    if(instance&&Date.now()-lastMotion>15000)return shutdown()
    write('.')
  },400)
  write('!controller start')
  const commands=readline.createInterface({input:process.stdin,crlfDelay:Infinity})
  commands.once('close',shutdown)
  for await(const line of commands){
    const options=settings(line)
    if(!instance){
      instance=await launch(options,{output:line=>{
        if(line.startsWith('{'))lastMotion=Date.now()
        write(line)
      }})
      lastMotion=Date.now()
      if(closing){await instance.browser.close();return}
      instance.browser.once('disconnected',shutdown)
      instance.page.once('crash',shutdown)
      instance.page.once('close',shutdown)
    }else{
      await instance.page.evaluate(next=>window.configureCapture(next),options)
    }
    write('!ack')
  }
}
if(require.main===module)run().catch(()=>{
  write('!error startup')
  process.exitCode=1
  shutdown()
})
