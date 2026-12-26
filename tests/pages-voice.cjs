// An oscillator feeds a real AudioWorklet, never a physical microphone.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const serve=require('./pages.cjs')

function synth(){
  const media=navigator.mediaDevices
  window.tracks=[]
  media.enumerateDevices=async()=>['a','b'].map(deviceId=>({
    label:'Prueba '+deviceId,deviceId,kind:'audioinput'
  }))
  media.getUserMedia=async options=>{
    if(!options.audio||options.video)throw Error('Solo se espera el micrófono')
    const deviceId=options.audio.deviceId?.exact||'a'
    const engine=new AudioContext()
    const generator=engine.createOscillator(),gain=engine.createGain()
    const sink=engine.createMediaStreamDestination()
    generator.frequency.value=500
    window.setDb=db=>{gain.gain.value=Math.SQRT2*10**(db/20)}
    setDb(-62)
    generator.connect(gain).connect(sink)
    generator.start()
    await engine.resume()
    const track=sink.stream.getAudioTracks()[0],stop=track.stop.bind(track)
    track.getSettings=()=>({deviceId})
    track.stop=()=>{stop();engine.close()}
    tracks.push(track)
    return sink.stream
  }
}
async function check(browser,url){
  const page=await browser.newPage({permissions:[],viewport:{width:390,height:844}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(17000)
  await page.addInitScript(synth)
  await page.goto(url+'#demo')
  await page.click('#settings')
  assert(await page.isDisabled('#voice-start'))
  await page.click('#microphone')
  await page.waitForSelector('#voice-start:enabled')
  await page.fill('#sensitivity','38')
  await page.click('#voice-start')
  await page.waitForSelector('#voice-title:has-text("Guarda silencio")')
  assert(await page.isDisabled('#sensitivity'))
  await page.waitForSelector('#voice-title:has-text("Habla")')
  await page.evaluate(()=>setDb(-32))
  await page.waitForSelector('#voice-apply')
  assert.equal(await page.inputValue('#sensitivity'),'38')
  assert.match(await page.textContent('#voice-title'),/55 %/)
  for(const width of [320,375,430,768,820,1100,1440]){
    await page.setViewportSize({width,height:844})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    assert(await page.evaluate(()=>document.querySelector('#voice-guide').scrollWidth<=document.querySelector('#voice-guide').clientWidth))
  }
  await page.click('#voice-apply')
  assert.equal(await page.inputValue('#sensitivity'),'55')
  console.log('✓ Ambiente y voz sintéticos medidos en vivo. Sugerencia del 55 % y confirmación previa')
  await page.click('#voice-start')
  await page.click('#voice-cancel')
  assert.equal(await page.inputValue('#sensitivity'),'55')
  await page.click('#voice-start')
  await page.selectOption('#audio-device','b')
  await page.waitForSelector('#voice-start:enabled')
  assert(await page.isHidden('#voice-guide'))
  assert.equal(await page.inputValue('#sensitivity'),'50')
  await page.fill('#sensitivity','67')
  await page.selectOption('#audio-device','a')
  await page.waitForSelector('#voice-start:enabled')
  assert.equal(await page.inputValue('#sensitivity'),'55')
  await page.click('#voice-start')
  await page.waitForSelector('#voice-repeat')
  assert(await page.isHidden('#voice-apply'))
  await page.click('#voice-repeat')
  await page.keyboard.press('Escape')
  await page.click('#settings')
  assert(await page.isHidden('#voice-guide'))
  assert.equal(await page.inputValue('#sensitivity'),'55')
  await page.click('#motion')
  assert(await page.evaluate(()=>tracks.every(t=>t.readyState==='ended')))
  assert.deepEqual(errors,[])
  console.log('✓ Dos micrófonos independientes, cancelación, rechazo del silencio y cierre de las pistas')
}
;(async()=>{
  const {url,server}=process.argv.includes('--public')?{url:'https://mauricioperera.github.io/pelusa-studio/'}:await serve()
  let browser
  try{
    browser=await chromium.launch({channel:process.env.PELUSA_BROWSER||'chrome',args:['--mute-audio','--use-fake-device-for-media-stream']})
    await check(browser,url)
  }finally{
    await browser?.close()
    server?.closeAllConnections()
    server?.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1})
