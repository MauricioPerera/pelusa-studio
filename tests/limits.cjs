const run=require('./browser.cjs')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
run(async({page:p,context,open,dir,address})=>{
  await p.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied by test','NotAllowedError')}
  })
  await open()
  for(const key of ['mic','camera']){
    await p.click('#'+key)
    const status=key==='mic'?'#micStatus':'#camStatus'
    await p.waitForFunction(s=>document.querySelector(s).textContent.includes('Permite'),status)
    assert.equal(await p.getAttribute('#'+key,'aria-checked'),'false')
    assert.equal(await p.isEnabled('#'+key),true)
  }
  await p.click('nav a[href="#voz"]')
  await p.waitForSelector('#voice:visible')
  await p.click('#record')
  await p.waitForFunction(()=>document.querySelector('#recStatus').textContent.includes('Permite'))
  assert.ok(await p.isEnabled('#record'))
  const file=path.join(dir,'silence.wav')
  execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','12','-y',file])
  await p.setInputFiles('#audioFile',file)
  await p.waitForSelector('#analyze:enabled')
  await p.click('#analyze')
  assert.match(await p.textContent('#takeError'),/No se distingue/)
  assert.equal(await p.inputValue('#profileName'),'default')
  await p.setInputFiles('#profileFile',{name:'wrong.json',mimeType:'application/json',buffer:Buffer.from('{"name":"profile"}')})
  await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('compatible'))
  assert.equal(await p.inputValue('#profileName'),'default')
  await p.click('nav a[href="#personajes"]')
  await p.setInputFiles('#packageFile',{name:'rotura.zip',mimeType:'application/zip',buffer:Buffer.from('Hola')})
  await p.waitForSelector('#notice:visible')
  assert.match(await p.textContent('#notice'),/ZIP no válido/)
  for(const w of [340,390,768,820,1024,1366,1920]){
    await p.setViewportSize({width:w,height:844})
    for(const section of ['estudio','voz','personajes']){
      await p.click('nav a[href="#'+section+'"]')
      await p.waitForSelector('nav a[href="#'+section+'"][aria-current=page]')
      const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      assert.ok(overflow<=1,section+' a '+w+' px, desborde de '+overflow+' px')
    }
  }
  console.log('✓ Permisos denegados, silencio, perfil inválido, ZIP corrupto y 21 vistas responsivas')
}).catch(e=>{console.error(e);process.exitCode=1})
