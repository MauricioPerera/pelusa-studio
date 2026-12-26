import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import JSZip from '../vendor/jszip.min.js'
import {generic} from './defaults.mjs'
import {PARTS,validateAvatar} from '../studio/format.mjs'
const read=file=>fs.readFileSync(file)
const folder='characters/miso/'
const files=['avatar.json',...PARTS.map(key=>key+'.png')]
const stamp={date:new Date('2026-12-25T12:00:00Z'),createFolders:false}
const zip=new JSZip()
const build=async (z,filename)=>{
  const result=await z.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:4},platform:'DOS'})
  fs.writeFileSync(filename,result)
  console.log(filename,result.length)
}
const template=validateAvatar(JSON.parse(read(folder+'avatar.json')))
const documented=JSON.parse(read('docs/CREAR-PERSONAJE.md').toString().split('`'+'`'+'`json')[1].split('`'+'`'+'`')[0])
if(JSON.stringify(validateAvatar(documented))!==JSON.stringify(template))throw Error('La plantilla y el manual deben coincidir.')
for(const name of files)zip.file(name,read(folder+name),stamp)
await build(zip,'docs/Miso.zip')
const sheet=new JSZip()
for(const item of ['base.png','gestos.png'])sheet.file(item,read(folder+item),stamp)
await build(sheet,'docs/Miso-IA.zip')
if(!process.argv.includes('--template')){
 const portable=!process.argv.includes('--source')
 const release=new JSZip()
 const releaseStamp={...stamp,date:new Date('2026-12-26T12:00:00Z')}
 const put=(file,data)=>release.file((portable?'app/':'')+file,data,releaseStamp)
 const include=file=>put(file,read(file))
 const walk=(dir,ext)=>fs.readdirSync(dir).filter(file=>ext.test(file)).sort().forEach(file=>include(join(dir,file).replaceAll('\\','/')))
 release.file('LICENSE',read('LICENSE'),releaseStamp)
 for(const file of ['server.cjs','studio-launch.cjs','index.html','obs.html','vision-local.js',
   'puppet-closed.png','blink.png','neutral.png','a.png','e.png','i.png','o.png','u.png'])include(file)
 for(const file of files)include(folder+file)
 for(const doc of ['CREAR-PERSONAJE.md','GUIA.md','Miso.zip','Miso-IA.zip','demo.webp'])include('docs/'+doc)
 for(const file of ['expression-core.js','expression-signal.js','face-control.js','voice-guide.js'])include('docs/web/'+file)
 include('examples/Nube.zip')
 walk('vendor',/\.(txt|md|svg|js)$/)
 include('vendor/hand_landmarker.task')
 include('studio/manos.png')
 walk('studio',/\.(css|html|svg|mjs)$/)
 // The portable archive deliberately excludes recordings, saved user data and the locally calibrated voice profile.
 put('profile.js','const profile = '+JSON.stringify(generic())+'\n')
 if(portable){
   const exe=read(process.execPath)
   const hash=createHash('sha256').update(exe).digest('hex')
   if(hash!=='b3094d0b49f9ad602262a9921551737bb97637c05dd357a06ae98188d7290aa3')throw Error('Use el binario oficial Node 24.16.0 win-x64 o --source.')
   put('runtime/node.exe',exe)
   const {controllerFiles}=await import('../obs/stage.cjs')
   for(const [name,bytes] of controllerFiles())put('obs/'+name,bytes)
   include('obs/README.md')
   for(const match of read('obs/README.md').toString().matchAll(/\(\.\.\/(examples\/[a-zA-Z0-9-]+\.png)\)/g))include(match[1])
   for(const file of ['Pelusa Studio.cmd','LEEME.txt','Configurar OBS.html']){
     const contents=fs.readFileSync('scripts/windows/'+file,'utf8').replace(/\r?\n/g,'\r\n')
     release.file(file,contents,releaseStamp)
   }
 }else{
   for(const file of ['Pelusa Studio.cmd','Pelusa OBS.cmd','README.md'])include(file)
   include('obs/winks.js')
 }
 const distribution=process.env.PELUSA_DIST||'dist'
 fs.mkdirSync(distribution,{recursive:true})
 await build(release,join(distribution,portable?'Pelusa-Studio-Windows-x64.zip':'Pelusa-Studio-fuentes.zip'))
}
