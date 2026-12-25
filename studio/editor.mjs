import {$,all,toast,request,icon} from './ui.mjs'
import {MOUTHS,PARTS,clamp,check} from './format.mjs'
import {render,useArt} from './rig.mjs'
import {jaw} from './articulation.mjs'
import {demoPose} from './motion-controls.mjs'
import {decodePart,encodeRig} from './packages.mjs'

export function createEditor(onSave){
  const dialog=$('#editor'),canvas=$('#editCanvas'),part=$('#part'),name=$('#editName')
  const err=$('#editError')
  let original,draft,drag=null,loop,serial=0,points=null,showing=''
  const art=$('#artPreset')
  art.onchange=async()=>{
    const target=draft
    const id=serial
    art.disabled=true
    try{
      await useArt(target,art.value)
      if(id!==serial)return
      if(art.value==='miso')target.manifest.pivot=[500,784]
      if(art.value==='pelusa')target.manifest.pivot=[480,858]
      sync()
    }catch(e){err.textContent='No se pudo cargar este estilo.'}
    finally{art.disabled=false}
  }
  const alignButton=$('#align'),hint=$('#editorHint'),normalHint=hint.textContent
  const titles=['Base','Pupila izquierda','Pupila derecha','Párpado izquierdo','Párpado derecho','Boca en reposo','Boca A','Boca E','Boca I','Boca O','Boca U']
  PARTS.forEach((key,i)=>part.add(new Option(titles[i],key)))
  function fields(section,labels,prop){
    const container=$(section)
    labels.forEach((text,i)=>{
      const label=document.createElement('label'),n=document.createElement('input')
      label.textContent=text
      n.type='number'
      n.step='any'
      n.min=prop==='box'&&i>=2?1:0
      n.max=prop==='travel'?150:1000
      n.oninput=()=>{
        if(!n.value||!Number.isFinite(n.valueAsNumber))return
        const row=prop==='box'?box():draft.manifest[prop]
        row[i]=clamp(n.valueAsNumber,Number(n.min),Number(n.max))
        fit()
        draw()
      }
      n.onchange=sync
      label.append(n)
      container.append(label)
    })
  }
  fields('#boxInputs',['Posición X','Posición Y','Ancho','Alto'],'box')
  fields('#travel',['Mirada X ±','Mirada Y ±'],'travel')
  fields('#pivot',['Cuello X','Cuello Y'],'pivot')
  function box(){return draft.manifest.layers[part.value]}
  function fit(){
    const b=box()
    b[0]=clamp(b[0],0,1000-b[2])
    b[1]=clamp(b[1],0,1000-b[3])
  }
  function sync(){
    const values=[...box(),...draft.manifest.travel,...draft.manifest.pivot]
    all('#editor input[type=number]').forEach((n,i)=>n.value=+values[i].toFixed(2))
    draw()
  }
  function alignMode(enabled){
    clearInterval(loop)
    points=enabled?[]:null
    alignButton.innerHTML=enabled?'Cancelar':icon('ScanFace')+'Alinear cara'
    alignButton.setAttribute('aria-pressed',enabled)
    canvas.classList.toggle('align',enabled)
    hint.classList.toggle('active',enabled)
    hint.textContent=normalHint
    all('#editor .fields input,#part,#artPreset,#editTest button,#replace,#resetPart,#saveCharacter').forEach(el=>el.disabled=enabled)
    sync()
  }
  alignButton.onclick=()=>alignMode(!points)
  function place(){
    const layers=draft.manifest.layers
    const centerOf=k=>{
      const [x,y,w,h]=layers[k]
      return [x+w/2,y+h/2]
    }
    const eyes=['parpado-izq','parpado-der'].map(centerOf)
    const scale=clamp((points[1][0]-points[0][0])/Math.max(1,eyes[1][0]-eyes[0][0]),.35,2)
    const mouth=centerOf('reposo')
    for(const k of PARTS.slice(1)){
      const index=MOUTHS.includes(k)?2:k.endsWith('izq')?0:1
      const origin=index===2?mouth:eyes[index]
      const old=layers[k]
      const size=old.slice(2).map(n=>clamp(Math.round(n*scale),1,1000))
      const xy=points[index].map((n,i)=>clamp(Math.round(n+(old[i]-origin[i])*scale),0,1000-size[i]))
      layers[k]=[...xy,...size]
    }
    draft.manifest.travel=draft.manifest.travel.map(n=>clamp(Math.round(n*scale),0,150))
    part.value='reposo'
    alignMode(false)
    hint.textContent='Comprueba la mirada y las vocales. Ajusta cada pieza si lo necesitas.'
  }
  function draw(test){
    clearInterval(loop)
    if(test===showing)test=''
    showing=test||''
    delete canvas.dataset.live
    for(const button of all('[data-test]'))button.setAttribute('aria-pressed',button.dataset.test===showing)
    if(test==='motion'){
      canvas.dataset.live='true'
      const start=performance.now()
      const preview=()=>{
        const pose=demoPose('show',(performance.now()-start)/1000)
        if(pose)render(canvas,draft,'',pose)
        else draw()
      }
      loop=setInterval(preview,33)
      preview()
      return
    }
    if(points){
      const ctx=canvas.getContext('2d')
      ctx.setTransform(1,0,0,1,0,0)
      ctx.clearRect(0,0,1000,1000)
      if(draft.assets.cuerpo)ctx.drawImage(draft.assets.cuerpo,0,0,1000,1000)
      ctx.drawImage(draft.assets.base,...draft.manifest.layers.base)
      ctx.fillStyle='#7cf5cf';ctx.strokeStyle='#161824';ctx.lineWidth=5
      for(const [x,y] of points){
        ctx.beginPath();ctx.arc(x,y,12,0,2*Math.PI);ctx.fill();ctx.stroke()
      }
      hint.textContent=(points.length+1)+'/3 · Pulsa el centro '+['del ojo que ves a la izquierda.','del ojo que ves a la derecha.','de la boca en reposo, debajo de la nariz.'][points.length]
      return
    }
    const k=part.value
    const selected=MOUTHS.includes(k)?k:'reposo'
    const close=k.startsWith('parpado')
    const face={x:test==='left'?-1:test==='right'?1:0,y:0,blink:test?(test==='blink'?1:0):close?1:0}
    if(close&&!test){face.blink=0;face[k.endsWith('izq')?'left':'right']=1}
    render(canvas,draft,selected,face)
    if(test==='voice'){
      let index=0
      const show=()=>{
        render(canvas,draft,MOUTHS[index%MOUTHS.length])
        index++
      }
      show()
      loop=setInterval(show,450)
    }else if(!test){
      const ctx=canvas.getContext('2d')
      ctx.save()
      ctx.lineWidth=4;ctx.strokeStyle='#70ffe2';ctx.setLineDash([14,10])
      ctx.strokeRect(...box())
      const [x,y]=draft.manifest.pivot
      if(!draft.assets.cuerpo){
        ctx.strokeStyle='#fe60c7';ctx.lineWidth=3
        ctx.stroke(jaw(draft.manifest))
      }
      ctx.setLineDash([]);ctx.lineWidth=4;ctx.strokeStyle='#fe60c7'
      ctx.beginPath();ctx.moveTo(x-16,y);ctx.lineTo(x+16,y);ctx.moveTo(x,y-16);ctx.lineTo(x,y+16);ctx.stroke()
      ctx.restore()
    }
  }
  part.onchange=sync
  function move(x,y){
    const b=box()
    b[0]=x;b[1]=y
    fit();sync()
  }
  canvas.tabIndex=0
  canvas.onkeydown=e=>{
    if(points)return
    const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!dir)return
    e.preventDefault()
    const amount=e.shiftKey?10:1
    move(box()[0]+dir[0]*amount,box()[1]+dir[1]*amount)
  }
  canvas.onpointerdown=e=>{
    if(showing){draw();return}
    canvas.focus()
    if(points){
      const rect=canvas.getBoundingClientRect()
      const x=(e.clientX-rect.left)*1000/rect.width,y=(e.clientY-rect.top)*1000/rect.height
      if(points.length===1 && x<=points[0][0]+30){
        err.textContent='El segundo ojo debe estar a la derecha del primero.'
        return
      }
      err.textContent=''
      points.push([x,y])
      if(points.length===3)place()
      else draw()
      return
    }
    canvas.setPointerCapture(e.pointerId)
    drag=[e.clientX,e.clientY,...box()]
  }
  canvas.onpointermove=e=>{
    if(!drag)return
    const scale=1000/canvas.getBoundingClientRect().width
    move(drag[2]+Math.round((e.clientX-drag[0])*scale),drag[3]+Math.round((e.clientY-drag[1])*scale))
  }
  canvas.onlostpointercapture=()=>drag=null
  for(const btn of all('[data-test]'))btn.onclick=()=>draw(btn.dataset.test)
  $('#resetPart').onclick=()=>{
    const k=part.value
    draft.manifest.layers[k]=original.manifest.layers[k].slice()
    draft.assets[k]=original.assets[k]
    sync()
  }
  $('#replace').onclick=()=>$('#pieceFile').click()
  $('#pieceFile').onchange=async e=>{
    const f=e.target.files[0]
    e.target.value=''
    if(!f)return
    const k=part.value,id=serial
    try{
      check(f.size<=16*1024*1024,'La pieza supera el límite de 16 MiB.')
      const asset=await decodePart(new Uint8Array(await f.arrayBuffer()),k)
      if(id!==serial)return
      draft.assets[k]=asset
      err.textContent=''
      sync()
    }catch(e){err.textContent=e.message}
  }
  const save=$('#saveCharacter')
  save.onclick=async()=>{
    err.textContent=''
    save.disabled=true
    try{
      draft.manifest.name=name.value
      const data=encodeRig(draft)
      const list=await request('/api/import',data)
      await onSave(list)
      dialog.close()
      toast('Se guardó '+data.manifest.name+' en tu biblioteca.')
    }catch(e){err.textContent=e.message}
    finally{save.disabled=false}
  }
  dialog.onclose=()=>{serial++;clearInterval(loop);original=draft=drag=null}
  return (rig,copy=false)=>{
    original=rig
    draft={manifest:structuredClone(rig.manifest),assets:{...rig.assets}}
    art.value=draft.manifest.art
    name.value=rig.manifest.name+(copy?' copia':'')
    part.value='reposo'
    err.textContent=''
    alignMode(false)
    dialog.showModal()
    name.focus()
  }
}
