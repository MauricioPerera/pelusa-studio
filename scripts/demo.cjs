const run=require('../tests/browser.cjs')
const fs=require('node:fs')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const fps=30
const path='dist/Gestos-Pelusa-y-Miso.mp4'
const preview=process.argv.includes('--still')
fs.mkdirSync('dist',{recursive:true})
run(async({page:p,open})=>{
  await open()
  await p.evaluate(async()=>{
    const {render,loadRig}=await import('/studio/rig.mjs')
    const {demoPose}=await import('/studio/motion-controls.mjs')
    const {movement}=await import('/studio/movement.mjs')
    const actors=await Promise.all(['pelusa','miso'].map(async(id)=>{
      const rig=await loadRig(id),canvas=document.createElement('canvas')
      canvas.dataset.live='true';canvas.width=canvas.height=850
      return {rig,canvas,animation:movement()}
    }))
    const asset=async src=>{const i=new Image();i.src=src;await i.decode();return i}
    const [logo,stars]=await Promise.all(['/studio/brand.svg','/studio/stars.svg'].map(asset))
    const make=()=>{
      const c=document.createElement('canvas')
      c.width=1280;c.height=720
      return c.getContext('2d')
    }
    const bg=make(),ctx=make()
    const paint=bg.createLinearGradient(0,72,0,720)
    paint.addColorStop(0,'#3b3172')
    paint.addColorStop(.68,'#7960bd')
    paint.addColorStop(1,'#9e7cda')
    bg.fillStyle=paint;bg.fillRect(0,0,1280,720)
    for(const x of [328,952]){
      const light=bg.createRadialGradient(x,620,5,x,620,548)
      light.addColorStop(0,'#e5d3ff');light.addColorStop(1,'#b5a0ff00')
      bg.fillStyle=light;bg.fillRect(0,0,1280,720)
    }
    bg.drawImage(stars,0,28,1280,827)
    bg.fillStyle='#13131e';bg.fillRect(0,0,1280,82)
    bg.drawImage(logo,32,17,48,48)
    bg.textBaseline='middle';bg.fillStyle='#ffffff'
    bg.font='bold 30px "Segoe UI",sans-serif';bg.fillText('Pelusa',95,41)
    bg.font='30px "Segoe UI",sans-serif';bg.fillStyle='#d0cce7'
    bg.fillText('Studio',105+bg.measureText('Pelusa').width+4,41)
    bg.fillStyle='#ada6c5'
    bg.font='500 20px "Segoe UI",sans-serif';bg.textAlign='right';bg.fillText('Gestos y movimiento',1242,41)
    bg.textAlign='center'
    for(const [i,name] of ['Pelusa','Miso'].entries()){
      const cx=i?952:328
      bg.beginPath();bg.roundRect(cx-59,115,118,40,20)
      bg.fillStyle='#1d173b70';bg.fill();bg.strokeStyle='#ffffff4d';bg.stroke()
      bg.fillStyle='#f4efff';bg.font='600 21px "Segoe UI",sans-serif';bg.fillText(name,cx,134)
    }
    window.pic=(time,png=false)=>{
      const t=time-2
      const tilt=Math.sin(Math.PI*time)*Math.sin(Math.PI*time/2)
      const pose=t>=0?demoPose('show',t):{x:tilt*.56,yaw:tilt*18,roll:tilt*13,pitch:5*Math.sin(2*Math.PI*time)}
      ctx.drawImage(bg.canvas,0,0)
      const labels=['Cabeza independiente','Guiño izquierdo','Guiño derecho','Palma abierta','Puño','V de victoria','Pulgar arriba','Índice','Reposo']
      const k=[.32,1.22,2.29,3.33,4.26,5.19,6.12,7.31].filter(v=>t>=v).length
      ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillStyle='#7cf5cf';ctx.font='600 23px "Segoe UI",sans-serif'
      ctx.fillText(labels[k],640,39)
      for(const [i,actor] of actors.entries()){
        const {canvas,rig,animation}=actor
        const {pose:state}=animation.sample(pose,time*1000)
        render(canvas,rig,'',state)
        ctx.drawImage(canvas,i?641:17,96,622,622)
      }
      ctx.fillStyle='#7cf5cf';ctx.fillRect(0,78,1280*Math.min(1,time/9.8),4)
      return ctx.canvas.toDataURL(png?'image/png':'image/jpeg',.975).split(',')[1]
    }
  })
  if(preview){
    const image=await p.evaluate(()=>{for(let t=6.17;t<6.5;t+=.1)pic(t);return pic(6.56,true)})
    fs.writeFileSync('build/pair.png',Buffer.from(image,'base64'))
    return
  }
  const video=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-preset','medium','-crf','16','-movflags','+faststart',path],
    {stdio:['pipe','ignore','inherit'],windowsHide:true})
  const finished=once(video,'close')
  try{
    for(let i=0;i<10*fps;i++){
      const data=await p.evaluate(t=>pic(t),i/fps)
      if(!video.stdin.write(Buffer.from(data,'base64')))await once(video.stdin,'drain')
    }
  }finally{video.stdin.end()}
  const [code]=await finished
  if(code!==0)throw Error('FFmpeg · '+code)
  console.log('Demo ·',path,fs.statSync(path).size)
}).catch(e=>{console.error(e);process.exitCode=1})
