// Run after node obs/stage.cjs. Local dock + real panel service with a
// simulated OBS collection. No access to the user's devices or preferences.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const staged=path.resolve(__dirname,'../build/pelusa-obs')
const {startPanel}=require(path.join(staged,'panel.cjs'))
const {chromium}=require(path.join(staged,'node_modules/playwright-core'))
const root=fs.mkdtempSync(path.join(path.dirname(staged),'calibration-test-'))

async function test(){
  for(const file of ['panel.html','panel.js','panel.css','calibration.js','winks.js','motion.js','expressions.js','expression-panel.js'])fs.copyFileSync(path.join(staged,file),path.join(root,file))
  fs.mkdirSync(path.join(root,'web'))
  for(const id of ['pelusa','miso']){
    const name='web/'+id+'-preview.webp'
    fs.copyFileSync(path.join(staged,name),path.join(root,name))
  }
  fs.writeFileSync(path.join(root,'panel-state.json'),JSON.stringify({character:'pelusa',library:[],status:'ready'}))
  const config={audio:true,video:true,mic:'Micrófono USB',camera:'Cámara HD',micSlot:1,camSlot:1,
    audioState:'ready',videoState:'ready',capture:true,sensitivity:50,micRevision:1,hasProfile:false,calibrated:-1}
  const sent=[],errors=[]
  const byMic=new Map()
  let watched=false,level=-62,browser,prior
  const panel=await startPanel({root,send(line){
    if(line.startsWith('WATCH '))watched=line==='WATCH 1'
    if(line.startsWith('SET ')){
      sent.push(line)
      const [,kind,value,revision]=line.split(' ')
      if(kind==='audio'){
        config.mic=line.split(' ').slice(3).join(' ')
        config.micRevision++
        prior=null
      }else{
        assert.equal(Number(revision),config.micRevision)
        if(kind==='undo'){
          if(prior)byMic.set(config.mic,prior)
          else byMic.delete(config.mic)
        }else{
          prior=byMic.get(config.mic)
          byMic.set(config.mic,{sensitivity:Number(value),calibrated:kind==='calibrated'?Number(value):config.calibrated})
        }
      }
      Object.assign(config,{hasProfile:byMic.has(config.mic)},byMic.get(config.mic)||{sensitivity:50,calibrated:-1})
      setTimeout(()=>update({}),90)
    }
  }})
  function update(patch){
    Object.assign(config,patch)
    panel.receive('!settings '+JSON.stringify(config))
  }
  const timer=setInterval(()=>{if(watched)panel.receive('!level '+level)},100)
  try{
    update({})
    panel.receive('!devices '+JSON.stringify({audio:[config.mic,'Otro micrófono'],video:[config.camera]}))
    browser=await chromium.launch({headless:true,channel:'msedge',chromiumSandbox:true,args:['--disable-background-networking']})
    const page=await browser.newPage({viewport:{width:400,height:236},permissions:[]})
    page.on('pageerror',e=>errors.push(e.message))
    const shot=name=>page.screenshot({path:path.join(root,name+'.png')})
    const phase=name=>page.waitForSelector('#calibration[data-phase="'+name+'"]:not([hidden])',{timeout:12500})
    const save=()=>page.waitForFunction(()=>document.getElementById('save-status').textContent==='Guardado')
    const fits=async(name)=>{
      assert(await page.evaluate(()=>{
        const el=document.getElementById('inputs')
        return el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight
      }),name+' should fit the actual dock')
    }
    await page.goto(pathToFileURL(path.join(root,'panel.html')).href)
    await page.click('#settings')
    await save()
    await page.waitForFunction(()=>document.getElementById('signal').style.transform!=='scaleX(0)')
    await fits('Voz y cámara')
    await page.click('#calibrate')
    await phase('quiet')
    await fits('Silencio')
    await page.keyboard.press('Escape')
    assert(await page.locator('#input-controls').isVisible())
    await page.click('#calibrate')
    await phase('quiet')
    update({audioState:'disconnected'})
    await phase('error')
    assert(await page.locator('#cal-retry').isDisabled())
    await page.click('#cal-done')
    assert(await page.locator('#calibrate').isDisabled())
    update({audioState:'ready',capture:false})
    await page.waitForFunction(()=>document.getElementById('audio-state').textContent==='En pausa')
    assert(await page.locator('#calibrate').isDisabled())
    update({capture:true})
    await page.click('#calibrate')
    await phase('quiet')
    await page.click('#cal-cancel')
    assert.deepEqual(sent,[])
    console.log('✓ Esc, Cancelar, micrófono desconectado y fuente en pausa conservan el valor original')
    await page.click('#calibrate')
    await phase('quiet')
    await page.waitForTimeout(1000)
    await shot('quiet')
    await phase('speech')
    level=-32
    await fits('Voz')
    await page.waitForTimeout(1200)
    await shot('voice')
    await phase('done')
    await fits('Resultado')
    await shot('done')
    assert.deepEqual(sent,['SET calibrated 55 1'])
    assert.equal(await page.locator('#cal-noise').textContent(),'-62 dB')
    assert.equal(await page.locator('#cal-voice').textContent(),'-32 dB')
    assert.equal(await page.locator('#cal-threshold').textContent(),'-45 dB')
    await page.click('#cal-undo')
    await save()
    assert.deepEqual(sent,['SET calibrated 55 1','SET undo 50 1'])
    assert.equal(await page.locator('#sensitivity').inputValue(),'50')
    assert.equal(await page.locator('#mic-profile').textContent(),'Sin calibrar')
    console.log('✓ Medición en tiempo real, ajuste automático confirmado por OBS simulado y Deshacer')
    level=-62
    await page.click('#calibrate')
    await phase('error')
    await fits('Fallo')
    await shot('error')
    assert.match(await page.locator('#cal-tip').textContent(),/voz apenas se oye/)
    assert.deepEqual(sent,['SET calibrated 55 1','SET undo 50 1'])
    await page.click('#cal-retry')
    await phase('quiet')
    for(const [width,height] of [[154,290],[228,340],[310,169],[480,480],[900,256],[400,236]]){
      await page.setViewportSize({width,height})
      const test=await page.evaluate(()=>{
        const pane=document.getElementById('inputs')
        return pane.scrollWidth<=pane.clientWidth&&document.body.scrollWidth<=innerWidth
      })
      assert(test,'Desbordamiento en '+width+' × '+height)
    }
    await page.click('#back')
    assert(await page.locator('#calibrate').isVisible())
    assert.equal(config.sensitivity,50)
    assert.deepEqual(errors,[])
    console.log('✓ Silencio total, reintento, seis tamaños y regreso a los controles')
    async function calibrate(voice){
      level=-62
      await page.click('#calibrate')
      await phase('speech')
      level=voice
      await phase('done')
      await page.click('#cal-done')
      await save()
      assert.equal(await page.locator('#mic-profile').textContent(),'Calibrado')
      await fits('Calibrado')
    }
    async function select(index,expected){
      await page.selectOption('#microphone',{index})
      await save()
      assert.equal(await page.locator('#sensitivity').inputValue(),String(expected))
      assert.equal(await page.locator('#camera option:checked').textContent(),'Cámara HD')
    }
    await calibrate(-32)
    await shot('calibrated')
    await page.locator('#sensitivity').fill('42')
    await save()
    assert.equal(await page.locator('#restore-level').textContent(),'Recuperar 55 %')
    await fits('Recuperar')
    await shot('restore')
    await select(1,50)
    assert.equal(await page.locator('#mic-profile').textContent(),'Sin calibrar')
    assert(await page.locator('#restore-level').isHidden())
    await calibrate(-44)
    assert.equal(config.sensitivity,73)
    await select(0,42)
    await page.click('#restore-level')
    await save()
    assert.equal(await page.locator('#sensitivity').inputValue(),'55')
    assert(await page.locator('#restore-level').isHidden())
    await select(1,73)
    await page.reload()
    await page.click('#settings')
    await save()
    assert.equal(await page.locator('#sensitivity').inputValue(),'73')
    await select(0,55)
    assert.deepEqual(errors,[])
    console.log('✓ Calibraciones del 55 y el 73 %, selección, ajuste manual al 42 %, recuperación y recarga')
    console.log('Vistas de prueba · '+root)
  }finally{
    clearInterval(timer)
    if(browser)await browser.close()
    panel.close()
  }
}
test().catch(error=>{console.error(error);process.exitCode=1})
