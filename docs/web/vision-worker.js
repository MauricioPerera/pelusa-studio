// Classic worker. MediaPipe loads its WASM bootstrap through importScripts.
// Each worker handles one stream of frames and sends back only pose values.
let detector,measure,filter,face,signals,tuning
async function setup({kind,runtime}){
  face=kind==='face'
  const [{FaceLandmarker,HandLandmarker},tools,{modelFile}]=await Promise.all([
    import('./vision/vision.js'),import('./tracking.js?v=4'),import('./models.js')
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
      const {faceControl}=await import('./face-control.js')
      filter=faceControl(tools.faceFilter)
      signals=(await import('./expression-signal.js')).readExpressionSignals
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
    }else if(data.tuning&&face){
      tuning=data.tuning
      filter.configure(data.tuning,performance.now())
    }else{
      const result=detector.detectForVideo(bitmap,now)
      const features=measure(result,bitmap.width/bitmap.height)
      if(face){
        const expressions=features&&tuning?.expressions?signals(result,bitmap,tuning.tongue):null
        self.postMessage({...filter.update(features,performance.now()),expressions,revision})
      }else{
        filter.update(features,now)
        self.postMessage({hands:filter.read(now),revision})
      }
    }
  }catch{
    self.postMessage({error:true})
  }finally{bitmap?.close()}
}
