// Run after staging the controller, or with playwright-core on NODE_PATH.
// The same document used by the OBS browser source receives real event data.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const zip=require('../vendor/jszip.min.js')
const {names}=require('../obs/expressions.js')
const project=path.resolve(__dirname,'..'),build=path.join(project,'build')
const staged=path.join(build,'pelusa-obs')
const {chromium}=require(fs.existsSync(staged)?path.join(staged,'node_modules/playwright-core'):'playwright-core')
const preview=fs.mkdtempSync(path.join(build,'expression-art-'))
const custom='user-'+'1'.repeat(32)
async function run(){
  const original=await zip.loadAsync(fs.readFileSync(path.join(project,'examples/Nube.zip')))
  const file=Object.keys(original.files).find(n=>n.endsWith('avatar.json'))
  const manifest=JSON.parse(await original.file(file).async('string'))
  const images={}
  for(const k of [...Object.keys(manifest.layers),...manifest.extras])images[k]=await original.file(file.replace('avatar.json',k+'.png')).async('base64')
  const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true,args:['--disable-background-networking']})
  try{
    const page=await browser.newPage({permissions:[]}),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const base='https://avatar.invalid'
    await page.route('**/*',route=>{
      const u=new URL(route.request().url()),f=u.pathname.slice(1)
      if(u.origin!==base)return route.abort()
      if(f==='library/'+custom+'.json')return route.fulfill({json:{manifest,images}})
      if(!['local.html','local.js','expressions.js','web/engine.js','web/actors.js','web/frames.js','web/pelusa.webp','web/miso.webp'].includes(f))
        return route.abort()
      const folder=fs.existsSync(staged)?staged:path.join(project,f.startsWith('web/')?'docs':'obs')
      return route.fulfill({path:path.join(folder,f)})
    })
    await page.goto(base+'/local.html')
    const portraits=new Set()
    for(const id of ['pelusa','miso',custom]){
      const result=await page.evaluate(async({id,names})=>{
        const {eventName,encodeActor}=await import('./web/frames.js')
        const canvas=document.querySelector('canvas')
        const c=canvas.getContext('2d')
        const grid=document.createElement('canvas')
        grid.width=1150;grid.height=464
        const ctx=grid.getContext('2d')
        ctx.fillStyle='#e3eaf8';ctx.fillRect(0,0,grid.width,grid.height)
        const poses=[['Reposo',{}],['Sonrisa',{smile:100}],['Boca abierta',{jaw:95}],
          ['Beso',{pucker:95}],['Ceño',{browdown:100}],['Ceja izq.',{browleft:100}],
          ['Mejillas',{puff:100}],['Triste',{sad:100}],['Lengua',{tongue:100}],
          ['Sonrisa + voz',{smile:90,browright:75},'e']]
        const checks=[]
        for(const [i,[label,values,key]] of poses.entries()){
          const actor=encodeActor(key||'',1,{})
          const frame=JSON.stringify([id==='miso'?'miso':'pelusa',actor,actor])
          const detail={frame,avatar:id,expressions:names.map(name=>values[name]||0)}
          window.dispatchEvent(new CustomEvent(eventName,{detail}))
          if(i===0)await new Promise(r=>setTimeout(r,800))
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
          const x=i%5*230,y=Math.floor(i/5)*232
          ctx.drawImage(canvas,140,325,970,870,x,y,230,206)
          ctx.font='600 14px Segoe UI';ctx.fillStyle='#223451';ctx.textAlign='center'
          ctx.fillText(label,x+115,y+221)
          const pixels=ctx.getImageData(x,y,230,206).data
          checks.push([pixels.reduce((sum,v,i)=>(sum+v*(i%97))%1000000007,0),c.getImageData(0,0,1,1).data[3]])
        }
        return {png:grid.toDataURL('image/png'),checks}
      },{id,names})
      const name=id===custom?'nube':id
      fs.writeFileSync(path.join(preview,name+'.png'),Buffer.from(result.png.split(',')[1],'base64'))
      assert.equal(new Set(result.checks.map(r=>r[0])).size,10,name+' has distinct expressions')
      assert(!portraits.has(result.checks[0][0]),'No se cargó el nuevo personaje '+name)
      portraits.add(result.checks[0][0])
      assert(result.checks.every(r=>!r[1]),'Transparent background')
      console.log('✓ '+name+' · diez poses distintas con transparencia')
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close();console.log(preview)}
}
run().catch(e=>{console.error(e);process.exitCode=1})
