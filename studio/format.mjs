// Coordinates are independent of PNG resolution. Left/right are screen directions.
export const VOWELS = ['a','e','i','o','u']
export const MOUTHS = ['reposo', ...VOWELS]
export const SIDES = ['izq','der']
export const PARTS = ['base', 'pupila-izq','pupila-der','parpado-izq','parpado-der', ...MOUTHS]
export const EXTRAS=['cuerpo','manos']
export const filesFor=manifest=>[...PARTS,...(manifest.extras||[])]
export const MAX_TOTAL = 16 * 1024 * 1024
export const MAX_PIXELS = 24000000
export function check(condition, message){
  if(!condition) throw new Error(message)
}
export const clamp = (x,low,high) => Math.max(low,Math.min(x,high))
export function validateName(name){
  check(typeof name==='string' && name.trim().length>0 && name.length<=48 && !/[\x00-\x1F\\/<>:"|?*]/.test(name),'Usa un nombre de 1 a 48 caracteres sin signos de ruta.')
  return name.trim()
}
function tuple(values,length,max,field){
  check(Array.isArray(values) && values.length===length && values.every(x=>Number.isFinite(x) && x>=0 && x<=max),'Coordenadas incorrectas en '+field+'.')
  return values.map(x=>Math.round(x*100)/100)
}
export function validateAvatar(input){
  check(input?.version===1 && input.layers,'Usa un archivo avatar.json de versión 1.')
  const layers={}
  for(const k of PARTS){
    const [x,y,w,h]=tuple(input.layers[k],4,1000,k)
    check(w>=1 && h>=1 && x+w<=1000 && y+h<=1000,'La pieza '+k+' debe quedar dentro del lienzo de 1000 × 1000.')
    layers[k]=[x,y,w,h]
  }
  const pivot=tuple(input.pivot,2,1000,'pivot')
  const art=input.art??'auto'
  check(['auto','pelusa','miso'].includes(art),'Usa auto, pelusa o miso como estilo de articulación.')
  // Old packages placed the CSS pivot at the bottom of the bust.
  if(input.art==null&&pivot[1]>=940){
    pivot[1]=clamp(Math.ceil(Math.max(...MOUTHS.map(k=>layers[k][1]+layers[k][3])))+64,620,935)
  }
  const data={version:1,name:validateName(input.name),art,pivot,travel:tuple(input.travel,2,150,'travel'),layers}
  const extras=input.extras??[]
  check(Array.isArray(extras)&&extras.length<=2&&extras.every(k=>EXTRAS.includes(k))&&new Set(extras).size===extras.length,'Las capas adicionales admitidas son cuerpo y manos.')
  if(extras.length)data.extras=EXTRAS.filter(k=>extras.includes(k))
  return data
}
export function pngSize(bytes,name){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  check(bytes.length>=33 && view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a && view.getUint32(12)===0x49484452,'El archivo '+name+' no es un PNG válido.')
  const width=view.getUint32(16),height=view.getUint32(20)
  check(width>0 && height>0 && width<=4096 && height<=4096,'El tamaño de '+name+' debe estar entre 1 y 4096 px por lado.')
  return {width,height}
}
export function verifyImages(files,manifest={}){
  let total=0,pixels=0
  for(const key of filesFor(manifest)){
    const name=key+'.png'
    const bytes=files[key]
    check(bytes instanceof Uint8Array,'Falta '+name+'.')
    const {width,height}=pngSize(bytes,name)
    if(key==='base'||key==='cuerpo')check(width===height&&width>=256,name+' debe ser cuadrada y medir al menos 256 px por lado.')
    if(key==='manos')check(2*width===3*height&&height>=256,'manos.png debe tener 3 columnas y 2 filas de celdas cuadradas. Usa por ejemplo 1536 × 1024 px.')
    total+=bytes.length
    pixels+=width*height
  }
  check(total<=MAX_TOTAL,'Los PNG deben sumar como máximo 16 MiB.')
  check(pixels<=MAX_PIXELS,'Hay más de 24 megapíxeles en total. Recorta el espacio vacío de las piezas.')
}
// Keep the first nine values compatible with the original controller. No
// camera frames, raw landmarks or personal calibration data go to OBS.
export const GESTURES=['palma','puño','victoria','pulgar','índice']
// Append a fixed vector to tracked poses. Keep 9- and 24-field clients valid.
export const EXPRESSION_KEYS=['smile','jaw','pucker','browdown','browleft','browright','puff','sad','tongue']
const handRanges=[[0,1],[0,1],[0,1],[-80,80],[.7,1.3],[0,GESTURES.length-1]]
const ranges=[[0,5],[1,1.1],[0,1],[-1,1],[-1,1],[0,1],[-20,20],[-30,30],[-24,24],
  [0,1],[0,1],[0,1],...handRanges,...handRanges]
const discrete=new Set([0,2,11,12,17,18,23])
export function isPose(packet){
  if(!Array.isArray(packet)||![9,ranges.length,ranges.length+EXPRESSION_KEYS.length].includes(packet.length))return false
  for(let i=0;i<packet.length;i++){
    const v=packet[i]
    if(i>=ranges.length){
      if(!Number.isInteger(v)||v<0||v>100)return false
      continue
    }
    if(!Number.isFinite(v)||v<ranges[i][0]||v>ranges[i][1]||(discrete.has(i)&&!Number.isInteger(v)))return false
  }
  return true
}
export function encodePose(key,scale,f){
  const packet=[key?MOUTHS.indexOf(key):0,scale,Number(!!f),f?.x||0,f?.y||0,f?.blink||0,f?.roll||0,f?.yaw||0,f?.pitch||0]
  if(f){
    packet.push(f.left??packet[5],f.right??packet[5],Number(f.visible!==false))
    for(let i=0;i<2;i++){
      const h=f.hands?.[i]
      packet.push(...(h?[1,h.x,h.y,h.angle,h.scale,h.gesture]:[0,0,0,0,1,0]))
    }
    if(f.expressions)packet.push(...EXPRESSION_KEYS.map(k=>Math.round(100*clamp(f.expressions[k]||0,0,1))))
  }
  return packet.map(n=>Math.round(n*10000)/10000)
}
export function decodePose(packet){
  if(!isPose(packet))return ['',null,1]
  const [mouth,scale,active,x,y,blink,roll,yaw,pitch,left=blink,right=blink,visible=1]=packet
  const hands=[12,18].map(i=>packet[i]?{
    x:packet[i+1],y:packet[i+2],angle:packet[i+3],scale:packet[i+4],gesture:packet[i+5]
  }:null)
  const face=active?{x,y,blink,roll,yaw,pitch,left,right,visible:!!visible,hands}:null
  if(face&&packet.length>ranges.length)
    face.expressions=Object.fromEntries(EXPRESSION_KEYS.map((key,i)=>[key,packet[ranges.length+i]/100]))
  return [mouth?MOUTHS[mouth]:'',face,scale]
}
