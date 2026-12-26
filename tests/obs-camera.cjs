// Exercise the actual dock and private panel server with a simulated OBS
// collection. No permissions are granted and no real camera is opened.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const staged=path.resolve(__dirname,'../build/pelusa-obs')
const {startPanel}=require(path.join(staged,'panel.cjs'))
const {chromium}=require(path.join(staged,'node_modules/playwright-core'))
const root=fs.mkdtempSync(path.join(path.dirname(staged),'camera-test-'))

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
    camRevision:1,head:100,eyeLeft:100,eyeRight:100}
  const face={status:'found',phase:'idle',request:0,progress:0,roll:9,yaw:-14,pitch:3,left:0,right:0,
    frame:0,rawLeft:0,rawRight:0}
  const sent=[],errors=[]
  let watching=false,browser
  const panel=await startPanel({root,send(line){
    if(line.startsWith('WATCH '))watching=line==='WATCH 1'
    if(!line.startsWith('SET '))return
    sent.push(line)
    const [,action,a,b,c,d]=line.split(' ')
    if(action==='motion'){
      assert.equal(Number(d),config.camRevision)
      setTimeout(()=>update({head:Number(a),eyeLeft:Number(b),eyeRight:Number(c)}),75)
    }else{
      assert.equal(action,'center')
      assert.equal(Number(b),config.camRevision)
      Object.assign(face,{request:Number(a),phase:Number(a)?'prepare':'idle',progress:0})
    }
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
    const status=text=>label('motion-state',text)
    const save=()=>label('save-status','Guardado')
    const fits=async(name,full=true)=>{
      const actual=await page.evaluate(()=>{
        const el=document.getElementById('inputs')
        return [document.documentElement.scrollWidth-innerWidth,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]
      })
      assert(actual[0]<=0&&actual[1]<=0&&(!full||actual[2]<=0),name+' overflow '+actual.join(','))
    }
    await page.goto(pathToFileURL(path.join(root,'panel.html')).href)
    await page.click('#settings')
    await save()
    await page.waitForFunction(()=>document.getElementById('signal').style.transform.includes('0.6'))
    await shot('devices')
    await fits('Voz y cámara')
    await page.click('#tune-camera')
    await status('Rostro detectado')
    await shot('camera')
    await fits('Cámara')
    assert.match(await page.getAttribute('#mini-head','transform'),/rotate\(9 /)
    face.left=100
    await status('Guiño izquierdo')
    assert.equal(await page.getAttribute('#mini-left','ry'),'0.9')
    await shot('wink')
    face.right=100
    await status('Parpadeo')
    face.left=0
    await status('Guiño derecho')
    face.right=0
    await page.click('#center-head')
    await status('Mira al frente')
    await page.waitForTimeout(200)
    assert.ok(face.request)
    face.phase='search'
    face.status='search'
    await status('Buscando rostro…')
    face.phase='open'
    face.status='found'
    await status('Abre ambos ojos')
    Object.assign(face,{phase:'hold',progress:65})
    await status('Mantén la cabeza quieta')
    await shot('center')
    await fits('Centrando')
    Object.assign(face,{phase:'done',progress:100,yaw:0,pitch:0,roll:0})
    await status('Cabeza centrada')
    assert.ok(await page.locator('#motion-progress').isHidden())
    await page.locator('#motion-head').fill('0')
    await page.locator('#motion-left').fill('185')
    await page.locator('#motion-right').fill('80')
    await save()
    assert.deepEqual([config.head,config.eyeLeft,config.eyeRight],[0,185,80])
    assert.equal(config.sensitivity,55)
    await page.click('#reset-motion')
    await save()
    assert.deepEqual([config.head,config.eyeLeft,config.eyeRight],[100,100,100])
    console.log('✓ Cabeza, ambos guiños, parpadeo, centrado y sensibilidad independiente')
    const sample=async(side,value,expected)=>{
      const left=side==='left'
      const raw=left?'rawLeft':'rawRight'
      await page.click('#test-'+side)
      await status('Abre ambos ojos')
      await fits('Referencia abierta')
      await status('Cierra el ojo '+(left?'izquierdo':'derecho'))
      Object.assign(face,{rawLeft:88,rawRight:93,left:100,right:100})
      await page.waitForTimeout(1150)
      await label('wink-tip','Deja abierto el otro ojo.')
      Object.assign(face,{rawLeft:0,rawRight:0,left:0,right:0,[raw]:value,[side]:left?42:100})
      await page.waitForTimeout(510)
      if(left)await shot('guide')
      await status('Vuelve a abrirlo')
      Object.assign(face,{rawLeft:0,rawRight:0,left:0,right:0})
      await status('Guiño detectado')
      await fits('Confirmación del guiño')
      assert.equal(await page.locator('#wink-apply').textContent(),'Aplicar '+expected+' %')
      if(left)await shot('result')
    }
    await page.locator('#motion-head').fill('110')
    await save()
    const count=sent.length
    await sample('left',40,200)
    assert.equal(sent.length,count)
    await page.click('#wink-apply')
    await save()
    assert.deepEqual([config.head,config.eyeLeft,config.eyeRight],[110,200,100])
    await sample('right',95,85)
    await page.click('#wink-apply')
    await save()
    assert.deepEqual([config.head,config.eyeLeft,config.eyeRight],[110,200,85])
    assert.equal(config.sensitivity,55)
    face.left=100
    await status('Guiño izquierdo')
    await shot('independent')
    face.left=0
    await page.click('#test-right')
    await status('Abre ambos ojos')
    await page.keyboard.press('Escape')
    assert(await page.locator('#motion-controls').isVisible())
    await page.click('#test-left')
    await status('Cierra el ojo izquierdo')
    face.status='search'
    await status('Prueba incompleta')
    assert(await page.locator('#wink-apply').isHidden())
    face.status='found'
    await page.click('#wink-retry')
    await status('Abre ambos ojos')
    await page.click('#wink-cancel')
    assert.equal(sent.length,count+2)
    console.log('✓ Guía por ojo, descarte de parpadeos, pérdida de señal, repetición y confirmación individual')
    await page.click('#center-head')
    await status('Mira al frente')
    await page.waitForTimeout(200)
    face.phase='timeout'
    await status('No se pudo centrar')
    await fits('Sin centrado')
    await page.click('#center-head')
    await status('Mira al frente')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    assert.equal(sent.at(-1),'SET center 0 1')
    assert(await page.locator('#input-controls').isVisible())
    await page.click('#tune-camera')
    await page.click('#test-left')
    update({capture:false})
    await status('Cámara en pausa')
    assert(await page.locator('#center-head').isDisabled())
    assert(await page.locator('#wink-guide').isHidden())
    assert(await page.locator('#test-right').isDisabled())
    update({capture:true,videoState:'nohands'})
    await page.click('#test-right')
    update({camera:'Cámara lateral',camRevision:2,head:120,eyeLeft:85,eyeRight:175})
    await label('motion-device','Cámara lateral')
    await label('head-value','120 %')
    await label('left-value','85 %')
    await label('right-value','175 %')
    assert(await page.locator('#wink-guide').isHidden())
    await status('Rostro detectado')
    for(const [width,height] of [[510,310],[340,220],[300,180],[262,190],[220,220],[154,170]]){
      await page.setViewportSize({width,height})
      await fits(width+'x'+height,false)
      await page.locator('#motion-right').scrollIntoViewIfNeeded()
      assert(await page.locator('#motion-right').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1))
      await page.click('#test-left')
      await fits('Guía '+width+'x'+height,false)
      await page.click('#wink-cancel')
    }
    await page.setViewportSize({width:400,height:236})
    await page.click('#back')
    update({video:false})
    await label('video-state','Apagada')
    assert(await page.locator('#tune-camera').isDisabled())
    assert.equal(await page.locator('#sensitivity').inputValue(),'55')
    assert.deepEqual(errors,[])
    console.log('✓ Cancelar, pausa, cambio de cámara, apagado y seis tamaños de panel')
  }finally{
    clearInterval(timer)
    if(browser)await browser.close()
    panel.close()
    console.log('Vistas de prueba · '+root)
  }
}
test().catch(error=>{console.error(error);process.exitCode=1})
