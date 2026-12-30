// Windows only. A locally installed OpenWhispr binary serves one in-memory recording.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { randomBytes } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
const binary=join(process.env.LOCALAPPDATA||'','Programs/OpenWhispr/resources/bin/whisper-server-win32-x64.exe')
const model=process.env.BRAIN_WHISPER_MODEL||join(process.env.LOCALAPPDATA||'','DigitalBrain/ggml-base.bin')
export function available(){return process.platform==='win32'&&existsSync(binary)&&existsSync(model)}
let running=false
async function port(){
 const s=createServer()
 return new Promise((ok,fail)=>s.once('error',fail).listen(0,'127.0.0.1',()=>{
 const n=s.address().port;s.close(()=>ok(n))
 }))
}
export async function infer(req,res){
 if(!available()||running)return
 const chunks=[]
 let size=0
 for await(const part of req){size+=part.length;if(size>680000)return;chunks.push(part)}
 const pcm=Buffer.concat(chunks)
 if(size<50||pcm.toString('ascii',0,4)!=='RIFF'||pcm.toString('ascii',8,12)!=='WAVE'||pcm.readUInt32LE(24)!==16000||pcm.readUInt16LE(34)!==16||pcm.readUInt16LE(22)!==1||running)return
 running=true
 let proc
 const abort=new AbortController()
 const close=()=>{abort.abort();proc?.kill()}
 const timeout=setTimeout(close,65000)
 res.once('close',close)
 try{
 const n=await port(),path='/'+randomBytes(22).toString('hex')
 proc=spawn(binary,['-m',model,'-l','auto','--threads','3','--host','127.0.0.1','--port',String(n),'--inference-path',path,'--public',join(process.env.TEMP,'brain-no-public-'+randomBytes(12).toString('hex'))],{windowsHide:true,stdio:'ignore'})
 proc.once('error',()=>abort.abort())
 proc.once('exit',()=>abort.abort())
 const server='http://127.0.0.1:'+n
 for(let i=0;i<160;i++){
 if(abort.signal.aborted)return
 try{const r=await fetch(server+'/health',{redirect:'error',signal:abort.signal});if(r.status!==503)break}catch{}
 await wait(150)
 }
 const data=new FormData()
 data.append('file',new Blob([pcm],{type:'audio/wav'}),'phrase.wav')
 data.append('response_format','json')
 const r=await fetch(server+path,{method:'POST',body:data,redirect:'error',signal:abort.signal})
 if(!r.ok)return
 const result=await r.json()
 return result.text?.trim()
 }finally{clearTimeout(timeout);res.off('close',close);close();running=false}
}
