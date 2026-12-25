// Public QA uses synthetic, repeatable input. A local regression recording
// can still be exercised explicitly without distributing it.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {RATE,calibrate,extractAll,replay,wav,DEFAULTS,ENGINE} from '../studio/dsp.mjs'
import {syntheticGuide} from '../scripts/defaults.mjs'
mkdirSync('build',{recursive:true})
const guide=syntheticGuide()
const short=new Int16Array(RATE*3)
for(let i=0;i<5;i++){
  const start=RATE*2*(i+1)
  short.set(guide.subarray(start,start+RATE*.32),Math.round(RATE*(.25+i*.48)))
}
writeFileSync('build/guide-test.wav',new Uint8Array(wav(guide)))
writeFileSync('build/pa.wav',new Uint8Array(wav(short)))
execFileSync('ffmpeg',['-loglevel','error','-y','-i','build/pa.wav','-c:a','aac','-b:a','128k','build/qa-audio.mp4'])
const profile=calibrate(extractAll(guide),'QA').profile
const output=replay(extractAll(short),profile)
assert.equal([0,1,2,3,4].map(i=>output[20+i*24].key).join(''),'aeiou')
console.log('✓ Guía de 12 s, WAV y MP4 sintéticos')
if(process.argv.includes('--local'))testLocal()
function testLocal(){
  const recording=execFileSync('ffmpeg',['-loglevel','error','-i','Pelusa.mp4','-vn','-ac','1','-ar','48000','-f','s16le','-'],{maxBuffer:4000000})
  const src=new Int16Array(recording.buffer,recording.byteOffset,recording.length/2)
  const reference=new Int16Array(RATE*12)
  const times=[5.135,5.49,5.845,6.22,6.555]
  for(const [v,sec] of times.entries()){
    const start=Math.round(sec*RATE)
    const excerpt=src.subarray(start,start+7680)
    for(let i=0;i<RATE*2;i++)reference[(v+1)*RATE*2+i]=excerpt[i%excerpt.length]
  }
  const builtIn=JSON.parse(readFileSync('profile.js','utf8').split(' = ')[1].trim())
  const frames=extractAll(src)
  const data=calibrate(extractAll(reference),'QA')
  for(const p of [{engine:ENGINE,model:builtIn,settings:DEFAULTS},data.profile]){
    const output=replay(frames,p)
    const keys=times.map(t=>output[Math.round((t+.1)*50)].key)
    console.log('Pa pe pi po pu',keys, 'gate',p.settings.threshold)
    assert.equal(keys.join(''),'aeiou')
    assert.equal(output[200].key,'')
  }
  console.log(data.metrics,data.warnings)
}
