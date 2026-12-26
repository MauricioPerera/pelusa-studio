import http from 'node:http'
import {createReadStream, readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, renameSync} from 'node:fs'
import {join, extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {validateAvatar, filesFor, MAX_TOTAL, verifyImages, check} from './format.mjs'
import {createMixer} from './mixer.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
// Source checkouts have no personal voice profile. Portable builds already
// include this synthetic model. Existing local profiles remain untouched.
const fallbackProfile=existsSync(join(root,'profile.js'))?null:
  'const profile = '+JSON.stringify((await import('../scripts/defaults.mjs')).generic())+'\n'
const idPattern=/^[0-9a-f-]{36}$/
const fixed=new Set(('index.html obs.html vision-local.js profile.js puppet-closed.png blink.png neutral.png a.png e.png i.png o.png u.png '+
  'obs/winks.js docs/web/face-control.js docs/web/expression-signal.js docs/web/expression-core.js docs/web/voice-guide.js examples/Nube.zip '+
  'docs/CREAR-PERSONAJE.md docs/Miso.zip docs/Miso-IA.zip docs/GUIA.md vendor/jszip.min.js vendor/icons.svg vendor/hand_landmarker.task studio/style.css studio/stars.svg studio/brand.svg studio/manos.png').split(' '))
for(const name of readdirSync(join(root,'studio'))){
  if(/^[a-z-]+\.mjs$/.test(name) && name!=='server.mjs')fixed.add('studio/'+name)
}
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.png':'image/png','.zip':'application/zip','.md':'text/plain','.task':'application/octet-stream'}
function metadata(folder){
  return validateAvatar(JSON.parse(readFileSync(join(folder,'avatar.json'),'utf8')))
}
function readBody(req,limit){
  return new Promise((resolve,reject)=>{
    let size=0
    const chunks=[]
    req.on('data',chunk=>{
      size+=chunk.length
      if(size>limit){reject(Error('Archivo demasiado grande.'));return}
      chunks.push(chunk)
    })
    req.on('error',reject)
    req.on('end',()=>{
      if(size>limit)return
      try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))}
      catch{reject(Error('JSON incorrecto.'))}
    })
  })
}
export function serve(port=17843,store=join(root,'.pelusa')){
  const address='127.0.0.1:'+port
  const connections=new Set()
  const selection=join(store,'active.txt')
  const library=new Map([['pelusa',{name:'Pelusa'}],['miso',metadata(join(root,'characters/miso'))]])
  if(existsSync(store))for(const entry of readdirSync(store,{withFileTypes:true})){
    if(!entry.isDirectory()||!idPattern.test(entry.name))continue
    try{library.set(entry.name,metadata(join(store,entry.name)))}catch{console.warn('Personaje omitido por datos inválidos',entry.name)}
  }
  let active='pelusa'
  if(existsSync(selection)){
    const saved=readFileSync(selection,'utf8').trim()
    if(library.has(saved)) active=saved
  }
  const catalog=()=>({active,characters:Array.from(library,([id,{name}])=>({id,name}))})
  const mixer=createMixer()
  let last='null',lastRequest=Date.now()
  function emit(payload,event=''){
    for(const client of connections)client.write((event?'event: '+event+'\n':'')+'data: '+payload+'\n\n')
  }
  function choose(id){
    check(library.has(id),'El personaje no está en la biblioteca.')
    mkdirSync(store,{recursive:true})
    writeFileSync(selection+'.new',id)
    renameSync(selection+'.new',selection)
    active=id
    emit(active,'avatar')
  }
  // Only fixed filenames are ever written. Imported manifests cannot point to paths or URLs.
  function save({manifest,images}){
    const data=validateAvatar(manifest)
    const files={}
    for(const k of filesFor(data)){
      check(typeof images?.[k]==='string','Falta '+k+'.png.')
      files[k]=Buffer.from(images[k],'base64')
    }
    verifyImages(files,data)
    const id=randomUUID(),dir=join(store,id)
    mkdirSync(dir,{recursive:true})
    for(const k of filesFor(data))writeFileSync(join(dir,k+'.png'),files[k],{flag:'wx'})
    writeFileSync(join(dir,'avatar.json'),JSON.stringify(data,null,2),{flag:'wx'})
    library.set(id,data)
    choose(id)
  }
  function publish(){
    const current=mixer.view(Date.now())
    const data=JSON.stringify(current.state)
    if(data!==last){last=data;emit(data)}
    return {viewers:connections.size,active,...current}
  }
  const cleanup=setInterval(()=>{
    publish()
    if(process.argv.includes('--desktop')&&!connections.size&&Date.now()-lastRequest>600000)server.close()
  },400)
  const keep=setInterval(()=>{for(const client of connections)client.write(': keepalive\n\n')},12000)
  const server=http.createServer(async(req,res)=>{
    const end=(code,content,type='text/plain')=>{
      res.writeHead(code,{'Content-Type':type+'; charset=utf-8'})
      res.end(content)
    }
    const json=data=>end(200,JSON.stringify(data),'application/json')
    if(req.headers.host!==address)return end(403)
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('X-Frame-Options','DENY')
    const route=req.url.split('?')[0]
    lastRequest=Date.now()
    if(req.method==='POST'){
      if(req.headers.origin!=='http://'+address || req.headers['content-type']!=='application/json')return end(403)
      try{
        if(route==='/pose'){
          const packet=await readBody(req,1024)
          mixer.receive(packet,Date.now())
          const status=publish()
          return Array.isArray(packet)?end(200,String(status.viewers)):json(status)
        }
        if(route==='/api/blink'){
          emit('1','blink')
          return json(true)
        }
        if(route==='/api/active')choose((await readBody(req,256)).id)
        else if(route==='/api/import')save(await readBody(req,Math.ceil(MAX_TOTAL*1.34)+8192))
        else return end(404)
        return json(catalog())
      }catch(error){return end(400,error.code?'No se pudo guardar en la carpeta local.':error.message)}
    }
    if(req.method!=='GET')return end(405)
    if(route==='/profile.js'&&fallbackProfile)return end(200,fallbackProfile,'text/javascript')
    if(route==='/ready')return end(200,'pelusa-obs')
    if(route==='/api/version')return end(200,'pelusa-studio-3')
    if(route==='/api/library')return json(catalog())
    if(route==='/api/status')return json(publish())
    if(route==='/events'){
      res.writeHead(200,{'Content-Type':'text/event-stream',Connection:'keep-alive'})
      res.write('retry: 800\n\nevent: avatar\ndata: '+active+'\n\ndata: '+(last||'null')+'\n\n')
      connections.add(res)
      res.on('close',()=>connections.delete(res))
      return
    }
    const name=route==='/'?'index.html':route.slice(1)
    let file
    if(name==='index.html') file=join(root,'studio/studio.html')
    else if(name==='obs.html') file=join(root,'studio/overlay.html')
    else if(fixed.has(name)) file=join(root,name)
    else{
      const paths=name.split('/')
      const [folder,id,key]=paths
      if(paths.length!==3||folder!=='characters'||!library.has(id)||id==='pelusa')return end(404)
      if(key==='avatar.json')return json(library.get(id))
      if(!filesFor(library.get(id)).some(k=>key===k+'.png'))return end(404)
      file=join(id==='miso'?join(root,'characters'):store,id,key)
    }
    res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream')
    createReadStream(file).on('error',()=>res.headersSent?res.destroy():end(404)).pipe(res)
  })
  server.on('close',()=>{clearInterval(cleanup);clearInterval(keep)})
  server.on('error',err=>{
    console.error(err.code==='EADDRINUSE'?'Ya hay una aplicación usando '+address:err.message)
    clearInterval(cleanup);clearInterval(keep)
    process.exitCode=1
  })
  server.listen(port,'127.0.0.1',()=>console.log('Pelusa Studio · http://'+address+'/'))
  return server
}
