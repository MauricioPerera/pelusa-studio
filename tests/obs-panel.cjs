// Run after node obs/stage.cjs. No real devices or OBS settings are used.
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const staged=path.resolve(__dirname,'../build/pelusa-obs')
const {startPanel}=require(path.join(staged,'panel.cjs'))
const {importCharacter}=require(path.join(staged,'library.cjs'))
const {chromium}=require(path.join(staged,'node_modules/playwright-core'))
const root=fs.mkdtempSync(path.join(path.dirname(staged),'panel-test-'))
const example=path.resolve(__dirname,'../examples/Nube.zip')

async function test(){
  for(const part of ['panel.html','panel.js','panel.css','calibration.js','winks.js','motion.js','expressions.js','expression-panel.js','studio','vendor'])fs.cpSync(path.join(staged,part),path.join(root,part),{recursive:true})
  for(const dir of ['web','library'])fs.mkdirSync(path.join(root,dir))
  for(const id of ['pelusa','miso']){
    const f='web/'+id+'-preview.webp'
    fs.copyFileSync(path.join(staged,f),path.join(root,f))
  }
  const nube=await importCharacter(example,staged)
  const copy=id=>fs.copyFileSync(path.join(staged,'library',nube.id+'.json'),path.join(root,'library',id+'.json'))
  copy(nube.id) // A library from before the dock, with no cached thumbnail.
  const config={character:'pelusa',library:[nube],status:'ready'}
  const changes=[]
  const commands=[]
  const prefs={audio:true,video:true,mic:'Micrófono USB',camera:'Cámara HD',micSlot:1,camSlot:1,
    audioState:'ready',videoState:'ready',capture:true,sensitivity:50,micRevision:1,hasProfile:true,calibrated:-1}
  const deviceList={audio:['Micrófono USB','Micrófono de auriculares'],video:['Cámara HD','Cámara externa']}
  function save(){
    const file=path.join(root,'panel-state.json')
    fs.writeFileSync(file+'.tmp','\uFEFF'+JSON.stringify(config))
    fs.renameSync(file+'.tmp',file)
  }
  function send(line){
    if(line==='READY')return
    if(/^(SET|WATCH|SCAN)\b/.test(line)){
      commands.push(line)
      const [,key,arg]=line.split(' ')
      if(line.startsWith('SET ')){
        if(key==='level'){
          assert.equal(Number(line.split(' ')[3]),prefs.micRevision)
          prefs.sensitivity=Number(arg)
          prefs.hasProfile=true
        }
        else{
          const name=key==='audio'?'mic':'camera'
          if(key==='audio')prefs.micRevision++
          prefs[key]=arg!=='off'
          if(prefs[key])prefs[name]=line.split(' ').slice(3).join(' ')
        }
        panel.receive('!settings '+JSON.stringify(prefs))
      }
      if(line==='SCAN')panel.receive('!devices '+JSON.stringify(deviceList))
      if(line==='WATCH 1')panel.receive('!level -26')
      return
    }
    changes.push(line)
    config.character=line.split(' ')[1]
    save()
  }
  save()
  let panel,browser
  try{
    browser=await chromium.launch({headless:true,channel:'msedge',chromiumSandbox:true,args:['--disable-background-networking']})
    const page=await browser.newPage({viewport:{width:400,height:236},permissions:[]})
    const errors=[]
    page.on('pageerror',err=>errors.push(err.message))
    page.on('requestfailed',req=>{if(req.url().endsWith('/import'))console.log('Error de transferencia',req.failure()?.errorText)})
    page.on('console',msg=>{if(msg.type()==='error'&&!/ERR_FILE_NOT_FOUND|ERR_CONNECTION|status of 422/.test(msg.text()))console.log(msg.text().slice(0,180))})
    await page.goto(pathToFileURL(path.join(root,'panel.html')).href)
    await page.waitForTimeout(300)
    assert.equal(await page.locator('#add').isDisabled(),true)
    panel=await startPanel({root,send})
    panel.receive('!settings '+JSON.stringify(prefs))
    panel.receive('!devices '+JSON.stringify(deviceList))
    const active=id=>page.waitForSelector('[data-id="'+id+'"][aria-pressed=true]',{timeout:9000})
    const choose=async id=>{await page.click('[data-id="'+id+'"]');await active(id)}
    await active('pelusa')
    await page.waitForFunction(()=>document.querySelectorAll('img.loaded').length===3,null,{timeout:30000})
    assert.deepEqual(await page.locator('.name').allTextContents(),['Pelusa','Miso','Nube'])
    assert(fs.statSync(path.join(root,'library',nube.id+'.webp')).size>1000)
    const base='http://127.0.0.1:'+panel.port
    const headers={Origin:'null','X-Pelusa':panel.key}
    assert.equal((await fetch(base+'/pick/miso',{method:'POST',headers:{Origin:'null'}})).status,403)
    assert.equal((await fetch(base+'/pick/miso',{method:'POST',headers:{...headers,Origin:'https://example.com'}})).status,403)
    assert.equal((await fetch(base+'/pick/user-'+'0'.repeat(32),{method:'POST',headers})).status,404)
    assert.equal((await fetch(base+'/pick/miso',{headers})).status,404)
    assert.deepEqual(changes,[])
    console.log('✓ Sesión local, recuperación al iniciar y miniaturas anteriores a la actualización')
    await choose('miso');await choose(nube.id)
    await page.screenshot({path:path.join(root,'panel.png')})
    await page.click('#settings')
    await page.waitForFunction(()=>document.querySelector('#signal').style.transform.includes('0.6'))
    await page.waitForTimeout(130)
    assert(await page.evaluate(()=>document.querySelector('#inputs').scrollHeight<=document.querySelector('#inputs').clientHeight))
    await page.screenshot({path:path.join(root,'devices.png')})
    assert.equal(await page.locator('#microphone option:checked').textContent(),prefs.mic)
    await page.selectOption('#microphone',{index:1})
    await page.selectOption('#camera',{index:1})
    await page.locator('#sensitivity').fill('72')
    await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Guardado')
    assert.equal(prefs.sensitivity,72)
    assert.equal(prefs.mic,deviceList.audio[1])
    assert.equal(prefs.camera,deviceList.video[1])
    const threshold=()=>page.locator('#threshold').evaluate(e=>parseFloat(e.style.left))
    const firstMark=await threshold()
    await page.locator('#sensitivity').evaluate(element=>{
      for(const value of [12,90,10,100,38]){
        element.value=value
        element.dispatchEvent(new Event('input'))
      }
      element.dispatchEvent(new Event('change'))
    })
    await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Guardado')
    assert.equal(prefs.sensitivity,38)
    assert(await threshold()>firstMark)
    await page.selectOption('#camera','off')
    await page.waitForFunction(()=>document.querySelector('#video-state').textContent==='Apagada')
    assert.equal(prefs.audio,true)
    await page.selectOption('#camera',{index:1})
    await page.waitForFunction(()=>document.querySelector('#video-state').textContent==='En uso')
    panel.receive('!devices '+JSON.stringify({...deviceList,video:[deviceList.video[0]]}))
    await page.waitForFunction(()=>document.querySelector('#camera').value==='missing')
    assert.equal(await page.locator('#camera option:checked').textContent(),prefs.camera)
    await page.click('#scan')
    await page.waitForFunction(()=>document.querySelector('#camera').selectedIndex===1)
    assert.equal(await page.locator('#camera option:checked').textContent(),prefs.camera)
    await page.selectOption('#microphone','off')
    await page.waitForFunction(()=>document.querySelector('#audio-state').textContent==='Apagado')
    assert(await page.locator('#calibrate').isDisabled())
    assert.equal(prefs.video,true)
    await page.click('#scan')
    await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Guardado')
    assert(commands.includes('SCAN'))
    assert.equal((await fetch(base+'/input/level/99/1',{method:'POST',headers:{Origin:'null'}})).status,403)
    assert.equal((await fetch(base+'/input/level/101/1',{method:'POST',headers})).status,400)
    assert.equal((await fetch(base+'/input/video/'+('f'.repeat(24)),{method:'POST',headers})).status,409)
    await page.click('#back')
    await active(nube.id)
    console.log('✓ Voz y cámara, selector independiente, medidor, sensibilidad y vuelta a Nube')
    await page.reload()
    await active(nube.id)
    await page.click('#settings')
    await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='Guardado')
    assert.equal(await page.locator('#sensitivity').inputValue(),'38')
    assert.equal(await page.locator('#microphone').inputValue(),'off')
    assert.equal(await page.locator('#camera option:checked').textContent(),deviceList.video[1])
    for(const [width,height] of [[154,290],[228,340],[310,169],[480,480],[900,256],[400,236]]){
      await page.setViewportSize({width,height})
      assert(await page.evaluate(()=>{
        const pane=document.querySelector('#inputs')
        return pane.scrollWidth<=pane.clientWidth&&document.body.scrollWidth<=innerWidth
      }),'Voz y cámara · '+width+' × '+height)
      await page.locator('#camera').scrollIntoViewIfNeeded()
      assert(await page.locator('#camera').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1))
    }
    await page.keyboard.press('Escape')
    await active(nube.id)
    console.log('✓ Arrastre rápido, reconexión, ajustes al recargar, seis tamaños y salida con Esc')
    config.character='pelusa';save()
    await active('pelusa')
    assert.deepEqual(changes,['PICK miso','PICK '+nube.id])
    await page.evaluate(()=>{for(const name of ['miso','pelusa','miso'])document.querySelector('[data-id="'+name+'"]').click()})
    await active('miso')
    await page.waitForTimeout(300)
    assert.equal(changes.at(-1),'PICK miso')
    assert.equal(await page.locator('[aria-pressed=true]').count(),1)
    console.log('✓ Un solo clic, cambios rápidos y sincronización con los atajos')
    await page.setInputFiles('#zip',{name:'invalido.zip',mimeType:'application/zip',buffer:Buffer.from('sin archivo')})
    // ZIP uploads have a 60 second client timeout including cold Edge startup.
    await page.waitForSelector('#notice:not([hidden])',{timeout:65000})
    assert.match(await page.locator('#notice').textContent(),/ZIP no válido/)
    await active('miso')
    await page.setInputFiles('#zip',example)
    await page.waitForFunction(id=>!document.getElementById('notice').hidden||
      document.querySelector('[data-id="'+id+'"][aria-pressed=true]'),nube.id,{timeout:65000})
    assert(await page.locator('#notice').isHidden(),await page.locator('#notice').textContent())
    assert.equal(changes.at(-1),'OK '+nube.id+' Nube')
    assert.equal(await page.locator('.actor').count(),3)
    assert(!fs.readdirSync(root).some(f=>f.endsWith('.zip')))
    console.log('✓ Importación desde el panel, ZIP inválido y duplicados')
    const previous=panel
    previous.close()
    config.status='hidden'
    for(const [i,name] of ['Nube','Lucía','Otro','Prueba de nombre de usuario muy largo'].entries()){
      const id='user-'+String(i+1).padStart(32,'0')
      copy(id)
      fs.copyFileSync(path.join(root,'library',nube.id+'.webp'),path.join(root,'library',id+'.webp'))
      config.library.push({id,name})
    }
    save()
    panel=await startPanel({root,send})
    assert.notEqual(panel.key,previous.key)
    await page.waitForSelector('body[data-status=hidden]',{timeout:10000})
    assert.equal(await page.locator('.name').nth(3).textContent(),'Nube (2)')
    await page.fill('#search','lucia')
    assert.deepEqual(await page.locator('.actor:visible .name').allTextContents(),['Lucía'])
    await page.fill('#search','')
    for(const [width,height] of [[154,290],[228,340],[310,169],[480,480],[900,256]]){
      await page.setViewportSize({width,height})
      assert(await page.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth&&document.body.scrollWidth<=innerWidth))
    }
    await choose('miso')
    assert.deepEqual(errors,[])
    console.log('✓ Cambio de sesión, búsqueda, nombres repetidos y cinco tamaños de panel')
    console.log('Vista de prueba · '+root)
  }finally{
    if(browser)await browser.close()
    panel?.close()
  }
}
test().catch(error=>{console.error(error);process.exitCode=1})
