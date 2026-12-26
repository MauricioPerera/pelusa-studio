// Exercise the actual dock and private panel server with a simulated OBS
// collection. No permissions are granted and no real camera is opened.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const staged=path.resolve(__dirname,'../build/pelusa-obs')
const {startPanel}=require(path.join(staged,'panel.cjs'))
const core=require(path.join(staged,'expressions.js'))
const {chromium}=require(path.join(staged,'node_modules/playwright-core'))
const root=fs.mkdtempSync(path.join(path.dirname(staged),'expression-test-'))

async function test(){
  for(const file of ['panel.html','panel.js','panel.css','calibration.js','winks.js','motion.js','expressions.js','expression-panel.js'])fs.copyFileSync(path.join(staged,file),path.join(root,file))
  fs.mkdirSync(path.join(root,'web'))
  for(const id of ['pelusa','miso']){
    const name='web/'+id+'-preview.webp'
    fs.copyFileSync(path.join(staged,name),path.join(root,name))
  }
  fs.writeFileSync(path.join(root,'panel-state.json'),JSON.stringify({character:'pelusa',library:[],status:'ready'}))
  const config={audio:true,video:true,mic:'Micrófono USB',camera:'Cámara HD',micSlot:1,camSlot:1,
    audioState:'ready',videoState:'ready',capture:true,sensitivity:55,micRevision:1,hasProfile:true,calibrated:55,
    camRevision:1,head:100,eyeLeft:250,eyeRight:245,expressions:[]}
  const face={status:'found',phase:'idle',request:0,progress:0,roll:9,yaw:-14,pitch:3,left:0,right:0,
    frame:0,rawLeft:0,rawRight:0,signals:Object.fromEntries(core.names.map(key=>[key,2]))}
  const sent=[],errors=[]
  let watching=false,browser
  const panel=await startPanel({root,send(line){
    if(line.startsWith('WATCH '))watching=line==='WATCH 1'
    if(!line.startsWith('SET '))return
    sent.push(line)
    const [,action,name,gain,rest,peak,assist,rev]=line.split(' ')
    assert.equal(action,'expression')
    assert.equal(+rev,config.camRevision)
    const p={name,gain:+gain,rest:+rest,peak:+peak,assist:+assist}
    assert(core.valid(p))
    setTimeout(()=>{
      if(+rev===config.camRevision)update({expressions:[p,...config.expressions.filter(old=>old.name!==name)]})
    },50)
  }})
  function update(patch){
    Object.assign(config,patch)
    panel.receive('!settings '+JSON.stringify(config))
  }
  const timer=setInterval(()=>{
    if(!watching)return
    face.frame++
    panel.receive('!level -27')
    if(config.capture)panel.receive('!face '+JSON.stringify({...face,revision:config.camRevision}))
  },90)
  try{
    update({})
    panel.receive('!devices '+JSON.stringify({audio:[config.mic],video:[config.camera,'Cámara lateral']}))
    browser=await chromium.launch({headless:true,channel:'msedge',chromiumSandbox:true,args:['--disable-background-networking']})
    const page=await browser.newPage({viewport:{width:400,height:236},permissions:[]})
    page.setDefaultTimeout(7000)
    page.on('pageerror',e=>errors.push(e.message))
    const shot=name=>page.screenshot({path:path.join(root,name+'.png')})
    const label=(id,text)=>page.waitForFunction(([id,text])=>document.getElementById(id).textContent===text,[id,text])
    const state=text=>label('expression-state',text)
    const phase=text=>label('expression-step',text)
    const save=()=>label('save-status','Guardado')
    const fits=async(name,full=true)=>{
      const actual=await page.evaluate(()=>{
        const el=document.getElementById('inputs')
        return [document.documentElement.scrollWidth-innerWidth,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]
      })
      assert(actual[0]<=0&&actual[1]<=0&&(!full||actual[2]<=0),name+' overflow '+actual.join(','))
    }
    await page.goto(pathToFileURL(path.join(root,'panel.html')).href)
    const choose=name=>page.selectOption('#expression-choice',name)
    const fill=value=>page.locator('#expression-gain').fill(String(value))
    const visible=id=>page.locator('#'+id).isVisible()
    const entry=name=>config.expressions.find(e=>e.name===name)
    await page.waitForSelector('#add:enabled')
    await shot('gallery')
    await page.click('#expressions-open')
    await save()
    await state('Rostro detectado')
    await fits('Expresiones')
    assert.equal(await page.locator('#expression-choice option').count(),9)
    await shot('rest')
    await page.click('#expression-calibrate')
    await phase('Relaja el rostro')
    await fits('Reposo')
    await phase('Haz el gesto')
    await shot('guide')
    face.signals.smile=78
    await phase('Vuelve al reposo')
    face.signals.smile=2
    await phase('Gesto medido')
    await fits('Resultado')
    await shot('result')
    assert.deepEqual(sent,[])
    await page.click('#expression-retry')
    await phase('Relaja el rostro')
    await page.keyboard.press('Escape')
    assert.deepEqual(sent,[])
    assert(await visible('expression-choice'))
    await page.click('#expression-calibrate')
    await phase('Haz el gesto')
    face.signals.smile=73
    await phase('Vuelve al reposo')
    face.signals.smile=2
    await phase('Gesto medido')
    await page.click('#expression-apply')
    await save()
    assert.deepEqual(entry('smile'),{name:'smile',gain:100,rest:2,peak:73,assist:0})
    await fill(125)
    await save()
    face.signals.smile=64
    await label('expression-value','Señal 64 %')
    await state('Calibrado')
    await shot('smile')
    face.talk=true
    await state('Voz activa')
    await shot('talk')
    face.talk=false
    face.signals.smile=2
    await choose('browleft')
    await page.check('#expression-assist')
    await save()
    assert.equal(entry('browleft').assist,1)
    assert.equal(entry('smile').gain,125)
    face.signals.browleft=92
    await label('expression-value','Señal 92 %')
    await fits('Guiño asistido')
    await shot('assist')
    face.signals.browleft=2
    await choose('browright')
    assert(!await page.isChecked('#expression-assist'))
    await fill(0)
    await save()
    assert.equal(entry('browright').gain,0)
    await choose('tongue')
    await state('Gesto desactivado')
    assert(!await visible('expression-link'))
    await fits('Lengua')
    await shot('tongue')
    await fill(95)
    await save()
    await page.click('#reset-expression')
    await save()
    assert.equal(entry('tongue').gain,0)
    assert.equal(entry('browleft').assist,1)
    assert.equal(entry('smile').peak,73)
    assert.deepEqual([config.head,config.eyeLeft,config.eyeRight,config.sensitivity],[100,250,245,55])
    console.log('✓ Guía con revisión previa, reintento, confirmación, ayuda al guiño y restablecimiento individual')
    const before=sent.length
    await choose('jaw')
    await page.click('#expression-calibrate')
    await phase('Haz el gesto')
    face.status='search'
    await phase('Prueba incompleta')
    await fits('Señal perdida')
    assert(!await visible('expression-apply'))
    face.status='found'
    await page.click('#expression-retry')
    await phase('Relaja el rostro')
    update({camera:'Cámara lateral',camRevision:2,expressions:[]})
    await page.waitForSelector('#expression-choice')
    assert(!await visible('expression-apply'))
    await choose('smile')
    assert.equal(await page.inputValue('#expression-gain'),'100')
    await page.click('#expression-calibrate')
    update({capture:false})
    await state('En pausa')
    assert(!await visible('expression-guide'))
    assert(await page.isDisabled('#expression-calibrate'))
    update({capture:true,video:false})
    await state('Cámara apagada')
    assert(await page.isDisabled('#expression-gain'))
    update({video:true})
    await state('Rostro detectado')
    await choose('browleft')
    assert(!await page.isChecked('#expression-assist'))
    assert.equal(sent.length,before)
    for(const [width,height] of [[400,236],[352,220],[280,238],[235,225],[190,240],[154,208]]){
      await page.setViewportSize({width,height})
      await fits('Gestos '+width,width===400)
      await page.click('#expression-calibrate')
      await fits('Guía '+width,width===400)
      await page.click('#expression-cancel')
    }
    await page.setViewportSize({width:400,height:236})
    await page.click('#back')
    await page.click('#settings')
    assert(await visible('input-controls'))
    assert(!await visible('expressions'))
    await page.click('#back')
    await page.click('#expressions-open')
    assert(await visible('expressions'))
    await page.keyboard.press('Escape')
    assert(await visible('expressions-open'))
    assert.equal(sent.length,before)
    assert.deepEqual(errors,[])
    console.log('✓ Sin cambios por desconexión, pausa, señal perdida o cambio de cámara. Seis tamaños del panel')
  }finally{
    clearInterval(timer)
    if(browser)await browser.close()
    panel.close()
    console.log('Vistas de prueba · '+root)
  }
}
test().catch(error=>{console.error(error);process.exitCode=1})
