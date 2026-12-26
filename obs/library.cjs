'use strict'
// Import one exported character in an isolated, offline context. No device
// permissions, no access to the OBS socket, and no archive paths written to disk.
const fs=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const base='https://pelusa.invalid'
const modules=new Set(['format','packages','rig','expressions','articulation','movement','arms'].map(s=>'/studio/'+s+'.mjs'))

function verifyFile(file,limit){
  const stat=fs.lstatSync(file)
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>limit)throw Error('Archivo no válido o demasiado grande.')
  return stat.size
}
async function filesFrom(file,root){
  if(!file||!path.isAbsolute(file)||/^[\\/]{2}/.test(file))throw Error('Elige un ZIP local o el archivo avatar.json de la carpeta del personaje.')
  const {filesFor,validateAvatar,MAX_TOTAL}=await import(pathToFileURL(path.join(root,'studio/format.mjs')))
  if(/\.zip$/i.test(file)){
    verifyFile(file,MAX_TOTAL+65536+1024*1024)
    return [file]
  }
  if(path.basename(file).toLowerCase()!=='avatar.json')throw Error('Elige el ZIP exportado o avatar.json.')
  verifyFile(file,65536)
  const manifest=validateAvatar(JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')))
  const list=[file]
  let size=0
  for(const key of filesFor(manifest)){
    const part=path.join(path.dirname(file),key+'.png')
    size+=verifyFile(part,MAX_TOTAL-size)
    list.push(part)
  }
  return list
}
async function unpack(file,root,stored){
  const files=stored?null:await filesFrom(file,root)
  const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true,
    timeout:20000,args:['--disable-background-networking']})
  try{
    const context=await browser.newContext({permissions:[],serviceWorkers:'block',acceptDownloads:false})
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.origin!==base||req.method()!=='GET')return route.abort()
      const p=url.pathname
      if(p==='/')return route.fulfill({contentType:'text/html; charset=utf-8',
        headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'none'"},
        body:'<!doctype html><meta charset=utf-8><input type=file multiple><script src="/vendor/jszip.min.js"></script>'})
      if(!modules.has(p)&&p!=='/vendor/jszip.min.js'&&p!=='/studio/manos.png')return route.abort()
      return route.fulfill({path:path.join(root,p.slice(1)),contentType:p.endsWith('.png')?'image/png':'text/javascript'})
    })
    const page=await context.newPage()
    await page.goto(base+'/',{timeout:10000})
    if(files)await page.setInputFiles('input',files,{timeout:10000})
    const result=await page.evaluate(async existing=>{
      const {importRig,encodeRig}=await import('/studio/packages.mjs')
      const {render}=await import('/studio/rig.mjs')
      try{
        let files
        if(existing){
          // Older installations have only the validated PNGs. Rebuild the
          // thumbnail once, without reimporting the ZIP or changing its ID.
          const {filesFor,validateAvatar}=await import('/studio/format.mjs')
          const manifest=validateAvatar(existing.manifest)
          files=[new File([JSON.stringify(manifest)],'avatar.json')]
          for(const key of filesFor(manifest)){
            const bytes=Uint8Array.fromBase64(existing.images[key])
            files.push(new File([bytes],key+'.png',{type:'image/png'}))
          }
        }else files=[...document.querySelector('input').files]
        const rig=await importRig(files,{requireLayout:true})
        const tile=document.createElement('canvas')
        tile.width=tile.height=320
        render(tile,rig)
        return {data:existing?null:encodeRig(rig),preview:tile.toDataURL('image/webp',.92).split(',')[1]}
      }catch(e){return {error:String(e.message||'No se pudo leer el personaje.').slice(0,210)}}
    },stored)
    if(result.error)throw Error(result.error)
    return result
  }finally{await browser.close()}
}
function writeNew(store,dest,bytes){
  const tmp=path.join(store,randomUUID()+'.tmp')
  fs.writeFileSync(tmp,bytes,{flag:'wx',flush:true})
  try{fs.renameSync(tmp,dest)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
async function thumbnail(id,root=__dirname){
  if(!/^user-[0-9a-f]{32}$/.test(id))throw Error('Personaje incorrecto.')
  const store=path.join(root,'library')
  if(fs.lstatSync(store).isSymbolicLink())throw Error('Carpeta de biblioteca no válida.')
  const dest=path.join(store,id+'.webp')
  if(!fs.existsSync(dest)){
    const file=path.join(store,id+'.json')
    verifyFile(file,24*1024*1024)
    const {preview}=await unpack(null,root,JSON.parse(fs.readFileSync(file,'utf8')))
    writeNew(store,dest,Buffer.from(preview,'base64'))
  }
  verifyFile(dest,512*1024)
  return fs.readFileSync(dest)
}
async function importCharacter(file,root=__dirname){
  const {data,preview}=await unpack(file,root)
  const json=JSON.stringify(data)
  const id='user-'+createHash('sha256').update(json).digest('hex').slice(0,32)
  const store=path.join(root,'library')
  fs.mkdirSync(store,{recursive:true})
  if(fs.lstatSync(store).isSymbolicLink())throw Error('Carpeta de biblioteca no válida.')
  const dest=path.join(store,id+'.json')
  if(fs.existsSync(dest)){
    verifyFile(dest,24*1024*1024)
    if(fs.readFileSync(dest,'utf8')!==json)throw Error('La copia de la biblioteca ha cambiado.')
  }else writeNew(store,dest,json)
  const tile=path.join(store,id+'.webp')
  if(!fs.existsSync(tile))writeNew(store,tile,Buffer.from(preview,'base64'))
  return {id,name:data.manifest.name}
}
module.exports={filesFrom,importCharacter,thumbnail}
if(require.main===module){
  const send=message=>{try{fs.writeSync(1,message+'\n')}catch{}}
  importCharacter(process.argv[2]).then(({id,name})=>send('OK '+id+' '+name)).catch(e=>{
    const msg=e.code==='ENOENT'?'No se encontró el ZIP o falta un PNG.':
      e instanceof SyntaxError?'avatar.json no es válido.':
      e.code||e.message?.includes('browserType.')?'No se pudo abrir el paquete local. Comprueba sus archivos y Edge.':e.message
    send('ERROR '+String(msg).replace(/[\x00-\x1f]/g,' ').slice(0,220))
    process.exitCode=1
  })
}
