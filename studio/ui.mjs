export const $=selector=>document.querySelector(selector)
export const all=selector=>Array.from(document.querySelectorAll(selector))
export const icon=name=>'<svg class="i" aria-hidden="true"><use href="/vendor/icons.svg#'+name+'"></use></svg>'
export const paintIcons=()=>all('[data-i]').forEach(el=>{el.outerHTML=icon(el.dataset.i)})
let toastTimer
export function toast(message){
  const n=$('#toast')
  n.textContent=message
  n.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>n.hidden=true,4200)
}
export function notice(message=''){
  $('#notice').textContent=message
  $('#notice').hidden=!message
}
export function download(blob,name){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
export async function copy(input,button){
  const orig=button.innerHTML
  try{
    await navigator.clipboard.writeText(input.value)
    button.innerHTML=icon('Check')+(button.classList.contains('icon')?'':'Copiado')
    setTimeout(()=>button.innerHTML=orig,1700)
  }catch{
    input.focus()
    input.select()
    toast('Pulsa Ctrl + C para copiar.')
  }
}
export function fillRange(range){
  range.style.setProperty('--pct',((range.valueAsNumber-Number(range.min))/(range.max-range.min))*100+'%')
}
export async function request(url,body){
  const res=await fetch(url,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok)throw Error((await res.text())||'No se pudo conectar con Pelusa Studio.')
  return res.json()
}
export const store={
  get(key,fallback=null){
    try{return JSON.parse(localStorage.getItem('ps:'+key))??fallback}catch{return fallback}
  },
  set(key,value){
    try{localStorage.setItem('ps:'+key,JSON.stringify(value))}
    catch{toast('No se pudo guardar en el navegador. Exporta tu perfil antes de cerrar.')}
  }
}
export function showHelp(topic){
  const details={
    help:['Guía rápida','<ol><li>Enciende el <b>micrófono</b> y elige la entrada que mueve el medidor al hablar.</li><li>En <b>Calibrar · 9 s</b>, mide el ruido y tu voz. Para entrenar las vocales, abre <b>Voz</b> y graba la guía de 12 segundos.</li><li>Enciende la <b>cámara</b>, elige tu webcam y pulsa <b>Centrar</b> mirando al frente con los ojos abiertos.</li><li>En <b>Gestos y movimiento</b> calibra cada ojo y prueba las manos. En <b>Expresiones</b> prueba o calibra los gestos, incluida la opción de guiñar con una ceja. Mantén las muñecas visibles. La demo también funciona sin cámara y llega a OBS.</li><li>Prueba las vocales con <b>A E I O U</b> o la barra espaciadora. En Personajes puedes cambiar el avatar.</li><li>Añade la URL de Salida OBS a una fuente de navegador y deja este panel abierto.</li></ol>'],
    obsHelp:['Conectar OBS','<p><b>Panel Personajes en OBS</b></p><p>Para usar el seguimiento al iniciar OBS sin dejar abierto este estudio, abre <b>Configurar OBS.html</b> en la carpeta del ZIP portátil. Sigue los pasos una vez. Apaga aquí las entradas que usará OBS.</p><p><b>Salida desde este estudio</b></p><ol><li>Copia la URL en <b>Salida OBS</b>.</li><li>En OBS, añade una fuente <b>Navegador</b>. Desactiva Archivo local, pega la URL y usa 1080 × 1080.</li><li>Coloca la fuente sobre la captura de pantalla. Evita mostrar el panel de control en el escritorio compartido.</li><li>Deja abierto un solo panel activo. El indicador cuenta las vistas conectadas a la URL, incluida una abierta en el navegador.</li></ol><p>La fuente solo muestra al personaje. El sonido de tu voz se configura en el mezclador de OBS. El seguimiento se activa aquí, por separado.</p>'],
    voiceHelp:['Una toma, un resultado','<p>La guía usa seis tramos de dos segundos. Se mide el ruido y se guardan las características de A, E, I, O y U. Los extremos de cada tramo se descartan para darte tiempo a reaccionar.</p><p>La detección avanza cada 20 ms. El umbral se coloca entre el ruido y la vocal más suave. El perfil incluye cinco patrones espectrales y seis ajustes. El audio se descarga aparte como WAV.</p><p>Para repetir una medición, vuelve a cargar ese mismo WAV, pulsa Analizar guía y compara el resultado. Las tomas nuevas pueden variar con el entorno. La estimación de vocales es aproximada.</p>']
  }
  const [title,html]=details[topic]
  $('#helpBox h2').textContent=title
  $('#helpContent').innerHTML=html+'<a class="tiny textlink" target="_blank" href="/docs/GUIA.md">Abrir manual completo ↗</a>'
  $('#helpBox').showModal()
}
