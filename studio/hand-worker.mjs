// Classic worker because the bundled MediaPipe WASM loader calls importScripts.
let detector,measure
async function initialize(data){
  const blob=(raw,type)=>{
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(raw):Uint8Array.from(atob(raw),s=>s.charCodeAt(0))
    return URL.createObjectURL(new Blob([bytes],{type}))
  }
  const moduleURL=blob(data.module,'text/javascript')
  const wasmLoaderPath=blob(data.loader,'text/javascript')
  const wasmBinaryPath=blob(data.wasm,'application/wasm')
  try{
    const [{HandLandmarker},{measureHands},response]=await Promise.all([
      import(moduleURL),import('/studio/tracking.mjs'),fetch('/vendor/hand_landmarker.task')
    ])
    if(!response.ok)throw Error('Falta hand_landmarker.task')
    measure=measureHands
    detector=await HandLandmarker.createFromOptions({wasmLoaderPath,wasmBinaryPath},{
      baseOptions:{modelAssetBuffer:new Uint8Array(await response.arrayBuffer())},
      runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.75,
      minHandPresenceConfidence:.75,minTrackingConfidence:.5
    })
  }finally{
    for(const path of [moduleURL,wasmLoaderPath,wasmBinaryPath])URL.revokeObjectURL(path)
  }
}
self.onmessage=async({data})=>{
  const {bitmap,now,mirror}=data
  try{
    if(!bitmap){
      await initialize(data)
      self.postMessage({ready:true})
    }else{
      const result=detector.detectForVideo(bitmap,now)
      self.postMessage({hands:measure(result,bitmap.width/bitmap.height,mirror),mirror})
    }
  }catch(e){self.postMessage({error:String(e)})}
  finally{bitmap?.close()}
}
