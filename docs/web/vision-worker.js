// Classic worker. MediaPipe loads its WASM bootstrap through importScripts.
// Each worker handles one stream of frames and sends back only pose values.
let detector,measure,filter,face
async function setup({kind,runtime}){
  face=kind==='face'
  const [{FaceLandmarker,HandLandmarker},tools,{modelFile}]=await Promise.all([
    import('./vision/vision.js'),import('./tracking.js'),import('./models.js')
  ])
  const modelAssetBuffer=await modelFile(kind)
  const wasmBinaryPath=URL.createObjectURL(runtime)
  try{
    const files={wasmBinaryPath,wasmLoaderPath:new URL('./vision/loader.js',self.location.href).href}
    const options={runningMode:'VIDEO',baseOptions:{modelAssetBuffer}}
    if(face){
      detector=await FaceLandmarker.createFromOptions(files,{
        ...options,numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true
      })
      measure=tools.measureFace
      filter=tools.faceFilter()
    }else{
      detector=await HandLandmarker.createFromOptions(files,{
        ...options,numHands:2,minHandDetectionConfidence:.75,
        minHandPresenceConfidence:.75,minTrackingConfidence:.5
      })
      measure=tools.measureHands
      filter=tools.handFilter()
    }
  }finally{URL.revokeObjectURL(wasmBinaryPath)}
}
self.onmessage=async({data})=>{
  const {bitmap,now,revision}=data
  try{
    if(data.kind){
      await setup(data)
      self.postMessage({ready:true})
    }else if(data.reset){
      filter.reset()
    }else{
      const features=measure(detector.detectForVideo(bitmap,now),bitmap.width/bitmap.height)
      if(face){
        const pose=features?filter.update(features):null
        if(!features)filter.lost()
        self.postMessage({pose,detected:!!features,revision})
      }else{
        filter.update(features,now)
        self.postMessage({hands:filter.read(now),revision})
      }
    }
  }catch{
    self.postMessage({error:true})
  }finally{bitmap?.close()}
}
