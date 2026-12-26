// One explicit manifest for the standalone controller and the Windows ZIP.
// Never walk a live installation: it may contain a library or session key.
const fs=require('node:fs')
const path=require('node:path')
const {assets}=require('./controller.cjs')
const project=path.dirname(__dirname)
function scriptBundle(){
  // OBS supplies UTF-8 paths, but LuaJIT dofile uses the Windows ANSI code
  // page. Inline only these four sibling modules in the distributed script.
  const files=new Set(['pipe.lua','library.lua','settings.lua','panel.lua'])
  const src=fs.readFileSync(path.join(__dirname,'pelusa.lua'),'utf8')
  const result=src.replace(/dofile\(dir \.\. "([a-z]+\.lua)"\)/g,(_,file)=>{
    if(!files.delete(file))throw Error('Módulo Lua inesperado: '+file)
    return '(function()\n'+fs.readFileSync(path.join(__dirname,file),'utf8')+'\nend)()'
  })
  if(files.size||result.includes('dofile('))throw Error('Faltan módulos en el script de OBS.')
  return Buffer.from(result)
}
function controllerFiles(){
  const entries=new Map()
  const copy=(from,to)=>entries.set(to,fs.readFileSync(from))
  entries.set('pelusa.lua',scriptBundle())
  for(const name of ['controller.cjs','inputs.js','library.cjs','local.html','local.js',
    'devices.cjs','calibration.cjs','calibration.js','winks.js','motion.js','expressions.js',
    'expression-panel.js','panel.cjs','panel.html','panel.js','panel.css'])copy(path.join(__dirname,name),name)
  for(const file of [...assets,'vision/LICENSE.txt','vision/NOTICE.txt','actors.js','pelusa.webp','miso.webp','pelusa-preview.webp','miso-preview.webp']){
    copy(path.join(project,'docs/web',file),'web/'+file)
  }
  for(const name of ['format.mjs','packages.mjs','rig.mjs','expressions.mjs','articulation.mjs','movement.mjs','arms.mjs','manos.png']){
    copy(path.join(project,'studio',name),'studio/'+name)
  }
  for(const name of ['jszip.min.js','JSZip-LICENSE.md'])copy(path.join(project,'vendor',name),'vendor/'+name)
  copy(path.join(project,'LICENSE'),'LICENSE')
  const runtime=path.dirname(require.resolve('playwright-core/package.json'))
  if(require('playwright-core/package.json').version!=='1.62.1')
    throw Error('Se necesita playwright-core@1.62.1 para empaquetar el controlador.')
  // Edge is provided by Windows. Omit CLI installers, developer tools and test UI.
  for(const name of ['index.js','package.json','browsers.json','LICENSE','NOTICE','ThirdPartyNotices.txt',
    'lib/bootstrap.js','lib/coreBundle.js','lib/package.js','lib/serverRegistry.js','lib/serverRegistry.js.LICENSE',
    'lib/utilsBundle.js','lib/utilsBundle.js.LICENSE','lib/webp_codec.wasm','lib/webp_codec.LICENSE']){
    copy(path.join(runtime,name),'node_modules/playwright-core/'+name)
  }
  return entries
}
module.exports={controllerFiles}
if(require.main===module){
  const dest=path.resolve(process.argv[2]||'build/pelusa-obs')
  if(fs.existsSync(dest))throw Error('Elige una carpeta de destino nueva.')
  const entries=controllerFiles()
  for(const [name,bytes] of entries){
    const file=path.join(dest,name)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,bytes)
  }
  console.log('Controlador preparado en '+dest)
}
