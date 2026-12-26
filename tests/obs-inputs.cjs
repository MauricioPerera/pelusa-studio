// Run after node tests/recording.mjs and node obs/stage.cjs.
// The only captured data comes from synthetic devices and a quiet test WAV.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {setTimeout:wait}=require('node:timers/promises')
const root=path.resolve(__dirname,'../build/pelusa-obs')
const {launch}=require(path.join(root,'controller.cjs'))
const {devices}=require(path.join(root,'devices.cjs'))

function inventory(){
  const sent=[]
  const broker=devices(cmd=>sent.push(cmd),()=>{})
  broker.receive('!settings '+JSON.stringify({mic:'USB',camera:'Cam',audio:true,video:true,
    audioState:'ready',videoState:'ready',capture:true,micSlot:2,camSlot:1,sensitivity:50,micRevision:1}))
  broker.receive('!devices '+JSON.stringify({audio:['USB','USB','USB\nSET level 1'],video:['Cam (1234:5678)']}))
  const {audio,video}=broker.snapshot()
  assert.deepEqual(audio.options.map(o=>o.title),['USB · 1','USB · 2'])
  assert.equal(audio.selected,audio.options[1].id)
  assert.equal(video.selected,video.options[0].id)
  const post=url=>broker.handle('POST',url,status=>status)
  assert.equal(post('/input/audio/'+video.selected),409)
  for(const value of ['101','3.5','-12','1%0aBad'])assert.equal(post('/input/level/'+value+'/1'),400)
  assert.equal(post('/input/audio/'+audio.selected),202)
  broker.receive('!devices {"audio":["USB"],"video":[]}')
  assert.equal(post('/input/audio/'+audio.selected),409)
  assert.equal(broker.snapshot().audio.selected,'missing')
  assert.deepEqual(sent,['SET audio 2 USB'])
  broker.close()
  console.log('✓ Nombres repetidos, desconexión, identificadores caducados y parámetros inválidos')
}

async function test(){
  inventory()
  const {decodeFrame}=await import('../docs/web/frames.js')
  const file=path.resolve(root,'../voz-suave.wav')
  const samples=fs.readFileSync(path.resolve(root,'../pa.wav'))
  for(let pos=44;pos<samples.length;pos+=2)samples.writeInt16LE(Math.trunc(samples.readInt16LE(pos)/8),pos)
  fs.writeFileSync(file,samples)
  const opts={audio:true,video:true,hands:false,monitor:true,capture:false,scan:0,
    mic:'Fake Audio Input 1',camera:'fake_device_0',micSlot:1,camSlot:1,micRevision:1,sensitivity:0}
  const events=[],mouths=new Set(),levels=[],faces=[]
  const {browser,page}=await launch(opts,{
    args:['--use-fake-device-for-media-stream=device-count=2','--use-file-for-fake-audio-capture='+file],
    output:line=>{
      if(line.startsWith('!level '))levels.push(Number(line.slice(7)))
      else if(line.startsWith('!face '))faces.push(JSON.parse(line.slice(6)))
      else if(line.startsWith('!'))events.push(line)
      else mouths.add(decodeFrame(JSON.parse(line).frame).pelusa.mouth)
    }
  })
  const set=async patch=>{
    Object.assign(opts,patch)
    await page.evaluate(settings=>window.configureCapture(settings),opts)
  }
  const tracks=()=>page.evaluate(()=>window.testTracks.map(t=>[t.label,t.readyState]))
  const until=async(test,label)=>{
    const end=Date.now()+20000
    while(Date.now()<end&&!test())await wait(75)
    assert(test(),label)
  }
  try{
    await until(()=>events.some(e=>e.startsWith('!devices ')),'Device inventory')
    assert(!events.some(e=>/^!(audio|video)/.test(e)))
    await page.evaluate(()=>{
      const media=navigator.mediaDevices
      const open=media.getUserMedia.bind(media)
      window.testTracks=[]
      media.getUserMedia=async constraints=>{
        const stream=await open(constraints)
        window.testTracks.push(...stream.getTracks())
        return stream
      }
    })
    await set({scan:1})
    await wait(350)
    assert.deepEqual(await tracks(),[])
    console.log('✓ Enumerar y actualizar las entradas con la fuente oculta no abre la cámara ni el micrófono')
    await set({capture:true})
    await until(()=>events.includes('!audio ready')&&events.includes('!video ready'),'Capture start')
    const initial=await tracks()
    assert.equal(initial.length,2)
    assert(initial.every(t=>t[1]==='live'))
    events.length=0
    await set({micRevision:3})
    await until(()=>events.includes('!audio ready'),'Coalesced A to B to A must confirm existing input')
    assert(!events.some(e=>e.includes('starting')))
    assert.deepEqual(await tracks(),initial)
    console.log('✓ Al volver rápidamente al mismo micrófono se confirma el estado sin reabrir las entradas')
    events.length=levels.length=faces.length=0
    await set({camRevision:3,head:0,eyes:150,center:52})
    await until(()=>events.includes('!video ready')&&faces.some(f=>f.revision===3&&f.request===52&&f.phase==='search'),
      'The worker must wait for a face on simulated camera frames')
    await set({head:120,eyeLeft:205,eyeRight:85})
    await until(()=>faces.at(-1)?.request===52&&levels.length>0,'Camera tuning must not interrupt the mic')
    await set({center:0})
    await until(()=>faces.at(-1)?.phase==='idle'&&faces.at(-1)?.request===0,'Cancelling a pending center')
    assert(!events.some(e=>e.includes('starting')))
    assert.deepEqual(await tracks(),initial)
    console.log('✓ Centrado sin rostro, ajuste en vivo y cancelación con las dos pistas originales activas')
    mouths.clear()
    levels.length=0
    await wait(3300)
    assert.deepEqual([...mouths],[''])
    assert(Math.max(...levels)<-23&&Math.max(...levels)>-63,'Test voice must fall between thresholds')
    await set({sensitivity:100})
    await until(()=>mouths.size===6,'Quiet voice should produce five vowels after sensitivity change')
    assert.deepEqual(await tracks(),initial)
    await set({sensitivity:0,monitor:false})
    await wait(550)
    faces.length=0
    mouths.clear()
    levels.length=0
    await wait(3150)
    assert.deepEqual([...mouths],[''])
    assert.equal(levels.length,0)
    assert.equal(faces.length,0)
    assert.deepEqual(await tracks(),initial)
    console.log('✓ La misma voz suave da reposo, cinco vocales y reposo al pasar de 0 a 100 y 0 %, sin reabrir las entradas')
    events.length=0
    await set({mic:'Fake Audio Input 2'})
    await until(()=>events.includes('!audio ready'),'Microphone switch')
    let latest=Object.fromEntries(await tracks())
    assert.equal(latest[opts.camera],'live')
    assert.equal(latest['Fake Audio Input 1'],'ended')
    assert.equal(latest[opts.mic],'live')
    assert(!events.includes('!video starting'))
    events.length=0
    await set({camera:'fake_device_1'})
    await until(()=>events.includes('!video ready'),'Camera switch')
    latest=Object.fromEntries(await tracks())
    assert.equal(latest.fake_device_0,'ended')
    assert.equal(latest[opts.camera],'live')
    assert.equal(latest[opts.mic],'live')
    assert(!events.includes('!audio starting'))
    await set({audio:false})
    latest=Object.fromEntries(await tracks())
    assert.equal(latest[opts.mic],'ended')
    assert.equal(latest[opts.camera],'live')
    await set({capture:false})
    assert((await tracks()).every(t=>t[1]==='ended'))
    console.log('✓ Cada cambio libera solo la entrada anterior y la escena oculta deja todo apagado')
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
