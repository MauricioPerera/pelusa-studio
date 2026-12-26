// OBS WebSocket 5. Only the loopback address is allowed. No credentials in
// the browser-source URL, storage, application logs, or motion messages.
import {eventName} from './frames.js'

async function digest(s){
  const bytes=new TextEncoder().encode(s)
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
}
const unavailable='Abre OBS, habilita su servidor WebSocket y revisa el puerto. Si el navegador pide acceso a la red local, permítelo para conectar.'
const refused='OBS rechazó la contraseña. Cópiala desde Mostrar información de conexión e inténtalo de nuevo.'
const failed='Se perdió la conexión con OBS. Vuelve a conectar para enviar los movimientos.'
export function connectOBS(port,password,signal,onLost){
  return new Promise((resolve,reject)=>{
    if(!Number.isInteger(port)||port<1||port>65535)throw Error('Elige un puerto entre 1 y 65535.')
    if(!window.isSecureContext||window.self!==window.top)throw Error('Abre la web de Pelusa Studio en una pestaña propia con HTTPS.')
    let socket
    try{socket=new WebSocket('ws://127.0.0.1:'+port,'obswebsocket.json')}
    catch{throw Error(unavailable)}
    const pending=new Map()
    let next=0,closed=false,ready=false,started=false
    const timer=setTimeout(()=>finish(unavailable),25000)
    function finish(message){
      if(closed)return
      closed=true
      password=''
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      socket.onclose=socket.onmessage=socket.onerror=null
      if(socket.readyState<2)socket.close()
      for(const {reject,timer} of pending.values()){
        clearTimeout(timer)
        reject(Error(message))
      }
      pending.clear()
      if(!ready)reject(Error(message))
      else if(!signal.aborted)onLost(message)
    }
    const cancel=()=>finish('Conexión cancelada.')
    if(signal.aborted){cancel();return}
    signal.addEventListener('abort',cancel,{once:true})
    function send(op,d){
      if(!closed&&socket.readyState===1)socket.send(JSON.stringify({op,d}))
    }
    // Only finite, acknowledged requests. If OBS is busy, the next frame
    // supersedes the unsent one instead of letting a stream of poses queue.
    function request(requestType,requestData={}){
      return new Promise((resolve,reject)=>{
        if(closed||!ready){reject(Error(failed));return}
        const requestId=String(++next)
        const timer=setTimeout(()=>finish('OBS tardó demasiado en responder. Vuelve a conectar.'),6000)
        pending.set(requestId,{resolve,reject,timer})
        send(6,{requestType,requestId,requestData})
      })
    }
    async function read({data}){
      const {op,d}=JSON.parse(data)
      if(op===0&&!started){
        started=true
        const identify={rpcVersion:1,eventSubscriptions:0}
        if(d.authentication){
          if(!password){finish('Escribe la contraseña del servidor WebSocket de OBS.');return}
          const {salt,challenge}=d.authentication
          identify.authentication=await digest(await digest(password+salt)+challenge)
        }
        password=''
        send(1,identify)
      }else if(op===2&&started&&!ready){
        clearTimeout(timer)
        ready=true
        resolve({request})
      }else if(op===7&&ready){
        const entry=pending.get(d.requestId)
        if(!entry)return
        pending.delete(d.requestId)
        clearTimeout(entry.timer)
        if(d.requestStatus?.result)entry.resolve(d.responseData||{})
        else entry.reject(Object.assign(Error('OBS rechazó la solicitud.'),{code:d.requestStatus?.code}))
      }
    }
    socket.onmessage=event=>read(event).catch(()=>finish('No se pudo identificar el servidor. Usa OBS con WebSocket 5.'))
    socket.onclose=event=>finish(event.code===4009?refused:ready?failed:unavailable)
    socket.onerror=()=>finish(ready?failed:unavailable)
  })
}

// The obs-browser vendor delivers an event to browser sources inside OBS.
// A single string field also works with versions that flatten nested arrays.
export function sendFrame(client,frame){
  return client.request('CallVendorRequest',{
    vendorName:'obs-browser',requestType:'emit_event',
    requestData:{event_name:eventName,event_data:{frame}}
  })
}

const name='Pelusa Studio · Web'
const edge=1080
// Called only from the explicit add button. Never change the transform,
// visibility or URL of a source that was already present in this scene.
export async function addOverlay(client,url){
  const {request}=client
  const {currentProgramSceneName:sceneName}=await request('GetCurrentProgramScene')
  const {baseWidth:w,baseHeight:h}=await request('GetVideoSettings')
  const {inputs}=await request('GetInputList')
  let create
  if(inputs.some(input=>input.inputName===name)){
    const {inputSettings,inputKind}=await request('GetInputSettings',{inputName:name})
    if(inputKind!=='browser_source'||inputSettings?.url!==url)
      throw Error('Ya existe otra fuente con ese nombre. Añade la URL a mano con un nombre diferente.')
    const {sceneItems}=await request('GetSceneItemList',{sceneName})
    const existing=sceneItems.find(item=>item.sourceName===name)
    if(existing)return existing.sceneItemEnabled?'La fuente ya está en «'+sceneName+'».':'La fuente está oculta en «'+sceneName+'». Pulsa el ojo en OBS para mostrarla.'
    create=()=>request('CreateSceneItem',{sceneName,sourceName:name,sceneItemEnabled:false})
  }else{
    create=()=>request('CreateInput',{sceneName,inputName:name,inputKind:'browser_source',
      inputSettings:{url,width:edge,height:edge,is_local_file:false,shutdown:true},sceneItemEnabled:false})
  }
  const {sceneItemId}=await create()
  const target={sceneName,sceneItemId}
  const scale=Math.min(w,h)*.46/edge
  try{
    await request('SetSceneItemTransform',{...target,sceneItemTransform:{
      alignment:10,positionX:Math.round(w*.98),positionY:Math.round(h*.98),scaleX:scale,scaleY:scale
    }})
    await request('SetSceneItemEnabled',{...target,sceneItemEnabled:true})
  }catch{
    throw Error('La fuente se creó en «'+sceneName+'». Revisa su posición y actívala con el ojo en OBS.')
  }
  return 'Fuente añadida a «'+sceneName+'», abajo a la derecha.'
}
