// The web controller and OBS use the same transparent layers and renderer.
export async function loadActor(canvas,id,{specs,movement}){
  const {manifest,rects}=specs[id]
  const image=new Image()
  image.src=new URL(id+'.webp',import.meta.url).href
  await image.decode()
  const assets={}
  for(const [part,[x,y,w,h]] of Object.entries(rects)){
    const layer=document.createElement('canvas')
    layer.width=w
    layer.height=h
    layer.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h)
    assets[part]=layer
  }
  return {id,rig:{manifest,assets},canvas,tween:movement()}
}
