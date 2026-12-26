import {check,PARTS,EXTRAS,filesFor,validateAvatar,verifyImages,pngSize,MAX_TOTAL,MAX_PIXELS} from './format.mjs'
import {fromBytes,useArt} from './rig.mjs'

const expected=['avatar.json','gestos.png',...[...PARTS,...EXTRAS].map(k=>k+'.png')]
const sizeLimit=MAX_TOTAL+65536
function readEntry(entry,remaining){
  return new Promise((resolve,reject)=>{
    const blocks=[]
    let length=0
    const reader=entry.internalStream('uint8array')
    reader.on('data',bytes=>{
      length+=bytes.length
      if(length>remaining){
        reader.pause()
        reject(Error('El ZIP descomprimido supera el límite admitido.'))
      }else blocks.push(bytes)
    })
    reader.on('error',()=>reject(Error('El ZIP está dañado.')))
    reader.on('end',()=>{
      const out=new Uint8Array(length)
      let offset=0
      for(const block of blocks){out.set(block,offset);offset+=block.length}
      resolve(out)
    })
    reader.resume()
  })
}
async function contents(files){
  const entries=new Map()
  let remaining=sizeLimit
  function add(path,bytes){
    const name=path.split(/[\\/]/).pop().toLowerCase()
    if(!expected.includes(name))return
    check(!entries.has(name),'Hay dos archivos con el nombre '+name+'. Usa una sola carpeta.')
    check(bytes.length<=remaining,'El personaje supera el límite de 16 MiB.')
    remaining-=bytes.length
    entries.set(name,bytes)
  }
  if(files.length===1&&files[0].name.toLowerCase().endsWith('.zip')){
    check(files[0].size<sizeLimit+1024*1024,'El ZIP es demasiado grande.')
    let zip
    try{zip=await JSZip.loadAsync(await files[0].arrayBuffer())}
    catch{throw Error('ZIP no válido. Usa un ZIP sin contraseña o selecciona los PNG sueltos.')}
    check(Object.keys(zip.files).length<100,'Demasiados archivos en el ZIP.')
    for(const entry of Object.values(zip.files)){
      if(entry.dir||entry.name.includes('__MACOSX')||!expected.includes(entry.name.split('/').pop().toLowerCase()))continue
      add(entry.name,await readEntry(entry,remaining))
    }
  }else{
    for(const f of files){
      check(f.size<=remaining,'Los PNG deben sumar como máximo 16 MiB.')
      add(f.name,new Uint8Array(await f.arrayBuffer()))
    }
  }
  return entries
}
function alphaCheck(img,name){
  const c=document.createElement('canvas')
  c.width=img.width;c.height=img.height
  const ctx=c.getContext('2d')
  ctx.drawImage(img,0,0)
  const data=ctx.getImageData(0,0,c.width,c.height).data
  let clear=false,visible=false
  for(let i=3;i<data.length;i+=4){
    if(data[i]<12)clear=true
    if(data[i]>50)visible=true
    if(clear&&visible)break
  }
  c.width=c.height=0
  check(clear&&visible,name+' debe tener píxeles visibles y fondo transparente real.')
}
export async function decodePart(bytes,key){
  const {width,height}=pngSize(bytes,key+'.png')
  if(key==='base')check(width===height&&width>=256,'La base ha de ser cuadrada, de 256 a 4096 px.')
  let img
  try{img=await fromBytes(bytes)}
  catch{throw Error('No se pudo leer '+key+'.png. Comprueba su formato.')}
  alphaCheck(img,key+'.png')
  return img
}
// 3 x 3 AI atlas. Isolate each cell and trim its transparent margin, never the base.
async function splitSheet(bytes){
  const img=await decodePart(bytes,'gestos')
  check(Math.min(img.width,img.height)>=384,'La hoja de gestos debe medir al menos 384 px por lado.')
  const sheet=document.createElement('canvas')
  sheet.width=img.width;sheet.height=img.height
  const ctx=sheet.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(img,0,0)
  const keys=['reposo','a','e','i','o','u','pupila-izq','pupila-der','parpado-izq']
  const assets={}
  for(const [i,key] of keys.entries()){
    const col=i%3,row=Math.floor(i/3)
    const left=Math.floor(img.width*col/3),top=Math.floor(img.height*row/3)
    const w=Math.floor(img.width*(col+1)/3)-left,h=Math.floor(img.height*(row+1)/3)-top
    const {data}=ctx.getImageData(left,top,w,h)
    let x0=w,y0=h,x1=-1,y1=-1
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(data[(y*w+x)*4+3]<=40)continue
      x0=Math.min(x0,x);x1=Math.max(x1,x)
      y0=Math.min(y0,y);y1=Math.max(y1,y)
    }
    const where='Fila '+(row+1)+', columna '+(col+1)+' ('+key+')'
    check(x1-x0>4&&y1-y0>4,where+' está vacía. Revisa gestos.png.')
    check(x0>=1&&y0>=1&&x1<w-1&&y1<h-1,where+' toca el borde. Pide más espacio transparente entre las piezas.')
    const tile=document.createElement('canvas')
    tile.width=x1-x0+5;tile.height=y1-y0+5
    tile.getContext('2d').drawImage(sheet,left+x0-2,top+y0-2,tile.width,tile.height,0,0,tile.width,tile.height)
    assets[key]=tile
  }
  assets['parpado-der']=assets['parpado-izq']
  return assets
}
export async function importRig(files,{requireLayout=false}={}){
  const map=await contents(files)
  if(requireLayout)check(map.has('avatar.json'),'Falta avatar.json. Alinea y exporta el personaje en Pelusa Studio antes de importarlo en OBS.')
  const atlas=map.has('gestos.png')&&!(requireLayout&&PARTS.every(k=>map.has(k+'.png')))
  const extras=EXTRAS.filter(k=>map.has(k+'.png'))
  const keys=[...(atlas?['base']:PARTS),...extras]
  const missing=keys.filter(k=>!map.has(k+'.png'))
  check(!missing.length,'Faltan piezas PNG · '+missing.join(', ')+'. Para usar dos archivos, selecciona base.png y gestos.png juntos.')
  const bytes=Object.fromEntries(keys.map(k=>[k,map.get(k+'.png')]))
  if(!atlas)verifyImages(bytes,{extras})
  else{
    let pixels=0
    for(const k of [...keys,'gestos']){
      const {width,height}=pngSize(map.get(k+'.png'),k+'.png')
      pixels+=width*height
      if(k==='cuerpo')check(width===height&&width>=256,'cuerpo.png debe ser cuadrada y medir al menos 256 px.')
      if(k==='manos')check(width*2===height*3&&height>=256,'Usa una hoja manos.png de 3 × 2 celdas cuadradas.')
    }
    check(pixels<=MAX_PIXELS,'El personaje y las hojas superan 24 megapíxeles.')
  }
  let manifest
  if(map.has('avatar.json')){
    const json=map.get('avatar.json')
    check(json.byteLength<=65536,'avatar.json supera 64 KiB.')
    try{manifest=validateAvatar(JSON.parse(new TextDecoder().decode(json)))}
    catch(e){throw e instanceof SyntaxError?Error('El JSON de avatar.json no es válido.'):e}
  }else{
    manifest=await (await fetch('/characters/miso/avatar.json')).json()
    manifest.name='Mi personaje'
    manifest.art='auto'
  }
  for(const k of manifest.extras||[])check(extras.includes(k),'Falta '+k+'.png.')
  if(extras.length)manifest.extras=extras
  const assets=atlas?await splitSheet(map.get('gestos.png')):{}
  for(const key of keys)assets[key]=await decodePart(bytes[key],key)
  const rig={manifest,assets}
  if(manifest.art==='pelusa')await useArt(rig,'pelusa')
  return rig
}
export function encodeRig(rig){
  const manifest=validateAvatar(rig.manifest)
  const images={}
  let size=0,pixels=0
  for(const key of filesFor(manifest)){
    const c=document.createElement('canvas'),asset=rig.assets[key]
    c.width=asset.width;c.height=asset.height
    pixels+=c.width*c.height
    check(pixels<=MAX_PIXELS,'Las piezas superan 24 megapíxeles. Reduce su tamaño.')
    c.getContext('2d').drawImage(asset,0,0)
    const b64=c.toDataURL('image/png').split(',')[1]
    size+=b64.length*.75
    check(size<=MAX_TOTAL,'Las piezas procesadas superan 16 MiB. Usa PNG más pequeños.')
    images[key]=b64
    c.width=c.height=0
  }
  return {manifest,images}
}
export function exportRig(rig){
  const zip=new JSZip()
  const {manifest,images}=encodeRig(rig)
  zip.file('avatar.json',JSON.stringify(manifest,null,2))
  for(const key of filesFor(manifest))zip.file(key+'.png',images[key],{base64:true})
  return zip.generateAsync({type:'blob'})
}
