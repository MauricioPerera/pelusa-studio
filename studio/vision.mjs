const bytes=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const url=(s,type)=>URL.createObjectURL(new Blob([bytes(s)],{type}))
let scriptReady
async function assets(){
  if(!window.faceAssets){
    scriptReady??=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.onload=resolve
      script.onerror=()=>{scriptReady=null;script.remove();reject(Error('No se pudo abrir vision-local.js.'))}
      script.src='/vision-local.js'
      document.head.append(script)
    })
    await scriptReady
  }
  return window.faceAssets
}
export async function loadFace(){
  const data=await assets()
  const moduleURL=url(data.module,'text/javascript')
  const wasmLoaderPath=url(data.loader,'text/javascript')
  const wasmBinaryPath=url(data.wasm,'application/wasm')
  try{
    const {FaceLandmarker}=await import(moduleURL)
    return await FaceLandmarker.createFromOptions({wasmLoaderPath,wasmBinaryPath},{
      baseOptions:{modelAssetBuffer:bytes(data.model)},
      runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,
      outputFacialTransformationMatrixes:true
    })
  }finally{
    for(const path of [moduleURL,wasmLoaderPath,wasmBinaryPath])URL.revokeObjectURL(path)
  }
}

// Hand detection runs independently. At most one frame in flight, no stale
// queue to catch up with after a slow inference or a camera change.
export function handDetector(onHands,onState){
  let worker,ready=false,busy=false,last=-Infinity,timer
  const stop=()=>{
    clearTimeout(timer)
    worker?.terminate()
    worker=null
    ready=busy=false
    last=-Infinity
  }
  const fail=error=>{
    console.warn('Manos',error)
    stop()
    onState('error')
  }
  async function start(){
    if(worker)return
    onState('loading')
    try{
      const current=worker=new Worker('/studio/hand-worker.mjs',{name:'Pelusa · Manos'})
      current.onerror=e=>{if(current===worker)fail(e.message)}
      current.onmessage=({data})=>{
        if(current!==worker)return
        if(data.error)return fail(data.error)
        clearTimeout(timer)
        if(data.ready){ready=true;onState('ready');return}
        busy=false
        onHands(data.hands,data.mirror,performance.now())
      }
      const data=await assets()
      if(current!==worker)return
      timer=setTimeout(()=>fail('El modelo tardó demasiado.'),25000)
      current.postMessage({module:data.module,loader:data.loader,wasm:data.wasm})
    }catch(e){fail(e)}
  }
  async function sample(video,now,mirror){
    if(!ready||busy||now-last<59)return
    const current=worker
    busy=true
    last=now
    try{
      const bitmap=await createImageBitmap(video)
      if(current!==worker){bitmap.close();return}
      timer=setTimeout(()=>fail('No hubo respuesta al analizar las manos.'),7000)
      current.postMessage({bitmap,now,mirror},[bitmap])
    }catch(e){if(current===worker)fail(e)}
  }
  return {start,stop,sample}
}
