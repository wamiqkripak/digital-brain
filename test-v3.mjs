import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
const origin='http://127.0.0.1:4182'
const bridge='http://127.0.0.1:4184'
const run=await build({stdin:{contents:'export * from "./src/accounts";export * from "./src/vault";export * from "./src/collection";export {empty} from "./src/model";',resolveDir:process.cwd()},external:['pdfjs-dist','tesseract.js','@capacitor/share','@capacitor/filesystem'],bundle:true,write:false,format:'esm',define:{'import.meta.env':'{}'}})
const browser=await chromium.launch({executablePath:'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'})
try{
 const page=await browser.newPage()
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.fulfill(r.request().url().endsWith('test.js')?{contentType:'text/javascript',body:run.outputFiles[0].text}:{contentType:'text/html',body:'<!doctype html><title>Test</title>'}):r.abort())
 await page.goto(origin)
 const report=await page.evaluate(async()=>{
 const m=await import('/test.js')
 const v=await m.prepare('example fixture passphrase',m.recoveryCode(),m.empty())
 await m.install(v)
 let s=await m.unlock(v,'example fixture passphrase',true)
 const people=['alpha','beta']
 let calls=0,expires=true,reads=0
 const fakeToken='syntheticREFRESH-'
 window.fetch=async(url,opts)=>{
 const {pathname,searchParams}=new URL(url)
 if(pathname==='/renew'){
 calls++
 return Response.json({token:JSON.parse(opts.body).refresh.slice(fakeToken.length),seconds:3600})}
 const who=opts.headers.Authorization.split(' ')[1]
 if(!people.includes(who))throw Error('invalid fixture')
 const email=who+'@example.test'
 if(pathname.endsWith('/profile'))return Response.json({emailAddress:email})
 if(pathname.endsWith('/messages')){
 if(expires){expires=false;return new Response(null,{status:401})}
 return Response.json({messages:[{id:'id1'}]})}
 if(pathname.endsWith('/messages/id1')){
 reads++
 return Response.json({internalDate:String(Date.now()),raw:btoa('From: Me <'+email+'>\r\nTo: '+email+'\r\nSubject: Trip to London\r\n\r\nPhotos in the park for '+who)})}
 if(pathname.endsWith('/files'))return Response.json({files:[{id:who,name:'travel.txt',modifiedTime:'yesterday',mimeType:'text/plain'},{name:'Paytm wallet.txt',id:'skip'}]})
 if(pathname.endsWith('/files/'+who)){reads++;return new Response('Holiday in London '+who,{headers:{'Content-Type':'text/plain'}})}
 throw Error('unexpected request')
 }
 await m.saveGrants(s,people.map(name=>({email:name+'@example.test',mode:'desktop',refresh:fakeToken+name,mail:true,drive:true,compact:name==='beta'})))
 m.clearAccounts()
 const local=await m.localGrants(s)
 const db=await new Promise(resolve=>{const req=indexedDB.open('brain-local-1');req.onsuccess=()=>resolve(req.result)})
 const disk=await new Promise(resolve=>{const req=db.transaction('vault').objectStore('vault').getAll();req.onsuccess=()=>resolve(JSON.stringify(req.result))})
 db.close()
 let commits=0
 async function commit(state){s=await m.save(s,state);commits++;return true}
 await m.collect(s,commit,()=>true)
 await m.collect(s,commit,()=>true)
 const before=calls
 const lightweight=s.state.items.filter(item=>item.compact)
 if(lightweight.length!==2||lightweight.some(item=>item.asset||item.file||item.text.length>3500||!item.origin))throw Error("Space saver kept original files or lost links")
 m.clearAccounts()
 await m.getGrant(local[0])
 const rows=await m.localGrants(s)
 return {accountCount:local.length,privateOnly:s.state.items.every(i=>i.secret),imports:s.state.items.length,commits,reads,renewBeforeLock:before,renewAfterLock:calls,hidden:!disk.includes(fakeToken)&&!disk.includes('@example.test')&&!(await(await m.archive(s.v)).text()).includes(fakeToken),issues:rows.map(x=>x.issue),blocked:['Paytm','business','bank','stock trading'].every(k=>m.exclude(k)),unlocked:(await m.unlock(s.v,'example fixture passphrase',false)).state.items.length}
 })
 console.log(report)
 assert.deepEqual(report,{accountCount:2,privateOnly:true,imports:4,commits:1,reads:4,renewBeforeLock:3,renewAfterLock:4,hidden:true,issues:['',''],blocked:true,unlocked:0})
 console.log('PASS Simulated two-account Google renewal, 401 recovery, lock, private imports, exclusion, duplicate prevention and local-only encrypted grants')
 console.log('PASS Space saver stores excerpts without original Gmail or Drive binaries')
 const api=(path,data={},originHeader=origin)=>fetch(bridge+path,{method:'POST',headers:{'content-type':'application/json',origin:originHeader},body:JSON.stringify(data)})
 assert.equal((await api('/status',{},'https://example.org')).status,403)
 if((await (await api('/status')).json()).ready){
 const {state,url,ticket}=await(await api('/begin')).json()
 const u=new URL(url)
 assert.equal(u.origin,'https://accounts.google.com')
 assert.equal(u.searchParams.get('code_challenge_method'),'S256')
 assert.equal(u.searchParams.get('access_type'),'offline')
 assert.equal((await(await api('/finish',{state,ticket:'bad'})).json()).error,'expired')
 const denied=await fetch(bridge+'/callback?error=access_denied&state='+state)
 assert.equal(denied.status,200)
 assert.equal((await(await api('/finish',{state,ticket})).json()).error,'denied')
 assert.equal((await(await api('/finish',{state,ticket})).json()).error,'expired')
 console.log('PASS Local authorization helper, offline request, origin restriction, PKCE, denied consent and one-use ticket')
 }
}finally{await browser.close()}
