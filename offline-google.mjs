// Desktop OAuth 2.0. Only the local app may exchange a code or renew a grant.
// No cookies or disk writes. Refresh credentials live in the encrypted browser store.
import './env.mjs'
import http from 'node:http'
import {available,infer} from './local-voice.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
let configCache
const host='127.0.0.1:4184',redirect='http://'+host+'/callback',origin='http://127.0.0.1:4182'
const pending=new Map()
const nonce=()=>randomBytes(32).toString('base64url')
const credential=()=>{
 const path=process.env.BRAIN_GOOGLE_DESKTOP||join(process.env.LOCALAPPDATA||process.cwd(),'DigitalBrain','desktop.json')
 if(configCache)return configCache
 try{
 const raw=process.platform==='win32'&&!process.env.BRAIN_GOOGLE_DESKTOP
 ?execFileSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';$env:PSModulePath=Join-Path $PSHOME 'Modules';$s=Get-Content -Raw -LiteralPath (Join-Path $env:LOCALAPPDATA 'DigitalBrain/desktop.dpapi');[Net.NetworkCredential]::new('',(ConvertTo-SecureString $s)).Password"],{windowsHide:true,encoding:'utf8',timeout:45000,stdio:['ignore','pipe','ignore']})
 :readFileSync(path,'utf-8')
 const cfg=JSON.parse(raw).installed
 if(!cfg?.client_id?.endsWith('.apps.googleusercontent.com')||!cfg.client_secret)return
 return configCache={client_id:cfg.client_id,client_secret:cfg.client_secret}
 }catch{}
}
async function exchange(payload){
 const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({...credential(),...payload}),redirect:'error',signal:AbortSignal.timeout(25000)})
 const x=await res.json()
 if(!res.ok||!x.access_token)return {error:x.error==='invalid_grant'?'reconnect':'oauth'}
 return {token:x.access_token,refresh:x.refresh_token,seconds:x.expires_in}
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
 const send=(value,code=200)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}
 if(req.headers.host!==host)return send({},403)
 let url
 try{url=new URL(req.url,'http://'+host)}catch{return send({},400)}
 if(req.method==='GET'&&url.pathname==='/callback'){
 const state=url.searchParams.get('state'),code=url.searchParams.get('code')
 const task=pending.get(state)
 if(!task||task.done||task.busy||task.until<Date.now())return send({},400)
 task.busy=true
 try{task.done=code?await exchange({grant_type:'authorization_code',code,redirect_uri:redirect,code_verifier:task.verifier}):{error:'denied'}}catch{task.done={error:'network'}}
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'})
 res.end('<title>Digital Brain</title><h2>'+(task.done.error?'Access was not granted.':'Google authorization complete.')+'</h2>Return to Digital Brain. You can close this window.')
 return
 }
 if(req.headers.origin!==origin)return send({},403)
 res.setHeader('Access-Control-Allow-Origin',origin)
 res.setHeader('Access-Control-Allow-Headers','Content-Type')
 res.setHeader('Access-Control-Allow-Methods','POST,OPTIONS')
 if(req.method==='OPTIONS')return send({})
 if(url.pathname==='/voice'&&req.method==='POST'&&req.headers['content-type']==='audio/wav'){
  try{const transcript=await infer(req,res);return send({transcript:transcript||''})}catch{return send({transcript:''})}
 }
 if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send({},403)
 try{
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>12000)return send({},413)}
 const data=JSON.parse(body)
 const config=credential()
 if(url.pathname==='/status')return send({ready:!!config,voice:available()})
 if(!config)return send({error:'setup'})
 if(url.pathname==='/begin'){
 const state=nonce(),verifier=nonce(),ticket=nonce()
 pending.set(state,{ticket,verifier,until:Date.now()+600000})
 const q=new URLSearchParams({client_id:config.client_id,redirect_uri:redirect,response_type:'code',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',access_type:'offline',prompt:'consent select_account',scope:'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly'})
 return send({ticket,state,url:'https://accounts.google.com/o/oauth2/v2/auth?'+q})
 }
 if(url.pathname==='/finish'){
 const task=pending.get(data.state)
 if(!task||task.ticket!==data.ticket||task.until<Date.now())return send({error:'expired'})
 if(!task.done)return send({waiting:true})
 pending.delete(data.state)
 return send(task.done)
 }
 if(url.pathname==='/renew'&&typeof data.refresh==='string')return send(await exchange({grant_type:'refresh_token',refresh_token:data.refresh}))
 send({},404)
 }catch{send({error:'network'},400)}
})
setInterval(()=>{for(const [k,x] of pending)if(x.until<Date.now())pending.delete(k)},45000).unref()
server.on('error',e=>{if(e.code!=='EADDRINUSE')throw e})
server.listen(4184,'127.0.0.1',()=>console.log('Desktop Google authorization helper on loopback.'))

