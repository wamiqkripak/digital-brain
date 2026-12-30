import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {once} from 'node:events'
process.env.VITE_SUPABASE_URL='https://abcdefghijklmnopqrst.supabase.co'
const {makeRelay}=await import('./upload-relay.mjs')
const id='11111111-1111-4111-8111-111111111111/auto-abcdefghijklmnopqrstuv_22222222-2222-4222-8222-222222222222.brain'
const headers={'x-brain-slot':id,'x-brain-signed':'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/upload/sign/brain-v3/'+id+'?token=mock','x-brain-publishable':'sb_publishable_example','x-brain-until':String(Date.now()+90000),'Content-Type':'application/octet-stream'}
const calls=[]
const server=makeRelay(async (url,init)=>{
 calls.push({closed:p.isClosed(),method:init.method,body:init.body.toString()})
 return new Response(null,{status:calls.length>1?200:503})
},2500,4196)
server.listen(4196,'127.0.0.1');await once(server,'listening')
server.on('request',(r,s)=>s.on('finish',()=>console.log('relay',r.method,s.statusCode,r.headers.origin,r.headers['access-control-request-headers'])))
const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
const p=await b.newPage(),target='http://127.0.0.1:4196/queue'
try{
 const origin='http://127.0.0.1:4182'
 p.on('requestfailed',req=>console.log('Network',req.failure()?.errorText))
 p.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,190))})
 await p.goto(origin+'/?backup=check')
 assert.equal(await p.evaluate(async()=>await fetch('http://127.0.0.1:4185/queue').then(r=>r.status).catch(()=>0)),200)
 console.log('PASS desktop queue reachable from live app')
 await p.goto(origin+'/mark.svg')
 assert.equal((await fetch(target,{headers:{Origin:'http://example.test'}})).status,403)
 assert.equal((await fetch(target,{method:'PUT',headers:{...headers,Origin:origin,'x-brain-signed':'https://example.test'},body:'BRN1-invalid'})).status,400)
 console.log('PASS unauthorized origin and wrong storage target refused')
 const status=await p.evaluate(async({target,headers})=>(await fetch(target,{method:'PUT',headers,body:'BRN1-mock-encrypted-record'})).status,{target,headers})
 assert.equal(status,202)
 await p.close()
 for(let i=0;i<40&&calls.length<2;i++)await new Promise(r=>setTimeout(r,500))
 assert.equal(calls.length,2)
 assert(calls.every(c=>c.closed&&c.method==='PUT'&&c.body==='BRN1-mock-encrypted-record'))
 console.log('PASS Windows queue delivered after Brave tab closed and retried 503 with simulated Supabase destination')
}finally{server.close();await b.close()}
