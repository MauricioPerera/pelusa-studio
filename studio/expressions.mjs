// The extra marks share the head's transform. All positions are relative to
// the existing eye and mouth layers so older imported rigs also work.
const unit=x=>Math.max(0,Math.min(1,x))
const colors=new WeakMap()
function palette(rig){
  if(colors.has(rig))return colors.get(rig)
  const art=rig.manifest.art
  const yarn=art==='pelusa'
  let ink=yarn?'#183537':art==='miso'?'#512509':'#392443'
  if(!yarn&&art!=='miso'){
    // Use the original mouth's outline color on user-created characters.
    try{
      const canvas=document.createElement('canvas')
      canvas.width=48;canvas.height=24
      const c=canvas.getContext('2d')
      c.drawImage(rig.assets.reposo,0,0,48,24)
      const pixels=c.getImageData(0,0,48,24).data
      const tones=[]
      for(let i=0;i<pixels.length;i+=4)
        if(pixels[i+3]>170)tones.push([pixels[i],pixels[i+1],pixels[i+2]])
      tones.sort((a,b)=>a[0]+a[1]+a[2]-b[0]-b[1]-b[2])
      const sample=tones[Math.floor(tones.length*.2)]
      if(sample&&sample.reduce((a,b)=>a+b,0)<530)ink='rgb('+sample.join(',')+')'
    }catch{}
  }
  const value={ink,yarn}
  colors.set(rig,value)
  return value
}
function stroke(ctx,ink,width,yarn=false){
  ctx.lineCap=ctx.lineJoin='round'
  ctx.lineWidth=width
  ctx.strokeStyle=ink
  ctx.stroke()
  if(yarn){
    ctx.save()
    ctx.translate(0,-width*.16)
    ctx.lineWidth=width*.24
    ctx.strokeStyle='#fff7'
    ctx.setLineDash([width*.17,width*.28])
    ctx.stroke()
    ctx.restore()
  }
}

export function accents(ctx,rig,e){
  if(!e)return
  const {layers}=rig.manifest
  const {ink,yarn}=palette(rig)
  const angry=e.browdown||0,sad=e.sad||0,smile=e.smile||0,puff=e.puff||0
  for(const [side,sign] of [['izq',-1],['der',1]]){
    const [l,t,w,h]=layers['parpado-'+side]
    const x=l+w*.5
    const lift=side==='izq'?e.browleft||0:e.browright||0
    const intensity=Math.max(lift,angry,sad*.82)
    if(intensity>.02){
      ctx.save()
      ctx.translate(x,t+h*(yarn?.09:-.015)-h*.18*lift)
      ctx.scale(sign*w,h)
      ctx.globalAlpha=unit(intensity*1.5)
      ctx.beginPath()
      ctx.moveTo(-.265,.135*angry-.08*sad)
      ctx.quadraticCurveTo(.045,-.13-.06*lift+.07*angry,.285,.02-.12*angry+.10*sad)
      // Give the brow a light rim so it stays legible over a dark fringe.
      if(!yarn&&rig.manifest.art==='auto')stroke(ctx,'#ffffffad',.105)
      stroke(ctx,ink,yarn?.078:.059,yarn)
      ctx.restore()
    }
    if(smile>.04||puff>.04){
      ctx.save()
      const cx=x+sign*w*.39,cy=t+h*.97
      ctx.translate(cx,cy)
      ctx.scale(sign*w,h)
      ctx.globalAlpha=unit(.58*smile+.9*puff)
      const rad=.22+.12*puff
      ctx.save()
      ctx.scale(1,.52+.35*puff)
      const glow=ctx.createRadialGradient(0,0,.008,0,0,rad)
      glow.addColorStop(0,yarn?'#ff8eaaee':'#ff7187d9')
      glow.addColorStop(.64,'#ff718793')
      glow.addColorStop(1,'#ff799600')
      ctx.fillStyle=glow
      ctx.beginPath();ctx.arc(0,0,rad,0,Math.PI*2);ctx.fill()
      ctx.restore()
      if(puff>.05){
        ctx.globalAlpha=puff*.92
        ctx.beginPath()
        ctx.moveTo(.13,-.18)
        ctx.bezierCurveTo(.33,-.08,.27,.17,.09,.22)
        stroke(ctx,ink,.033)
        ctx.beginPath()
        ctx.ellipse(.07,-.085,.062,.034,.48,0,Math.PI*2)
        ctx.fillStyle='#fff9';ctx.fill()
      }
      ctx.restore()
    }
  }
}

// Microphone vowels own the mouth layer during speech. During silence the
// camera can pick a pose, including for rigs with just the original 6 mouths.
export function mouthPose(key,e={}){
  const {smile=0,jaw=0,pucker=0,puff=0,sad=0,tongue=0}=e
  let layer=key||'reposo',sx=1,sy=1,kind='normal'
  if(key){
    sx+=.16*smile-.08*pucker-.07*sad
    sy+=.05*sad-.06*smile
  }else if(tongue>.44){
    layer='a';kind='tongue';sx=.83;sy=.78
  }else if(pucker>.23&&pucker>smile&&pucker>=puff){
    layer=jaw>.52?'o':'u';kind='kiss'
    sx=.99-.17*pucker;sy=.7+.26*pucker
  }else if(puff>.28&&puff>smile){
    kind='puff'
  }else if(jaw>.09){
    layer='a';sx=.82+.16*jaw+.13*smile;sy=.30+.70*jaw
  }else if(sad>.18){
    kind='sad'
  }else if(smile>.16){
    layer='i';sx=.69+.39*smile;sy=.60+.46*smile
  }
  return {layer,sx,sy,kind}
}

export function expressiveMouth(ctx,rig,key,e,alpha){
  const {layer,sx,sy,kind}=mouthPose(key,e)
  const {layers}=rig.manifest
  const [x,y,w,h]=layers[layer],cx=x+w/2
  const {ink,yarn}=palette(rig)
  const [rx,ry,rw,rh]=layers.reposo
  ctx.save()
  ctx.globalAlpha=alpha
  if(kind==='sad'||kind==='puff'||(kind==='kiss'&&!yarn&&layer==='u')){
    ctx.translate(rx+rw/2,ry+rh*.55)
    ctx.beginPath()
    if(kind==='sad'){
      ctx.moveTo(-rw*.44,rh*.22)
      ctx.quadraticCurveTo(0,-rh*(.42+e.sad*.8),rw*.44,rh*.22)
    }else if(kind==='puff'){
      ctx.moveTo(-rw*.23,0)
      ctx.quadraticCurveTo(0,rh*.14,rw*.23,0)
    }else{
      const a=rw*.19,b=rh*(.48+e.pucker*.20)
      ctx.moveTo(-a*.65,-b)
      ctx.bezierCurveTo(a*1.35,-b,a*1.2,-b*.2,0,0)
      ctx.bezierCurveTo(a*1.2,b*.2,a*1.35,b,-a*.65,b)
    }
    stroke(ctx,yarn?'#ed6288':ink,rw*(yarn?.108:.078),yarn)
  }else{
    ctx.translate(cx,y+h*.24)
    ctx.scale(sx,sy)
    ctx.drawImage(rig.assets[layer],-w/2,-h*.24,w,h)
    if(kind==='tongue'){
      ctx.translate(0,h*.39)
      ctx.scale(w,h*(.86+.28*e.tongue))
      ctx.beginPath()
      ctx.moveTo(-.195,0)
      ctx.bezierCurveTo(-.16,-.09,.15,-.09,.195,0)
      ctx.bezierCurveTo(.25,.85,-.25,.85,-.195,0)
      const g=ctx.createLinearGradient(0,0,0,.58)
      g.addColorStop(0,'#c74768');g.addColorStop(.55,'#f77190');g.addColorStop(1,'#ff9aa7')
      ctx.fillStyle=g;ctx.fill()
      stroke(ctx,yarn?'#ab385e':ink,yarn?.025:.04)
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-.015,.13,.002,.24)
      stroke(ctx,'#982a5180',.021)
      ctx.beginPath();ctx.ellipse(-.085,.462,.032,.064,-.43,0,Math.PI*2)
      ctx.fillStyle='#fff7';ctx.fill()
    }
  }
  ctx.restore()
}
