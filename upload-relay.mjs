import './env.mjs'
import http from 'node:http'
import {pathToFileURL} from 'node:url'
const limit=49152000
const origin='http://127.0.0.1:4182'
const base=process.env.VITE_SUPABASE_URL // unset: every upload is refused
const name=/^[0-9a-f-]{36}\/auto-[A-Za-z0-9_-]{22}_[0-9a-f-]{36}\.brain$/
export function makeRelay(transport=fetch,wait=14000,port=4185){
 const jobs=new Map()
 async function cancel(id){
  const job=jobs.get(id)
  if(!job)return
  clearTimeout(job.timer)
  job.stopped=true
  if(job.inflight)await job.inflight
  if(jobs.get(id)===job)jobs.delete(id)
 }
 function schedule(id,job,delay){
  job.timer=setTimeout(async()=>{
   if(job.stopped||jobs.get(id)!==job)return
   if(Date.now()>=job.until){jobs.delete(id);return}
   let status=0
   job.inflight=Promise.resolve().then(()=>transport(job.url,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(60000),
    body:job.body,headers:{'Content-Type':'application/octet-stream','cache-control':'max-age=0','x-upsert':'true',apikey:job.key}}))
    .then(res=>{status=res.status;return res.body?.cancel()}).catch(()=>{})
   await job.inflight
   if(job.stopped||jobs.get(id)!==job)return
   if((status>=200&&status<300)||[400,401,403,404,413].includes(status))jobs.delete(id)
   else schedule(id,job,Math.min(120000,delay*2))
  },delay)
  job.timer.unref()
 }
 const server=http.createServer(async(req,res)=>{
  const finish=n=>{res.writeHead(n);res.end()}
  if(req.headers.host!=='127.0.0.1:'+port||req.headers.origin!==origin||req.url!=='/queue')return finish(403)
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Access-Control-Allow-Methods','GET,PUT,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers','content-type,x-brain-slot,x-brain-signed,x-brain-publishable,x-brain-until')
  res.setHeader('Cache-Control','no-store')
  if(req.method==='OPTIONS')return finish(204)
  if(req.method==='GET'){res.end('brain-queue-1');return}
  const id=req.headers['x-brain-slot']
  if(!name.test(id))return finish(400)
  try{
   if(req.method==='DELETE'){await cancel(id);return finish(204)}
   const size=Number(req.headers['content-length'])
   if(req.method!=='PUT'||!Number.isSafeInteger(size)||size>limit||size<8||req.headers['content-type']!=='application/octet-stream')return finish(400)
   const url=new URL(req.headers['x-brain-signed']),key=req.headers['x-brain-publishable'],until=Number(req.headers['x-brain-until'])
   if(url.origin!==base||url.username||url.password||url.pathname!=='/storage/v1/object/upload/sign/brain-v3/'+id||!url.searchParams.get('token')||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)||!Number.isSafeInteger(until)||until<=Date.now()||until>Date.now()+7200000)return finish(400)
   const chunks=[]
   for await(const chunk of req)chunks.push(chunk)
   const body=Buffer.concat(chunks)
   if(body.length!==size||body.toString('ascii',0,4)!=='BRN1')return finish(400)
   if(!jobs.has(id)&&jobs.size>=3)return finish(429)
   await cancel(id)
   const job={url,key,body,until}
   jobs.set(id,job)
   schedule(id,job,wait)
   finish(202)
  }catch{if(!res.headersSent)finish(400)}
 })
 server.on('close',()=>{for(const id of jobs.keys())cancel(id)})
 return server
}
export function startRelay(){
 const server=makeRelay()
 server.on('error',()=>console.warn('Desktop upload queue unavailable'))
 server.listen(4185,'127.0.0.1',()=>console.log('Desktop encrypted upload queue ready'))
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)startRelay()
