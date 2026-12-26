// Exercise the exact OBS files from the extracted release. Neither a system
// Node installation nor a project dependency may satisfy the worker imports.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {pathToFileURL}=require('node:url')

async function worker(){
  const assert=require('node:assert/strict')
  const path=require('node:path')
  assert.equal(require.resolve('playwright-core'),path.resolve('node_modules/playwright-core/index.js'))
  const {launch}=require('./controller.cjs')
  const notices=new Set(),vowels=new Set()
  const {browser}=await launch({
    capture:true,monitor:true,audio:true,video:true,hands:true,sensitivity:50,
    mic:'Fake Audio Input 1',camera:'fake_device_0',micSlot:1,camSlot:1,micRevision:1,camRevision:1
  },{
    args:['--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+process.argv[1]],
    output:line=>{
      if(line.startsWith('!'))notices.add(line)
      if(line.startsWith('{'))vowels.add(JSON.parse(JSON.parse(line).frame)[1][0])
    }
  })
  try{
    const ready=()=>notices.has('!video ready')&&notices.has('!audio ready')&&vowels.size===6
    const limit=Date.now()+30000
    while(!ready()&&Date.now()<limit)await new Promise(r=>setTimeout(r,120))
    assert(ready(),'El controlador extraído debe recibir las dos entradas y las cinco vocales')
    assert(![...notices].some(n=>n.startsWith('!error')))
  }finally{await browser.close()}
}

module.exports=async function check({browser,root,cwd,env,exe}){
  const obs=path.join(cwd,'obs')
  const guide=await browser.newPage({viewport:{width:1080,height:840}})
  const errors=[]
  guide.on('pageerror',e=>errors.push(e.message))
  guide.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
  await guide.goto(pathToFileURL(path.join(root,'Configurar OBS.html')).href)
  assert(await guide.isHidden('#note'))
  assert.equal(await guide.inputValue('#source'),'Pelusa · Web')
  assert.equal(await guide.inputValue('#viewer'),path.join(obs,'local.html'))
  assert.equal(await guide.inputValue('#script'),path.join(obs,'pelusa.lua'))
  const panel=await guide.inputValue('#panel')
  assert.equal(panel,pathToFileURL(path.join(obs,'panel.html')).href)
  assert(await guide.evaluate(()=>[...document.images].every(i=>i.naturalWidth>0)))
  await guide.screenshot({path:path.join(root,'guia.png'),fullPage:true})
  await guide.close()
  assert.deepEqual(errors,[])
  const options={env,cwd:obs,encoding:'utf8',windowsHide:true,timeout:80000}
  if(process.env.PELUSA_OBS_LUA){
    const report=execFileSync('python.exe',['tests/obs-portable.py',obs],{
      encoding:'utf8',windowsHide:true,timeout:40000,env:{...process.env,PYTHONIOENCODING:'utf8'}
    })
    console.log(report.trim())
  }
  execFileSync(exe,['-e','('+worker.toString()+')().catch(e=>{console.error(e.message);process.exitCode=1})',path.resolve('build/pa.wav')],options)
  const nube=execFileSync(exe,['library.cjs',path.join(cwd,'examples/Nube.zip')],options)
  assert.match(nube,/^OK user-[a-f0-9]{32} Nube/)
  const id=nube.split(' ')[1]
  const status=path.join(obs,'panel-state.json')
  fs.writeFileSync(status,JSON.stringify({status:'ready',character:id,library:[{id,name:'Nube'}]}))
  const picks=[]
  const {startPanel}=require(path.join(obs,'panel.cjs'))
  const dock=await startPanel({root:obs,send:m=>picks.push(m)})
  try{
    const page=await browser.newPage({viewport:{width:400,height:300}})
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(panel)
    await page.waitForSelector('button.actor[aria-pressed=true]')
    assert.equal(await page.locator('.actor[aria-pressed=true] .name').textContent(),'Nube')
    await page.locator('button.actor').filter({hasText:'Miso'}).click()
    for(let i=0;i<35&&!picks.includes('PICK miso');i++)await page.waitForTimeout(60)
    assert(picks.includes('PICK miso'))
    assert.deepEqual(errors,[])
    await page.close()
  }finally{dock.close()}
  assert(!fs.existsSync(path.join(obs,'panel-session.js')))
  console.log('✓ Guía local, motor de OBS incluido, entradas simuladas, importación de Nube y cambio a Miso con un clic')
}
