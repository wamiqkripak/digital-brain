// Background Sync can finish a prepared ciphertext upload. No vault keys or user sessions.
const queueName='brain-outbox-v1'
const prefix='brain-upload:'
function transact(id,remove=false){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(queueName,1)
  req.onupgradeneeded=()=>req.result.createObjectStore('jobs')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   const tx=db.transaction('jobs',remove?'readwrite':'readonly')
   const store=tx.objectStore('jobs')
   const op=remove?store.delete(id):store.get(id)
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
async function deliver(id){
 const job=await transact(id)
 if(!job)return
 if(job.until<=Date.now())return transact(id,true)
 const u=new URL(job.signed)
 if(u.protocol!=='https:'||!/^([a-z0-9]{20})\.supabase\.co$/.test(u.host)||!u.pathname.endsWith('/object/upload/sign/brain-v3/'+id)||!u.searchParams.get('token'))return transact(id,true)
 const response=await fetch(u,{method:'PUT',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
  headers:{'Content-Type':'application/octet-stream','Cache-Control':'max-age=0','x-upsert':'true',apikey:job.publishable},body:job.body})
 if(response.ok||[400,401,403,404,413].includes(response.status))return transact(id,true)
 throw Error('Retry encrypted upload later')
}
self.addEventListener('sync',event=>{
 if(event.tag.startsWith(prefix)&&self.navigator.locks){
  const id=event.tag.slice(prefix.length)
  event.waitUntil(self.navigator.locks.request(event.tag,()=>deliver(id)))
 }
})
