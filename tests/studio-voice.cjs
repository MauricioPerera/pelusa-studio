// Two deterministic microphone inputs, without requesting physical devices.
const assert=require('node:assert/strict')
const run=require('./browser.cjs')
function synth(){
  const media=navigator.mediaDevices
  window.tracks=[]
  media.enumerateDevices=async()=>['a','b'].map(deviceId=>({
    label:'Prueba '+deviceId,deviceId,kind:'audioinput'
  }))
  media.getUserMedia=async options=>{
    if(!options.audio||options.video)throw Error('Solo se espera el micrófono')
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
    track.stop=()=>{stop();engine.close()}
    tracks.push(track)
    return sink.stream
  }
}
async function exercise({page:p,open,shot}){
  await p.addInitScript(synth)
  await open()
  const click=id=>p.click('#'+id)
  assert(await p.isDisabled('#quickOpen'))
  await p.selectOption('#device','a')
  await click('mic')
  await p.waitForSelector('#quickOpen:enabled')
  await click('quickOpen')
  await click('quickStart')
  await p.waitForSelector('#quickPrompt:has-text("Habla con normalidad")')
  await p.evaluate(()=>setDb(-32))
  await p.waitForSelector('#quickApply')
  if(shot)await shot('quick-voice')
  assert.equal(await p.inputValue('#sensitivity'),'43')
  assert.match(await p.textContent('#quickPrompt'),/-4[45] dB/)
  await click('quickApply')
  const value=await p.inputValue('#sensitivity')
  assert(['44','45'].includes(value))
  await p.fill('#sensitivity','35')
  await click('quickOpen')
  assert(await p.isVisible('#quickRestore'))
  await click('quickRestore')
  assert.equal(await p.inputValue('#sensitivity'),value)
  await p.selectOption('#device','b')
  await p.waitForSelector('#quickOpen:enabled')
  assert.equal(await p.inputValue('#sensitivity'),'43')
  await p.fill('#sensitivity','56')
  await click('quickOpen')
  assert(await p.isHidden('#quickRestore'))
  await click('quickStart')
  await p.waitForSelector('#quickPrompt:has-text("Prueba incompleta")')
  assert(await p.isHidden('#quickApply'))
  await click('quickStart')
  await p.keyboard.press('Escape')
  assert.equal(await p.inputValue('#sensitivity'),'56')
  await p.selectOption('#device','a')
  await p.waitForSelector('#quickOpen:enabled')
  assert.equal(await p.inputValue('#sensitivity'),value)
  await click('mic')
  assert(await p.evaluate(()=>tracks.every(t=>t.readyState==='ended')))
  await p.reload()
  assert.equal(await p.inputValue('#sensitivity'),value)
  await p.selectOption('#device','b')
  assert.equal(await p.inputValue('#sensitivity'),'56')
  console.log('✓ Calibración de 9 s, confirmación, recuperación, rechazo del silencio y memoria independiente de dos micrófonos')
}
module.exports=exercise
if(require.main===module)run(exercise).catch(e=>{console.error(e);process.exitCode=1})
