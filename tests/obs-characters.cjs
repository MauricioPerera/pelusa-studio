// Browser importer QA. The worker gets no camera or microphone permissions.
// Run node obs/stage.cjs first. Only the disposable build tree is used.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const JSZip=require('../vendor/jszip.min.js')
const root=path.resolve(__dirname,'../build/pelusa-obs')
const {importCharacter,filesFrom}=require(path.join(root,'library.cjs'))
const example=path.resolve(__dirname,'../examples/Nube.zip')
const cache=path.join(root,'library')
async function test(){
  const work=fs.mkdtempSync(path.join(path.dirname(root),'obs-characters-'))
  const zip=await JSZip.loadAsync(fs.readFileSync(example))
  for(const item of Object.values(zip.files)){
    if(!item.dir&&/^(avatar\.json|[a-z-]+\.png)$/.test(item.name)){
      fs.writeFileSync(path.join(work,item.name),await item.async('nodebuffer'))
    }
  }
  const local=path.join(work,'avatar.json')
  const original=await importCharacter(example)
  assert.match(original.id,/^user-[0-9a-f]{32}$/)
  assert.equal(original.name,'Nube')
  assert.deepEqual(await importCharacter(local),original)
  const stored=JSON.parse(fs.readFileSync(path.join(cache,original.id+'.json'),'utf8'))
  assert.equal(stored.manifest.name,'Nube')
  assert.equal(Object.keys(stored.images).length,12)
  assert(stored.images.cuerpo)
  const names=fs.readdirSync(cache).sort()
  console.log('✓ ZIP y avatar.json producen la misma copia local con todas sus capas')
  const invalid=path.join(work,'incompleto.zip')
  zip.remove('o.png')
  fs.writeFileSync(invalid,await zip.generateAsync({type:'nodebuffer'}))
  await assert.rejects(importCharacter(invalid),/Faltan piezas PNG/)
  const broken=path.join(work,'averiado.zip')
  fs.writeFileSync(broken,'esto no es un zip')
  await assert.rejects(importCharacter(broken),/ZIP no válido/)
  const instructions=JSON.parse(fs.readFileSync(local,'utf8'))
  instructions.layers.base[2]=40000
  fs.writeFileSync(local,JSON.stringify(instructions))
  await assert.rejects(filesFrom(local,root),/Coordenadas incorrectas/)
  assert.deepEqual(fs.readdirSync(cache).sort(),names)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cache,original.id+'.json'),'utf8')),stored)
  console.log('✓ Faltan capas, ZIP dañado y coordenadas inválidas no alteran la biblioteca')
}
test().catch(e=>{console.error(e);process.exitCode=1})
