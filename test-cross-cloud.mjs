import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import * as v from './src/vault'
import * as cloud from './src/cloudSync'
import * as q from './src/cloudQueue'
Object.assign(window,{v,cloud,q})
function App(){
 const [session,setSession]=useState()
 window.setSession=setSession
 cloud.useCloudSync(session,async(next)=>{window.MERGED=next.items.map(r=>r.title);return true},true)
 return null
}
createRoot(document.body).render(React.createElement(App))
`},define:{'import.meta.env.VITE_SUPABASE_URL':'"https://abcdefghijklmnopqrst.supabase.co"','import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':'"sb_publishable_fixture"'},
 plugins:[{name:'mock',setup(b){b.onResolve({filter:/^@supabase\/supabase-js$/},()=>({namespace:'mock',path:'api'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export function createClient(){return window.api}'}))}}],bundle:true,write:false,format:'esm'})
const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
try{
 const p=await browser.newPage()
 const origin='http://127.0.0.1:4182'
 await p.route('**/*',r=>r.fulfill(r.request().url().endsWith('fixture.js')?{body:bundle.outputFiles[0].text,contentType:'application/javascript'}:{body:'<body><script type="module" src="/fixture.js"></script></body>',contentType:'text/html'}))
 await p.goto(origin)
 await p.waitForFunction(()=>!!window.setSession)
 await p.evaluate(async()=>{
 const user={id:'fake',email:'fixture@example.test'}
 const sample={items:[],preferences:{},removed:['removed']}
 const code=v.recoveryCode(),pass=v.recoveryCode()
 const initial=await v.prepare(pass,code,sample)
 await v.install(initial)
 const unlocked=await v.unlock(initial,pass,true)
 const base=await v.archive(initial)
 const other=await v.save(unlocked,{...sample,items:[{id:'note',title:'Shared fixture',secret:true},{id:'removed',title:'Deleted fixture'}]},'free')
 const blob=await v.archive(other.v)
 const restored=await v.recoverFile(base,code,pass)
 window.s=restored.session
 const store={async list(id,{search}){return {data:[{name:search+'other.brain',updated_at:'fixture'}]}},async download(){return {data:blob}},async createSignedUploadUrl(){return {error:'disabled'}}}
 window.api={auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session:{user,access_token:'mock',refresh_token:'test'}}}}},storage:{from:()=>store}}
 await cloud.connection()
 cloud.signedIn(user)
 setSession({...s,key2:null})
 })
 await p.waitForTimeout(400)
 await p.evaluate(async()=>{await cloud.enableCloud(s);await cloud.setDeviceSync(true)})
 await p.waitForTimeout(1900)
 assert.equal(await p.evaluate(()=>window.MERGED),undefined)
 console.log('PASS No private content pulled while locked')
 await p.evaluate(()=>setSession(s))
 await p.waitForFunction(()=>!!window.MERGED,null,{timeout:12000})
 assert.deepEqual(await p.evaluate(()=>window.MERGED),['Shared fixture'])
 console.log('PASS Other-device encrypted additions merged after private unlock, deletion respected')
 const js=readFileSync('public/brain-sync.js','utf8')
 const result=await p.evaluate(async(js)=>{
  await cloud.disableCloud()
  const store=await new Promise((resolve,reject)=>{const r=indexedDB.open('brain-outbox-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('jobs');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
  const put=(id,job)=>new Promise(resolve=>{const tx=store.transaction('jobs','readwrite');tx.objectStore('jobs').put(job,id);tx.oncomplete=resolve})
  let calls=0
  const deliver=new Function('fetch',js+';return deliver')(async(u,init)=>{if(init.method==='PUT'&&await init.body.text()==='fixture')calls++;return {ok:true}})
  const id='owner/auto-file.brain',j={body:new Blob(['fixture']),until:Date.now()+60000,signed:'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/upload/sign/brain-v3/'+id+'?token=fake'}
  await put(id,j);await deliver(id);await deliver(id)
  await put(id,{...j,until:1});await deliver(id)
  await put(id,{...j,signed:'https://example.test/invalid'});await deliver(id)
  return calls
 },js)
 assert.equal(result,1)
 console.log('PASS Queue handled successful, expired and invalid upload tickets with simulated transport')
}finally{await browser.close()}
