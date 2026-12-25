import {$,all,icon,copy,download,toast,request,notice} from './ui.mjs'
import {loadRig,thumbnail} from './rig.mjs'
import {createEditor} from './editor.mjs'
import {importRig,exportRig} from './packages.mjs'

function promptText(concept,layout){
  const sample={...layout,art:'auto',name:'Mi personaje'}
  return [
    'Crea un personaje 2D original para Pelusa Studio. Mi concepto es «'+(concept.trim()||'un gatito naranja astronauta con un traje blanco')+'».',
    'Entrega un ZIP con avatar.json y exactamente 11 PNG RGBA de fondo transparente. Sin texto, marcas, damero pintado ni fondo. Mantén diseño, color, cámara frontal e iluminación en todas las piezas. Usa la izquierda y la derecha del espectador.',
    '1. Genera base.png cuadrada de 1024 × 1024, busto completo, cuello centrado abajo, ojos abiertos en blanco sin pupilas y cara sin boca. Deja espacio para la boca y conserva el contorno del pelo. Separa la mandíbula de los hombros mediante un cuello visible. No dibujes manos ni brazos en la base.',
    '2. Usando la base como referencia, genera pupila-izq.png y pupila-der.png (iris, pupila y brillo, sin fondo blanco). Genera parpado-izq.png y parpado-der.png (ojo cerrado opaco que tape por completo el ojo abierto).',
    '3. Genera seis bocas aisladas. reposo.png cerrada, a.png grande y abierta, e.png media y ancha, i.png fina y estirada, o.png redonda y u.png pequeña y fruncida. Conserva la identidad y la dentadura.',
    '4. Si produjiste una hoja de piezas, sepáralas con código en PNG individuales. Recorta márgenes transparentes, menos en la base. Límite total 16 MiB y 24 megapíxeles. No redibujes la cabeza entre bocas.',
    '5. Usa el JSON de ejemplo de abajo como plantilla y adapta las coordenadas a la imagen real con código. Cada caja es [x, y, ancho, alto] en un lienzo virtual de 1000 × 1000 desde la esquina superior izquierda. pivot es el centro de giro en el cuello, travel es el recorrido máximo de pupilas por eje. Las cajas deben caber en el lienzo. Evita que las pupilas se salgan del blanco incluso en diagonal.',
    '6. Mantén art en auto. Pon pivot en la unión de la mandíbula con el cuello. Comprueba por composición de capas el reposo, las cinco vocales, cada guiño, la mirada en las esquinas y la cabeza inclinada. Corrige desplazamientos antes de entregar el ZIP y una vista previa aparte. Si no puedes producir un archivo, explica qué falta.',
    JSON.stringify(sample,null,2)
  ].join('\n\n')
}
export function setupCharacters(actor,onChange){
  const library=$('#library')
  let token=0
  const edit=createEditor(list=>show(list,true))
  const previews=new Map()
  async function show(list,rebuild=false){
    const serial=++token
    if(rebuild){
      library.replaceChildren()
      for(const item of list.characters){
        const button=document.createElement('button')
        button.className='person'
        button.dataset.id=item.id
        const c=document.createElement('canvas')
        c.width=c.height=120;c.className='thumb'
        const label=document.createElement('span')
        label.className='personName'
        label.textContent=item.name
        button.append(c,label)
        button.insertAdjacentHTML('beforeend',icon('Check'))
        library.append(button)
        button.onclick=()=>choose(item.id)
        if(previews.has(item.id))c.getContext('2d').drawImage(previews.get(item.id),0,0)
        else if(item.id!==list.active)preparePreview(c,item.id)
      }
    }
    const rig=await actor.select(list.active)
    if(serial!==token||!rig)return
    $('#avatarName').textContent=rig.manifest.name
    for(const button of library.children){
      const selected=button.dataset.id===list.active
      button.setAttribute('aria-pressed',selected)
      button.querySelector('.i').style.visibility=selected?'visible':'hidden'
      if(selected){
        const c=button.querySelector('canvas')
        thumbnail(c,rig)
        previews.set(list.active,c)
      }
    }
    onChange()
  }
  async function preparePreview(canvas,id){
    try{
      const rig=await loadRig(id)
      thumbnail(canvas,rig)
      previews.set(id,canvas)
    }catch{canvas.title='Imagen no disponible'}
  }
  async function choose(id){
    if(id===actor.id)return
    try{
      library.inert=true
      const list=await request('/api/active',{id})
      await show(list)
      toast('Personaje activo · '+actor.rig.manifest.name)
    }catch(e){toast(e.message)}
    finally{library.inert=false}
  }
  async function refresh(){
    try{await show(await request('/api/library'),true)}
    catch(e){notice('No se pudo cargar la biblioteca. Abre Pelusa Studio desde el lanzador local. '+e.message)}
  }
  $('#refreshLibrary').onclick=refresh
  $('#edit').onclick=()=>{if(actor.rig)edit(actor.rig,true)}
  $('#exportCharacter').onclick=async()=>{
    if(!actor.rig)return
    const rig=actor.rig
    try{
      $('#exportCharacter').disabled=true
      download(await exportRig(rig),rig.manifest.name+'.zip')
    }catch(e){toast(e.message)}
    finally{$('#exportCharacter').disabled=false}
  }
  $('#importCharacter').onclick=()=>$('#packageFile').click()
  $('#packageFile').onchange=async e=>{
    const files=Array.from(e.target.files)
    e.target.value=''
    if(!files.length)return
    notice()
    try{
      $('#importCharacter').disabled=true
      edit(await importRig(files))
    }catch(e){notice(e.message);$('#notice').scrollIntoView({block:'nearest'})}
    finally{$('#importCharacter').disabled=false}
  }
  $('#openPrompt').onclick=async()=>{
    const layout=await request('/characters/miso/avatar.json')
    let step='base'
    const refresh=()=>{
      const idea=$('#concept').value.trim()||'un gatito naranja astronauta con un traje blanco'
      const hints={base:'Guarda la primera imagen como base.png.',sheet:'Adjunta la base como referencia y guarda la segunda imagen como gestos.png.',
        hands:'Opcional. Adjunta la base y guarda la hoja de 3 × 2 como manos.png.',
        body:'Opcional. Reemplaza la base por estas dos capas alineadas. Importa ambas con gestos.png.',
        all:'Para una IA que pueda separar imágenes y entregar archivos. Usa esta opción en lugar de los pasos 1 y 2.'}
      const prompts={
        base:'Genera una sola imagen cuadrada de 1024 × 1024 para la capa base de un VTuber original. Mi concepto es «'+idea+'». Vista frontal simétrica, busto con la cabeza completa, cuello visible centrado bajo la mandíbula y luz fija desde arriba a la izquierda. No dibujes manos ni brazos. Deja un 5 % de margen transparente y encuadra la cara en el centro. Dibuja dos ojos redondos abiertos y vacíos con el blanco y el contorno, SIN iris, SIN pupilas ni brillo. Deja un espacio limpio bajo la nariz, SIN boca ni labios. Las pupilas y la boca se animarán en capas separadas. PNG con transparencia real, sin texto, marcas, fondo ni damero. Entrega base.png.',
        body:'Separa la base adjunta de «'+idea+'» en dos PNG RGBA del mismo tamaño cuadrado. Respeta cada posición, el estilo y la luz. Entrega base.png con SOLO cabeza, pelo, orejas, ojos sin pupilas, sin boca ni cuello y mandíbula completa. Entrega cuerpo.png con SOLO el cuello y torso sin cabeza, brazos o manos. Prolonga el cuello detrás de la cabeza unos 100 px para que quede oculto al inclinarla. Mantén la parte inferior fija. Conserva todos los márgenes transparentes originales. Sin recortar, sin centrar de nuevo, sin sombras de fondo, sin texto ni damero. Superponer las dos capas debe reconstruir el busto original.',
        hands:'Usa la referencia de «'+idea+'» para crear manos.png, hoja PNG RGBA de 1536 × 1024 con fondo transparente real. Divide el espacio en 3 columnas y 2 filas de celdas cuadradas de 512 px sin líneas dibujadas. Una sola pieza por celda, sin cabeza ni cuerpo, sin etiquetas, fondo, sombras exteriores ni damero. Conserva material, luz y escala. Dibuja la misma mano de frente con el pulgar a la derecha de la imagen. Orienta cada mano hacia arriba y coloca el centro de la muñeca en x=256, y=410 de su celda. Deja al menos 24 px de margen y termina la muñeca cerca de y=470. Fila superior de izquierda a derecha, palma abierta, puño cerrado y V de victoria. Fila inferior, pulgar arriba, índice hacia arriba y una manga vertical recta con extremos redondeados de 150 × 440 px centrada sin mano. Se reflejará la hoja para el otro lado.',
        sheet:'Usa la imagen base adjunta de «'+idea+'» como referencia exacta de estilo y luz. Crea gestos.png, una única hoja cuadrada de 1536 × 1536 con nueve piezas aisladas sobre transparencia real, una en el centro de cada celda de una cuadrícula imaginaria de 3 columnas por 3 filas. Deja un 15 % de espacio transparente en todos los bordes de cada celda. No dibujes etiquetas, letras, líneas de cuadrícula ni rasgos adicionales.\n\nFila superior, de izquierda a derecha: boca cerrada en reposo, boca A muy abierta, boca E de apertura media y ancha.\nFila central: boca I estrecha y estirada, boca O redonda, boca U pequeña y fruncida.\nFila inferior: pupila izquierda con iris y reflejo sin el blanco, pupila derecha con el mismo reflejo, UN párpado cerrado opaco que cubra el blanco del ojo completo. El programa usa este párpado para los dos ojos. Cada boca incluye solo los labios y el interior. Sin cabeza, sin nariz, sin damero.',
        all:promptText(idea,layout)
      }
      for(const b of all('[data-prompt]'))b.setAttribute('aria-pressed',b.dataset.prompt===step)
      $('#promptHint').textContent=hints[step]
      $('#prompt').value=prompts[step]
    }
    all('[data-prompt]').forEach(b=>b.onclick=()=>{step=b.dataset.prompt;refresh()})
    $('#concept').oninput=refresh
    refresh()
    $('#promptDialog').showModal()
    $('#concept').focus()
  }
  $('#copyPrompt').onclick=()=>copy($('#prompt'),$('#copyPrompt'))
  return {refresh}
}
