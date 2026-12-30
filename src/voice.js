// The recording lives in memory and is discarded when the view closes.
import {Capacitor} from "@capacitor/core"
import {speak} from "./files"
let capture
export function encodeRecording(pcm) {
 const data=new ArrayBuffer(44+2*pcm.length),v=new DataView(data)
 const put=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i))}
 put(0,'RIFF');v.setUint32(4,data.byteLength-8,true);put(8,'WAVEfmt ')
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true)
 v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true)
 put(36,'data');v.setUint32(40,pcm.length*2,true)
 for(let i=0;i<pcm.length;i++)v.setInt16(44+2*i,32767*Math.max(-1,Math.min(1,pcm[i])),true)
 return data
}
async function listenLocal(pcm,signal,onState){
 let peak=.001
 for(const x of pcm)peak=Math.max(peak,Math.abs(x))
 const gain=Math.min(24,.88/peak)
 for(let i=0;i<pcm.length;i++)pcm[i]*=gain
 if(location.origin==='http://127.0.0.1:4182'){
  try{
   onState("OpenWhispr · transcribing on this PC")
   const r=await fetch('http://127.0.0.1:4184/voice',{method:'POST',body:encodeRecording(pcm),headers:{'Content-Type':'audio/wav'},credentials:'omit',redirect:'error',signal})
   const result=await r.json()
   if(result.transcript)return result.transcript
  }catch{if(signal.aborted)return ''}
 }
 if(signal.aborted)return ''
 onState("Transcribing in this app…")
 return (await import('./intelligence')).transcribe(pcm)
}
export function stopVoice(cancel=false){capture?.stop(cancel)}
export async function dictate({onPhrase,onState,continuous=false}){
 if(capture)throw Error("Finish the other recording first.")
 let stream,ctx,proc,source,mute,stopTimer,cancelled=false,stopped=false,queue=Promise.resolve()
 let finish,fail
 const done=new Promise((resolve,reject)=>{finish=resolve;fail=reject})
 let chunks=[],length=0,silence=0,voiced=false,spoken=false
 const controller=new AbortController()
 let baseline=.0007,lastLevel=0
 const meter=x=>document.documentElement.style.setProperty('--mic-level',String(x))
 const release=()=>{
 meter(0)
 clearTimeout(stopTimer)
 if(proc){proc.onaudioprocess=null;proc.disconnect()}
 source?.disconnect();mute?.disconnect();stream?.getTracks().forEach(x=>x.stop())
 if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})
 document.removeEventListener("visibilitychange",hide)
 }
 const hide=()=>{if(document.hidden)stop(true)}
 function flush(){
 const parts=chunks,size=length,hasVoice=voiced
 chunks=[];length=silence=0;voiced=false
 if(!hasVoice||size<1800)return
 queue=queue.then(async()=>{
 if(cancelled)return
 const pcm=new Float32Array(size)
 let offset=0;for(const part of parts){pcm.set(part,offset);offset+=part.length}
 onState(continuous?"Transcribing · still listening":"Transcribing on device…")
 const words=await listenLocal(pcm,controller.signal,onState)
 if(!cancelled&&words){spoken=true;onPhrase(words)}
 if(!cancelled&&!stopped)onState("Listening…")
 }).catch(()=>{if(!cancelled){cancelled=true;release();fail(Error("Speech model unavailable. Check available memory."))}})
 }
 function stop(discard=false){
 if(discard){cancelled=true;controller.abort()}
 if(stopped)return
 stopped=true;release()
 if(discard){finish();return}
 flush()
 queue.then(()=>{if(spoken||cancelled)finish();else fail(Error("No speech detected. Check your microphone."))})
 }
 capture={stop}
 document.addEventListener("visibilitychange",hide)
 try{
 onState("Starting microphone…")
 if(Capacitor.getPlatform()==="android"&&!continuous){
 try{const words=await speak();if(!cancelled&&words){onPhrase(words);return}}catch(e){if(/denied/i.test(e.message))throw e}
 }
 if(cancelled||stopped)return
 if(!navigator.mediaDevices?.getUserMedia)throw Error("Microphone unavailable on this device.")
 ctx=new AudioContext({sampleRate:16000})
 await ctx.resume()
 try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,channelCount:1,noiseSuppression:true,autoGainControl:true},video:false})}
 catch(e){throw Error(e.name==='NotAllowedError'?'Allow microphone access in Brave or system settings.':'No microphone available. Check your input device.')}
 if(cancelled||stopped)return
 source=ctx.createMediaStreamSource(stream)
 proc=ctx.createScriptProcessor(2048,1,1)
 mute=ctx.createGain();mute.gain.value=0
 proc.onaudioprocess=e=>{
 const samples=new Float32Array(e.inputBuffer.getChannelData(0))
 let energy=0
 for(const x of samples)energy+=x*x
 const rms=Math.sqrt(energy/samples.length)
 if(!voiced&&rms<.009)baseline=.93*baseline+.07*rms
 const active=rms>Math.max(.0012,Math.min(.008,baseline*2.6))
 lastLevel=Math.max(lastLevel*.55,Math.min(1,rms*48));meter(lastLevel)
 if(active){silence=0;voiced=true}else silence+=samples.length
 chunks.push(samples);length+=samples.length
 if(!voiced&&chunks.length>6)length-=chunks.shift().length
 if(length>=16000*20||(voiced&&silence>=16000*1.45)){
 if(continuous)flush();else stop()
 }
 }
 source.connect(proc);proc.connect(mute);mute.connect(ctx.destination)
 onState("Listening…")
 stopTimer=setTimeout(()=>stop(),continuous?180000:25000)
 await done
 }finally{release();capture=null;onState("")}
}
