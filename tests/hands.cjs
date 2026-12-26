const run=require('./browser.cjs')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const fixtures=process.env.PELUSA_HAND_SAMPLES||'build'
const names=['right_hands','fist','victory','thumb_up','pointing_up']
const jpg=name=>'data:image/jpeg;base64,'+fs.readFileSync(name).toString('base64')
const images=Object.fromEntries(names.map(name=>[name,jpg(path.join(fixtures,name+'.jpg'))]))
if(process.env.PELUSA_TEST_FACE)images.portrait=jpg(process.env.PELUSA_TEST_FACE)
run(async({page:p,context,open,shot,address})=>{
  const obs=await context.newPage()
  await obs.goto(address+'/obs.html')
  await p.addInitScript(async raw=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    canvas.width=640;canvas.height=480
    const photos={}
    const loading=Promise.all(Object.entries(raw).map(async([name,url])=>{
      const image=photos[name]=new Image()
      image.src=url
      await image.decode()
    }))
    let mode='none'
    window.input=name=>{mode=name}
    function draw(){
      ctx.fillStyle='#222';ctx.fillRect(0,0,640,480)
      if(mode==='all'){
        ctx.drawImage(photos.portrait,0,0,362,435)
        ctx.drawImage(photos.victory,363,115,275,298)
      }else if(mode==='portrait'){
        // The reference portrait also contains a hand on the folded arms.
        // Frame the head and shoulders for the negative hand-detection test.
        const img=photos.portrait
        const size=Math.min(img.width,img.height*.55)
        ctx.drawImage(img,(img.width-size)/2,0,size,size,80,0,480,480)
      }else if(photos[mode]){
        const img=photos[mode],factor=Math.min(640/img.width,480/img.height)
        ctx.drawImage(img,(640-img.width*factor)/2,(480-img.height*factor)/2,img.width*factor,img.height*factor)
      }
    }
    const media=navigator.mediaDevices,normal=media.getUserMedia.bind(media)
    media.getUserMedia=async constraints=>{
      if(!constraints.video)return normal(constraints)
      await loading
      draw()
      setInterval(draw,40)
      return canvas.captureStream(25)
    }
  },images)
  const events=[]
  p.on('request',req=>{
    if(req.url().endsWith('/pose'))events.push(req.postDataJSON().data)
  })
  await open()
  await p.click('#camera')
  await p.waitForFunction(()=>document.querySelector('#handStatus').textContent==='Buscando manos',null,{timeout:30000})
  const change=async name=>{
    events.length=0
    await p.evaluate(name=>input(name),name)
  }
  const status=async()=>await(await fetch(address+'/api/status')).json()
  const wait=async(text,condition,ms=8000)=>{
    const before=Date.now()
    do{
      const {state}=await status()
      if(condition(state)){console.log('✓',text,Date.now()-before+' ms');return state}
      await p.waitForTimeout(55)
    }while(Date.now()-before<ms)
    console.log('Último estado',await status(),await p.textContent('#handStatus'),await p.textContent('#camStatus'))
    assert.fail(text)
  }
  if(images.portrait){
    await change('portrait')
    await wait('rostro sin manos',s=>s?.[11]&&!s[12]&&!s[18]&&s.length===33)
    await p.waitForTimeout(900)
    assert.ok(!events.some(d=>d[12]||d[18]),'falso positivo en postura sin manos')
    await p.click('#center')
    await p.waitForSelector('#center:enabled')
    await p.click('#mic')
    await change('all')
    await wait('micrófono, rostro y V en el mismo fotograma',s=>s?.[11]&&s[0]&&[s[17],s[23]].includes(2))
    await p.click('#motionOpen')
    await shot('live-motion')
    await p.click('#handsEnabled')
    await wait('desactivar manos conserva rostro y voz',s=>s?.[0]&&s[11]&&!s[12]&&!s[18])
    await p.click('#handsEnabled')
    await wait('reanudar manos',s=>s?.[11]&&[s[17],s[23]].includes(2))
    await p.keyboard.press('Escape')
    await p.click('#mic')
    await change('none')
    await wait('pérdida del rostro y manos',s=>s===null)
  }
  for(const [i,name] of names.entries()){
    await change(name)
    const s=await wait('webcam · '+name,s=>i===0?s?.[12]&&s[18]&&s[17]===0&&s[23]===0:s&&(s[17]===i||s[23]===i))
    if(!i){
      assert.ok(s[13]<s[19])
      await p.waitForTimeout(330)
      await shot('two-hands')
      await obs.screenshot({path:'build/obs-hands.png',omitBackground:true})
    }
    await change('none')
    await wait('retirada de manos',s=>s===null)
  }
  await change('right_hands')
  await wait('ambas manos visibles',s=>s?.[12]&&s[18])
  await p.click('#camera')
  await wait('al apagar se liberan los canales',s=>s===null)
  await p.waitForTimeout(500)
  assert.equal((await status()).state,null)
  assert.equal(await p.textContent('#handStatus'),'Manos en espera')
  assert.equal(await obs.locator('button').count(),0)
},{audio:'build/pa.wav'}).catch(e=>{console.error(e);process.exitCode=1})
