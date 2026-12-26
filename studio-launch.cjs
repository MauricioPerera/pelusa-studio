'use strict'
const {spawn}=require('node:child_process')
const {existsSync}=require('node:fs')
const {join}=require('node:path')
const {setTimeout:pause}=require('node:timers/promises')
const port=Number(process.env.PELUSA_PORT||17843)
const url='http://127.0.0.1:'+port+'/'
async function running(){
  try{
    const res=await fetch(url+'api/version',{signal:AbortSignal.timeout(900)})
    if(res.ok && (await res.text())==='pelusa-studio-3')return true
    throw Error('El puerto '+port+' esta ocupado. Cierra la version anterior de Pelusa.')
  }catch(e){
    if(e.cause?.code==='ECONNREFUSED')return false
    throw e
  }
}
function detached(executable,args,hidden){
  const proc=spawn(executable,args,{cwd:__dirname,detached:true,windowsHide:hidden,stdio:'ignore'})
  proc.unref()
  return proc.pid
}
async function main(){
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Puerto no valido.')
  let started
  if(!await running()){
    started=detached(process.execPath,['server.cjs','--desktop'],true)
    for(let i=0;i<40;i++){
      await pause(200)
      if(await running())break
      if(i===39)throw Error('El servidor local no ha respondido.')
    }
  }
  if(process.argv.includes('--server-only')||process.env.PELUSA_NO_BROWSER==='1'){
    if(started)console.log('PELUSA_PID='+started)
    return
  }
  const candidates=[
    join(process.env.PROGRAMFILES||'','Google','Chrome','Application','chrome.exe'),
    join(process.env['PROGRAMFILES(X86)']||'','Microsoft','Edge','Application','msedge.exe'),
    join(process.env.PROGRAMFILES||'','Microsoft','Edge','Application','msedge.exe'),
    join(process.env.LOCALAPPDATA||'','Google','Chrome','Application','chrome.exe')
  ]
  const browser=candidates.find(p=>existsSync(p))
  if(browser)detached(browser,['--app='+url],false)
  else detached('explorer.exe',[url],false)
}
main().catch(err=>{console.error(err.message);process.exitCode=1})
