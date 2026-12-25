const run=require('./browser.cjs')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const JSZip=require('../vendor/jszip.min.js')
run(async({page:p,context,open,address,shot,dir})=>{
  const overlay=await context.newPage()
  await overlay.goto(address+'/obs.html')
  await open()
  await p.waitForSelector('#obsInfo.ok')
  const checks=await p.evaluate(async()=>{
    const {render,loadRig}=await import('/studio/rig.mjs')
    const stats=[]
    for(const id of ['pelusa','miso']){
      const rig=await loadRig(id)
      const canvas=document.createElement('canvas')
      canvas.dataset.live='true';canvas.width=canvas.height=1000
      const g=canvas.getContext('2d',{willReadFrequently:true})
      function sample(pose,motion=1){
        render(canvas,rig,'',pose,null,motion)
        return g.getImageData(0,0,1000,1000).data
      }
      const base=sample({})
      const delta=(d,x,y,w,h)=>{
        let sum=0
        for(let a=y;a<y+h;a++)for(let b=x;b<x+w;b++){
          const i=(a*1000+b)*4
          if(Math.abs(d[i]-base[i])+Math.abs(d[i+1]-base[i+1])+Math.abs(d[i+2]-base[i+2])+Math.abs(d[i+3]-base[i+3])>4)sum++
        }
        return sum
      }
      const left=sample({left:1}),right=sample({right:1})
      const l=delta(left,270,480,210,155),r=delta(right,520,480,210,155)
      const intrusions=delta(left,536,480,194,155)+delta(right,270,480,194,155)
      let fixed=0,head=0,cropped=0
      for(const roll of [-13,13])for(const yaw of [-24,0,24])for(const pitch of [-18,18]){
        const d=sample({roll,yaw,pitch},1.023)
        fixed=Math.max(fixed,delta(d,0,941,1000,59))
        head=Math.max(head,delta(d,200,260,600,500))
        for(let row=0;row<1000;row++)for(const x of [0,1,998,999])if(d[(row*1000+x)*4+3]>60)cropped++
      }
      let clippedHands=0
      for(let j=0;j<5;j++)for(const angle of [-68,68]){
        const hands=[0,1].map(x=>({x,y:.1,angle:x?-angle:angle,gesture:j,scale:1.17}))
        const d=sample({hands})
        for(let row=0;row<1000;row++)for(const x of [0,1,998,999])if(d[(row*1000+x)*4+3]>60)clippedHands++
      }
      stats.push({id,l,r,intrusions,fixed,head,cropped,clippedHands})
    }
    return stats
  })
  console.log('Movimientos medidos por píxeles',checks)
  for(const c of checks){
    assert.ok(c.l>2000&&c.r>2000)
    assert.equal(c.intrusions,0,'Un guiño toca el ojo contrario')
    assert.equal(c.fixed,0,'El torso se desplazó')
    assert.ok(c.head>70000,'La cabeza no giró')
    assert.equal(c.cropped,0,'Se cortó un lado de la cabeza')
    assert.equal(c.clippedHands,0,'Se cortó la mano')
  }
  const status=async()=>await (await fetch(address+'/api/status')).json()
  const packets=[]
  p.on('request',r=>{if(r.url()===address+'/pose')packets.push(r.postDataJSON().data)})
  await p.click('#motionOpen')
  await shot('motion-panel')
  await p.click('[data-motion=left]')
  await p.waitForTimeout(360)
  assert.ok(packets.some(d=>d[9]>.9&&!d[10]))
  await p.click('[data-motion=right]')
  await p.waitForTimeout(360)
  assert.ok(packets.some(d=>d[10]>.9&&!d[9]))
  await p.click('[data-motion=show]')
  await p.waitForTimeout(4650)
  await shot('motion-demo')
  await overlay.screenshot({path:path.join(dir,'motion-obs.png'),omitBackground:true})
  assert.ok((await status()).state?.[12])
  assert.ok(packets.some(d=>d[18]&&d[12]&&d[23]===2))
  assert.ok(packets.some(d=>d[6]>7)&&packets.some(d=>d[6]<-7))
  assert.equal(await overlay.locator('canvas').evaluate(c=>c.style.transform),'')
  await p.click('[data-motion=show]')
  await p.waitForTimeout(300)
  assert.equal((await status()).state,null)
  await p.locator('#headAmount').focus()
  await p.keyboard.press('Home')
  await p.locator('#eyeAmount').focus()
  await p.keyboard.press('ArrowRight')
  await p.click('#handsEnabled')
  await p.click('#mirrorEnabled')
  await p.reload()
  await p.click('#motionOpen')
  assert.equal(await p.inputValue('#headAmount'),'0')
  assert.equal(await p.inputValue('#eyeAmount'),'105')
  for(const id of ['handsEnabled','mirrorEnabled'])assert.equal(await p.getAttribute('#'+id,'aria-checked'),'false')
  await p.click('#motionReset')
  await p.setViewportSize({width:360,height:740})
  await shot('motion-mobile')
  assert.ok(await p.locator('#motionDialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:1366,height:768})
  console.log('✓ Guiños independientes, demostración, salida de OBS, móvil y preferencias')
  await p.click('nav a[href="#personajes"]')
  await p.click('#openPrompt')
  for(const [step,name] of [['hands','manos.png'],['body','cuerpo.png']]){
    await p.click('[data-prompt='+step+']')
    assert.ok((await p.inputValue('#prompt')).includes(name))
  }
  await p.keyboard.press('Escape')
  const zip=await JSZip.loadAsync(fs.readFileSync('docs/Miso.zip'))
  const manifest=JSON.parse(await zip.file('avatar.json').async('text'))
  manifest.name='Ensayo de trece capas'
  manifest.art='auto'
  const plates=await p.evaluate(async()=>{
    const {loadRig}=await import('/studio/rig.mjs')
    const {jaw}=await import('/studio/articulation.mjs')
    const {assets,manifest}=await loadRig('miso')
    const c=document.createElement('canvas')
    c.width=c.height=1000
    const g=c.getContext('2d')
    const out={}
    for(const [part,y] of [['base',0],['cuerpo',1000]]){
      g.clearRect(0,0,1000,1000)
      g.save()
      const line=jaw(manifest)
      line.lineTo(1000,y);line.lineTo(0,y);line.closePath()
      g.clip(line);g.drawImage(assets.base,0,0,1000,1000)
      g.restore();out[part]=c.toDataURL().split(',')[1]
    }
    return out
  })
  for(const part of ['base','cuerpo'])zip.file(part+'.png',plates[part],{base64:true})
  zip.file('manos.png',fs.readFileSync('studio/manos.png'))
  zip.file('avatar.json',JSON.stringify(manifest))
  const bytes=await zip.generateAsync({type:'nodebuffer'})
  await p.setInputFiles('#packageFile',{name:'test.zip',mimeType:'application/zip',buffer:bytes})
  await p.waitForSelector('#editor[open]')
  await p.click('[data-test=motion]')
  await p.waitForTimeout(2600)
  await shot('editor-motion')
  await p.click('#saveCharacter')
  await overlay.waitForFunction(()=>document.querySelector('canvas').getAttribute('aria-label')==='Ensayo de trece capas')
  const result=await p.evaluate(async()=>{
    const list=await (await fetch('/api/library')).json()
    const {loadRig}=await import('/studio/rig.mjs')
    const rig=await loadRig(list.active)
    return {extras:rig.manifest.extras,body:rig.assets.cuerpo.width,sheet:rig.assets.manos.width}
  })
  assert.deepEqual(result,{extras:['cuerpo','manos'],body:1000,sheet:1536})
  const save=p.waitForEvent('download')
  await p.click('#exportCharacter')
  const download=await save
  const exported=path.join(dir,'motion-export.zip')
  await download.saveAs(exported)
  const files=await JSZip.loadAsync(fs.readFileSync(exported))
  assert.equal(Object.keys(files.files).length,14)
  assert.ok(files.file('cuerpo.png')&&files.file('manos.png'))
  await p.setInputFiles('#packageFile',exported)
  await p.waitForSelector('#editor[open]')
  await p.keyboard.press('Escape')
  console.log('✓ Personaje de 13 piezas en editor, biblioteca, OBS y ZIP reimportado')
}).catch(e=>{console.error(e);process.exitCode=1})
