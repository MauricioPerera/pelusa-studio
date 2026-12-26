const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const port=Number(process.env.PELUSA_TEST_PORT||17859)
const address='http://127.0.0.1:'+port
const dir=path.resolve('build')
fs.mkdirSync(dir,{recursive:true})
module.exports=async function run(test,{audio,video,devices}={}){
  const {serve}=await import('../studio/server.mjs')
  const storage=fs.mkdtempSync(path.join(dir,'qa-'))
  const server=serve(port,storage)
  let browser
  try{
    const args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--mute-audio']
    if(devices)args[0]+='=device-count='+devices
    if(audio)args.push('--use-file-for-fake-audio-capture='+path.resolve(audio))
    if(video)args.push('--use-file-for-fake-video-capture='+path.resolve(video))
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome',args})
    const context=await browser.newContext({viewport:{width:1366,height:768},acceptDownloads:true})
    const failures=[]
    context.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+r.url())})
    context.on('page',p=>{
      p.setDefaultTimeout(12500)
      p.on('pageerror',e=>{console.error(e);failures.push(e.message)})
      p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('TensorFlow Lite'))console.error('browser',m.text().slice(0,200))})
    })
    const page=await context.newPage()
    const shot=async name=>page.screenshot({path:path.join(dir,name+'.png'),fullPage:true})
    const open=async(hash='')=>{
      await page.goto(address+'/'+hash)
      await page.waitForSelector('#library .person[aria-pressed=true]',{state:'attached'})
    }
    await test({page,context,open,shot,address,dir,storage})
    assert.deepEqual(failures,[])
  }finally{
    await browser?.close()
    server.closeAllConnections()
    server.close()
  }
}
