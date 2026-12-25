// The same-origin files are built from the desktop application's pinned
// MediaPipe assets. Some HTTP servers already decode Content-Encoding.
export async function modelFile(name,signal){
  const response=await fetch(new URL('./vision/'+name+'.gz',import.meta.url),{signal})
  if(!response.ok)throw Error('No se pudo cargar el modelo de seguimiento.')
  const data=new Uint8Array(await response.arrayBuffer())
  if(data[0]!==31||data[1]!==139)return data
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
