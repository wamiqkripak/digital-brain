import React,{useState} from 'react'
import {archive} from './vault'
import {offer} from './files'
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const ready=/^https:\/\/[a-z]{20}\.supabase\.co$/.test(url)&&key?.startsWith('sb_publishable_')
let client
async function get(){
 if(!ready)throw Error("No dedicated project configured.")
 if(!client){
 const {createClient}=await import('@supabase/supabase-js')
 const storage={getItem:k=>k.endsWith('-code-verifier')?sessionStorage.getItem(k):null,setItem:(k,v)=>{if(k.endsWith('-code-verifier'))sessionStorage.setItem(k,v)},removeItem:k=>sessionStorage.removeItem(k)}
 client=createClient(url,key,{auth:{flowType:'pkce',storage,detectSessionInUrl:false,persistSession:true,autoRefreshToken:true}})
 }
 return client
}
let authSession=null
export async function handleCloudRedirect(){
 if(!ready||location.pathname!=='/'||!sessionStorage.getItem('brain-oauth-pending'))return
 const code=new URL(location.href).searchParams.get('code');if(!code)return
 history.replaceState({},'',location.origin+'/')
 sessionStorage.removeItem('brain-oauth-pending')
 const {data,error}=await(await get()).auth.exchangeCodeForSession(code)
 if(!error)authSession=data.session
}
export function forgetSupabase(){authSession=null;client?.auth.stopAutoRefresh();client=null}
async function storage(){
 if(!authSession)throw Error("Sign into the dedicated project.")
 const db=await get()
 if(authSession.expires_at*1000<Date.now()+60000){
 const {data,error}=await db.auth.refreshSession({refresh_token:authSession.refresh_token})
 if(error)throw Error('Session expired. Reconnect.')
 authSession=data.session
 }
 const {createClient}=await import('@supabase/supabase-js')
 const api=createClient(url,key,{accessToken:async()=>authSession?.access_token||null})
 return {bucket:api.storage.from("brain-v3"),path:authSession.user.id+"/device.brain"}
}
export default function CloudV3({session}){
 const [message,set]=useState(""),[busy,wait]=useState(false)
 async function run(op){wait(true);try{
 if(op==='connect'){
 sessionStorage.setItem("brain-oauth-pending","1")
 const {error}=await(await get()).auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/'}})
 if(error)throw error
 }else {
 const {bucket,path}=await storage()
 if(op==='save'){
 const blob=await archive(session.v)
 if(blob.size>49152000)throw Error('Snapshot exceeds the configured bucket limit.')
 const result=await bucket.upload(path,blob,{contentType:'application/octet-stream',upsert:true})
 if(result.error)throw result.error
 set('Encrypted backup uploaded.')
 }else{
 const {data,error}=await bucket.download(path)
 if(error)throw error
 await offer(data,'supabase-private.brain')
 }
 }
 }catch{set("Backup unavailable. Check the dedicated project, sign-in and storage limits.")}finally{wait(false)}}
 return <section className="linkedAccount"><strong>Supabase · Private backup</strong>
 {!ready?<small>Waiting for a dedicated project. No Supabase uploads are enabled.</small>:authSession?<><small>Replaces your encrypted snapshot. Keep your recovery code offline.</small>
 <button className="sub" disabled={busy} onClick={()=>run('save')}>Back up encrypted vault</button><button className="link" onClick={()=>run('read')}>Download backup</button></>:<button className="googleSign" disabled={busy} onClick={()=>run('connect')}>Sign in with Google</button>}
 {message&&<small>{message}</small>}</section>
}
