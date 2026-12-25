import {extractAll} from './dsp.mjs'
self.onmessage=({data})=>{
  try{self.postMessage({frames:extractAll(data)})}
  catch{self.postMessage({error:'No se pudo analizar el audio.'})}
}
