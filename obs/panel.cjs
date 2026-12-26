'use strict'
// OBS opens panel.html from disk. The file discovers a fresh loopback port
// and capability on every script load. No OBS password or public listener.
const fs=require('node:fs')
const path=require('node:path')
const http=require('node:http')
const {randomBytes,randomUUID}=require('node:crypto')
const {importCharacter,thumbnail}=require('./library.cjs')
const {devices}=require('./devices.cjs')
const readline=require('node:readline')

const custom=/^user-[0-9a-f]{32}$/
const maxZip=17*1024*1024+65536
function catalog(root,file){
  const data=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const entries=new Map([['pelusa','Pelusa'],['miso','Miso']])
  for(const {id,name} of data.library||[]){
    if(!custom.test(id)||typeof name!=='string'||!name||name.length>48||/[\x00-\x1f]/.test(name))continue
    if(fs.existsSync(path.join(root,'library',id+'.json')))entries.set(id,name)
  }
  const seen=new Set()
  const characters=Array.from(entries,([id,name])=>{
    let label=name,n=1
    while(seen.has(label))label=name+' ('+(++n)+')'
    seen.add(label)
    return {id,name:label}
  })
  return {active:entries.has(data.character)?data.character:null,characters,status:data.status}
}
async function receive(req,root){
  const size=Number(req.headers['content-length'])
  if(!Number.isInteger(size)||size<1||size>maxZip||req.headers['content-type']!=='application/zip')
    throw Error('Elige un ZIP de Pelusa Studio de hasta 17 MiB.')
  const parts=[]
  let length=0
  for await(const part of req){
    length+=part.length
    if(length>size)throw Error('El ZIP supera el límite.')
    parts.push(part)
  }
  if(length!==size)throw Error('El archivo está incompleto.')
  const tmp=path.join(root,'.panel-'+randomUUID()+'.zip')
  const fd=fs.openSync(tmp,'wx')
  try{
    try{fs.writeFileSync(fd,Buffer.concat(parts))}finally{fs.closeSync(fd)}
    return await importCharacter(tmp,root)
  }
  finally{fs.unlinkSync(tmp)}
}
async function startPanel({root=__dirname,send}){
  const key=randomBytes(32).toString('hex')
  const file=path.join(root,'panel-state.json')
  const link=path.join(root,'panel-session.js')
  const waiting=new Set()
  let state=null,version=0,host,closed=false,importing=false
  const inputs=devices(send,()=>{if(state)publish(state)})
  // Older characters may need their first thumbnail. Generate one at a time
  // so opening a large library cannot start a whole fleet of Edge processes.
  let queue=Promise.resolve()
  function refresh(){
    let next
    try{next=catalog(root,file)}catch{return}
    publish(next)
  }
  function publish(next){
    state={...next,inputs:inputs.snapshot(),version:++version}
    for(const reply of waiting)reply()
  }
  const server=http.createServer(async(req,res)=>{
    function reply(code,obj){
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(obj))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(closed||req.headers.host!==host||req.headers.origin!=='null')return reply(403,{})
    res.setHeader('Access-Control-Allow-Origin','null')
    if(req.method==='OPTIONS'){
      res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST',
        'Access-Control-Allow-Headers':'X-Pelusa, Content-Type','Access-Control-Max-Age':'300'})
      return res.end()
    }
    if(req.headers['x-pelusa']!==key)return reply(403,{})
    try{
      if(req.url==='/meter'||req.url.startsWith('/input/')){
        if(!state||!['GET','POST'].includes(req.method)||(req.method==='GET')!==(req.url==='/meter'))return reply(404,{})
        if(!state.inputs&&req.url!=='/meter')return reply(503,{error:'Esperando los ajustes de OBS.'})
        return inputs.handle(req.method,req.url,reply)
      }
      const watch=req.url.match(/^\/state\?after=(\d+)$/)
      if(req.method==='GET'&&watch){
        if(state&&Number(watch[1])!==version)return reply(200,state)
        if(waiting.size>=8)return reply(429,{})
        const finish=()=>reply(state?200:503,state||{})
        const timer=setTimeout(()=>{waiting.delete(finish);finish()},8000)
        waiting.add(finish)
        res.once('close',()=>{clearTimeout(timer);waiting.delete(finish)})
        return
      }
      const action=req.url.match(/^\/(pick|preview)\/(pelusa|miso|user-[0-9a-f]{32})$/)
      if(action&&state?.characters.some(item=>item.id===action[2])){
        const [,verb,id]=action
        if(verb==='pick'&&req.method==='POST'){
          if(custom.test(id)&&!fs.existsSync(path.join(root,'library',id+'.json'))){
            refresh()
            return reply(404,{error:'Faltan las capas. Vuelve a importar el ZIP.'})
          }
          send('PICK '+id)
          return reply(202,{id})
        }
        if(verb==='preview'&&req.method==='GET'&&custom.test(id)){
          const render=queue.then(()=>closed||res.destroyed?null:thumbnail(id,root))
          queue=render.catch(()=>{})
          const bytes=await render
          if(!bytes||res.destroyed)return
          res.writeHead(200,{'Content-Type':'image/webp'})
          return res.end(bytes)
        }
      }
      if(req.method==='POST'&&req.url==='/import'&&state){
        if(importing)return reply(409,{error:'Ya se está importando un personaje.'})
        importing=true
        try{
          const {id,name}=await receive(req,root)
          if(!closed)send('OK '+id+' '+name)
          return reply(202,{id})
        }catch(e){
          const error=e.code||e.message?.includes('browserType.')?'No se pudo abrir el ZIP local.':
            String(e.message||'ZIP no válido.').slice(0,210)
          return reply(422,{error})
        }finally{importing=false}
      }
      return reply(404,{error:'Este personaje no está disponible.'})
    }catch{if(!res.headersSent)reply(500,{error:'No se pudo cargar la miniatura.'})}
  })
  server.requestTimeout=20000
  server.headersTimeout=5000
  server.maxConnections=32
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',resolve)
  })
  const {port}=server.address()
  host='127.0.0.1:'+port
  const session='window.pelusaSession='+JSON.stringify({port,key})+';\n'
  function close(){
    if(closed)return
    closed=true
    inputs.close()
    fs.unwatchFile(file,refresh)
    server.close()
    server.closeAllConnections()
    // A new collection may already have established its own session.
    try{if(fs.readFileSync(link,'utf8')===session)fs.unlinkSync(link)}catch{}
  }
  try{
    const tmp=link+'.'+randomUUID()+'.tmp'
    fs.writeFileSync(tmp,session,{flag:'wx'})
    try{fs.renameSync(tmp,link)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
    fs.watchFile(file,{interval:100},refresh)
    refresh()
    send('READY')
    return {port,key,close,receive:inputs.receive}
  }catch(error){close();throw error}
}
module.exports={startPanel}
if(require.main===module){
  let instance,heartbeat
  function send(line){
    try{fs.writeSync(1,line+'\n')}
    catch{
      // Let an outstanding import clean its temporary file and release Edge.
      clearInterval(heartbeat)
      instance?.close()
    }
  }
  startPanel({send}).then(panel=>{
    instance=panel
    heartbeat=setInterval(()=>send('.'),600)
    const commands=readline.createInterface({input:process.stdin,crlfDelay:Infinity})
    commands.on('line',line=>{
      try{panel.receive(line)}catch{}
      send('!ack')
    })
    commands.once('close',()=>{clearInterval(heartbeat);panel.close()})
  }).catch(()=>process.exit(1))
}
