// Run after "node tests/recording.mjs" and "node obs/stage.cjs".
// Edge always uses synthetic devices, even for disconnect/reconnect tests.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {setTimeout:wait}=require('node:timers/promises')
const root=path.resolve(__dirname,'../build/pelusa-obs')
const {launch}=require(path.join(root,'controller.cjs'))
const audioFile=path.resolve(__dirname,'../build/pa.wav')
const options={audio:true,video:true,mic:'Fake Audio Input 1',camera:'fake_device_0',sensitivity:50,hands:true}

async function until(condition,label){
  const deadline=Date.now()+22000
  while(!condition()&&Date.now()<deadline)await wait(100)
  assert(condition(),label)
}

async function test(){
  assert(fs.existsSync(audioFile),'Run node tests/recording.mjs first')
  const states=[],vowels=new Set()
  const {decodeFrame}=await import('../docs/web/frames.js')
  let invalid=0
  const {browser,page}=await launch(options,{
    args:['--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+audioFile],
    output:line=>{
      if(line.startsWith('!')){states.push(line);return}
      const frame=decodeFrame(JSON.parse(line).frame)
      if(!frame||frame.mode!=='pelusa')invalid++
      else vowels.add(frame.pelusa.mouth)
    }
  })
  try{
    await until(()=>states.includes('!audio ready')&&states.includes('!video ready')&&vowels.size===6,
      'Audio, camera, five vowels and rest must be present')
    assert.deepEqual([...vowels].sort(),['','a','e','i','o','u'])
    assert.equal(invalid,0)
    assert(!states.some(s=>s.startsWith('!error')||s.endsWith('nohands')))
    console.log('✓ La fuente de OBS recibe cinco vocales y reposo con la cámara conectada')
    states.length=0
    await page.evaluate(async opts=>{
      window.stopCapture()
      const {start}=await import('./inputs.js')
      const media=navigator.mediaDevices
      const list=media.enumerateDevices.bind(media)
      const open=media.getUserMedia.bind(media)
      window.tracks=[]
      window.plugged=false
      media.enumerateDevices=async()=> (await list()).filter(d=>window.plugged||d.label!==opts.mic)
      media.getUserMedia=async c=>{
        const stream=await open(c)
        window.tracks.push(...stream.getTracks())
        return stream
      }
      start({...opts,video:false})
    },options)
    await until(()=>states.includes('!audio missing'),'A missing microphone must be reported')
    assert.equal(await page.evaluate(()=>window.tracks.length),0)
    await page.evaluate(()=>{window.plugged=true})
    await until(()=>states.includes('!audio ready'),'The selected device must reconnect without user interaction')
    assert.deepEqual(await page.evaluate(()=>window.tracks.map(t=>[t.kind,t.label,t.readyState])),
      [['audio',options.mic,'live']])
    await page.evaluate(()=>window.stopCapture())
    assert.deepEqual(await page.evaluate(()=>window.tracks.map(t=>t.readyState)),['ended'])
    console.log('✓ Espera el micrófono configurado, lo recupera sin elegir otro y lo libera al parar')
  }finally{await browser.close()}
}
test().catch(error=>{console.error(error);process.exitCode=1})
