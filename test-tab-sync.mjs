import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
try{
 const context=await b.newContext()
 const p=await context.newPage()
 const origin='http://127.0.0.1:4182'
 await p.goto(origin+'/?backup=check')
 const state=await p.evaluate(async()=>{
  if(!window.SyncManager||!navigator.serviceWorker||!navigator.locks)return 'unsupported'
  const reg=await navigator.serviceWorker.register('/brain-sync.js')
  await navigator.serviceWorker.ready
  return reg.sync?await navigator.permissions.query({name:'background-sync'}).then(p=>p.state):'unsupported'
 })
 console.log('Background sync permission in clean Brave profile:',state)
 if(state==='granted'){
  const id='fake/test.brain'
  await context.setOffline(true)
  await p.evaluate(async id=>{
   const db=await new Promise(resolve=>{const r=indexedDB.open('brain-outbox-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('jobs');r.onsuccess=()=>resolve(r.result)})
   await new Promise(resolve=>{const tx=db.transaction('jobs','readwrite');tx.objectStore('jobs').put({until:1},id);tx.oncomplete=resolve})
   await (await navigator.serviceWorker.ready).sync.register('brain-upload:'+id)
  },id)
  await p.close()
  await context.setOffline(false)
  await new Promise(resolve=>setTimeout(resolve,6000))
  const inspector=await context.newPage()
  await inspector.goto(origin+'/?backup=check')
  const cleared=await inspector.evaluate(async id=>{
   const db=await new Promise(resolve=>{const r=indexedDB.open('brain-outbox-v1',1);r.onsuccess=()=>resolve(r.result)})
   return new Promise(resolve=>{const r=db.transaction('jobs').objectStore('jobs').get(id);r.onsuccess=()=>resolve(!r.result)})
  },id)
  console.log('Expired fixture removed after tab close and reconnect:',cleared)
  assert(cleared)
  console.log('PASS Browser ran background queue cleanup. No upload or credentials used.')
 }
}finally{await b.close()}
