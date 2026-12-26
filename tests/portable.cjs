const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const JSZip=require('../vendor/jszip.min.js')
const crypto=require('node:crypto')
;(async()=>{
  const zip=await JSZip.loadAsync(fs.readFileSync(process.argv[2]||'dist/Pelusa-Studio-Windows-x64.zip'),{checkCRC32:true})
  assert.deepEqual(await zip.file('LICENSE').async('nodebuffer'),fs.readFileSync('LICENSE'))
  fs.mkdirSync('build',{recursive:true})
  const root=fs.mkdtempSync(path.resolve('build','Pelusa portátil '))
  const cwd=path.join(root,'app')
  const files=Object.keys(zip.files)
  assert.deepEqual(files.filter(file=>!file.startsWith('app/')).sort(),['Configurar OBS.html','LEEME.txt','LICENSE','Pelusa Studio.cmd'])
  assert.ok(files.every(file=>!file.split('/').some(part=>part.startsWith('.'))&&!file.includes('\\')&&!/\.(mp4|wav|csv|jpg)$/i.test(file)))
  assert.ok(files.every(file=>!/(?:^|\/)(?:library\/|panel-state\.|panel-session\.|backup-v1|build\/|\.pelusa|.*\.voz\.json)/i.test(file)))
  const {controllerFiles}=require('../obs/stage.cjs')
  const controller=controllerFiles()
  for(const [name,bytes] of controller){
    const archived=zip.file('app/obs/'+name)
    assert(archived,'Falta '+name)
    assert.deepEqual(await archived.async('nodebuffer'),bytes,name)
  }
  assert.equal(files.filter(f=>f.startsWith('app/obs/')).length,controller.size+1)
  assert(!controller.get('pelusa.lua').toString().includes('dofile('))
  assert.deepEqual(await zip.file('app/examples/Nube.zip').async('nodebuffer'),fs.readFileSync('examples/Nube.zip'))
  assert.deepEqual(files.filter(file=>/\.(exe|cmd|bat|ps1)$/i.test(file)).sort(),['Pelusa Studio.cmd','app/runtime/node.exe'])
  const {generic}=await import('../scripts/defaults.mjs')
  assert.equal(await zip.file('app/profile.js').async('text'),'const profile = '+JSON.stringify(generic())+'\n')
  for(const file of files){
    const dest=path.resolve(root,file)
    assert.ok(dest.startsWith(root+path.sep))
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.writeFileSync(dest,await zip.file(file).async('nodebuffer'))
  }
  const exe=path.join(cwd,'runtime/node.exe')
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(cwd,'vendor/hand_landmarker.task'))).digest('hex'),
    'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')
  assert.ok(files.includes('app/studio/manos.png')&&files.includes('app/studio/hand-worker.mjs'))
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex'),'b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3')
  assert.equal(execFileSync(exe,['--version'],{cwd,windowsHide:true}).toString().trim(),'v24.16.0')
  console.log('✓ Windows x64 ·',files.length,'archivos · sin tomas ni perfil personal')
  // Exercise the actual double-click entry point without relying on a system Node.js.
  const env={...process.env,PELUSA_PORT:'17865',PELUSA_NO_BROWSER:'1'}
  for(const key of Object.keys(env))if(/^(path|node_path|node_options)$/i.test(key))delete env[key]
  env.Path=path.join(process.env.SystemRoot,'System32')
  const start=()=>execFileSync(process.env.ComSpec,['/d','/s','/c','""Pelusa Studio.cmd""'],{
    cwd:root,env,windowsHide:true,windowsVerbatimArguments:true,encoding:'utf8',timeout:30000,input:''
  })
  const pid=Number(start().match(/^PELUSA_PID=(\d+)/m)?.[1])
  assert.ok(pid>0,'Se necesita el puerto 17865 libre para la prueba de arranque')
  let browser
  try{
    assert.doesNotMatch(start(),/PELUSA_PID=/,'El segundo arranque debe reutilizar el servidor local')
    console.log('✓ Pelusa Studio.cmd inicia y reutiliza el servidor sin Node.js en el PATH')
    const origin='http://127.0.0.1:17865'
    const ping=async path=>fetch(origin+path)
    assert.equal(await (await ping('/api/version')).text(),'pelusa-studio-3')
    for(const url of ['/../profile.js.bak','/Pelusa.mp4','/.pelusa/active.txt','/studio/server.mjs','/backup-v1/index.html','/runtime/node.exe',
       '/obs/panel-session.js','/obs/panel-state.json','/obs/panel.cjs','/obs/pelusa.lua','/obs/library/active.json']){
      assert.equal((await ping(url)).status,404)
    }
    assert.equal((await fetch(origin+'/api/active',{method:'POST',body:'{"id":"miso"}'})).status,403)
    const options={method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify([12,1,0,0,0,0,0,0,0])}
    assert.equal((await fetch(origin+'/pose',options)).status,400)
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome',args:['--mute-audio','--use-fake-device-for-media-stream=device-count=2',
      '--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+path.resolve('build/pa.wav')]})
    const ctx=await browser.newContext({viewport:{width:1440,height:900}})
    const errors=[]
    const hosts=new Set()
    ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
    ctx.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
    ctx.on('request',req=>{if(/^https?:/.test(req.url()))hosts.add(new URL(req.url()).origin)})
    const panel=await ctx.newPage(),obs=await ctx.newPage()
    await obs.goto(origin+'/obs.html')
    await panel.goto(origin+'/')
    await panel.waitForSelector('#obsInfo.ok')
    await panel.click('#mic')
    await panel.waitForSelector('#mic[aria-checked=true]')
    await panel.click('#camera')
    await panel.waitForFunction(()=>document.querySelector('#camStatus').textContent.includes('Buscando'))
    await panel.waitForFunction(()=>document.querySelector('#handStatus').textContent==='Buscando manos')
    await panel.click('#camera')
    await panel.click('#mic')
    await panel.click('#motionOpen')
    await panel.click('[data-motion=show]')
    await panel.waitForFunction(async()=>(await (await fetch('/api/status')).json()).state?.[18]===1)
    await panel.keyboard.press('Escape')
    await panel.waitForFunction(async()=>(await (await fetch('/api/status')).json()).state===null)
    await panel.click('nav a[href="#personajes"]')
    await panel.setInputFiles('#packageFile',path.join(cwd,'docs/Miso.zip'))
    await panel.waitForSelector('#editor[open]')
    await panel.fill('#editName','Copiado desde plantilla')
    await panel.click('#saveCharacter')
    await obs.waitForFunction(()=>document.querySelector('canvas').getAttribute('aria-label')==='Copiado desde plantilla')
    await panel.click('nav a[href="#estudio"]')
    await panel.keyboard.down('a')
    await panel.waitForTimeout(300)
    assert.equal((await (await ping('/api/status')).json()).state[0],1)
    await panel.keyboard.up('a')
    await panel.waitForTimeout(300)
    assert.equal((await (await ping('/api/status')).json()).state,null)
    assert.deepEqual([...hosts],[origin])
    assert.deepEqual(errors,[])
    console.log('✓ Paquete aislado · plantilla, cámara, audio, manos, demo, URL transparente y funcionamiento sin peticiones externas')
    await ctx.close()
    await require('./portable-obs.cjs')({browser,root,cwd,env,exe})
    for(const test of ['studio-gestures','studio-voice']){
      const context=await browser.newContext({viewport:{width:1366,height:820}})
      const page=await context.newPage()
      page.on('pageerror',e=>errors.push(e.message))
      page.on('request',r=>{if(/^https?:/.test(r.url()))hosts.add(new URL(r.url()).origin)})
      const open=async()=>{await page.goto(origin+'/');await page.waitForSelector('#library .person[aria-pressed=true]',{state:'attached'})}
      await require('./'+test+'.cjs')({page,open,context,address:origin,dir:root,packaged:true})
      await context.close()
    }
    assert.deepEqual([...hosts],[origin])
    assert.deepEqual(errors,[])
  }finally{
    await browser?.close()
    process.kill(pid)
    console.log('QA portátil',root)
  }
})().catch(e=>{console.error(e);process.exitCode=1})
