import {openDB} from 'idb'
import {Capacitor,registerPlugin} from '@capacitor/core'
const phone=Capacitor.getPlatform()==='android'
const native=registerPlugin('BrainTransfer')
async function queueAndroid(id,job,active){
 const {ticket}=await native.begin({id,signed:job.signed,until:job.until,publishable:job.publishable})
 try{
  for(let offset=0;offset<job.body.size;offset+=196608){
   if(!active())return false
   const bytes=new Uint8Array(await job.body.slice(offset,offset+196608).arrayBuffer())
   let raw=''
   for(let n=0;n<bytes.length;n+=16384)raw+=String.fromCharCode(...bytes.subarray(n,n+16384))
   await native.append({ticket,chunk:btoa(raw)})
  }
  if(!active())return false
  await native.finish({ticket,size:job.body.size})
  return true
 }finally{await native.discard({ticket}).catch(()=>{})}
}
const prefix='brain-upload:'
const openQueue=()=>openDB('brain-outbox-v1',1,{upgrade(db){db.createObjectStore('jobs')}})
let registration
const endpoint='http://127.0.0.1:4185/queue'
let desktop=false
export function backgroundLabel(){
 if(phone)return 'Android will retry prepared uploads when a network is available.'
 return desktop?'Windows can finish queued uploads while the local server runs.':'This browser can retry queued uploads after the tab closes.'
}
async function removeDesktop(id){
 const r=await fetch(endpoint,{method:'DELETE',headers:{'x-brain-slot':id},redirect:'error',credentials:'omit'})
 if(!r.ok)throw Error('Desktop queue unavailable')
}
export function exclusive(id,task){
 return navigator.locks?navigator.locks.request(prefix+id,task):task()
}
export async function backgroundReady(){
 if(phone)return Capacitor.isPluginAvailable('BrainTransfer')
 if(!navigator.locks||location.origin!=='http://127.0.0.1:4182')return false
 try{
  const r=await fetch(endpoint,{signal:AbortSignal.timeout(3000),redirect:'error',credentials:'omit'})
  if(r.ok&&await r.text()==='brain-queue-1'){desktop=true;return true}
 }catch{}
 if(!('serviceWorker' in navigator)||!window.SyncManager)return false
 try{
  if((await navigator.permissions.query({name:'background-sync'})).state==='denied')return false
  if(!registration)registration=await navigator.serviceWorker.register('/brain-sync.js')
  return !!registration.sync
 }catch{return false}
}
export async function clearJob(id){
 if(phone)return native.cancel({id})
 if(desktop)await removeDesktop(id)
 const db=await openQueue()
 try{await db.delete('jobs',id)}finally{db.close()}
}
export async function enqueue(id,job,active){
 if(phone)return exclusive(id,()=>queueAndroid(id,job,active))
 if((!desktop&&!registration?.sync)||!active()||job.until<=Date.now())return false
 return exclusive(id,async()=>{
  if(!active())return false
  if(desktop){
   const r=await fetch(endpoint,{method:'PUT',redirect:'error',credentials:'omit',body:job.body,headers:{
    'Content-Type':'application/octet-stream','x-brain-slot':id,'x-brain-until':String(job.until),
    'x-brain-signed':job.signed,'x-brain-publishable':job.publishable}})
   return r.ok
  }
  const db=await openQueue()
  try{
   await db.put('jobs',job,id)
   if(!active()){await db.delete('jobs',id);return false}
   await registration.sync.register(prefix+id)
   return true
  }catch{await db.delete('jobs',id);return false}finally{db.close()}
 })
}
