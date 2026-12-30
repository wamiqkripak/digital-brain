import { Capacitor, registerPlugin } from '@capacitor/core'
import {localGrants,saveGrants} from './vault'
import {authorizeWeb,webGoogle} from './googleWeb'
export const native=registerPlugin('BrainGoogle')
const base='http://127.0.0.1:4184'
const live=new Map()
let cycle=new AbortController(), login,selected,prompt
export const signingIn=()=>!!prompt
export const cancelSignIn=()=>prompt?.abort()
export function clearAccounts(){
 prompt?.abort();cycle.abort();cycle=new AbortController()
 live.clear();login=null;selected=null
}
async function bridge(action,body={},signal=cycle.signal){
 const r=await fetch(base+'/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal,credentials:'omit',redirect:'error'})
 const data=await r.json()
 if(data.error)throw Error(({setup:'Windows authorization is not configured.',denied:'Google declined access. Use an account approved for your Google project and select both services.',network:'Cannot reach Google. Check your network and retry.',expired:'Sign-in timed out. Please start again.',oauth:'Google rejected the client or authorization code. Check the desktop OAuth client.'})[data.error]||'Google needs authorization again.')
 return data
}
export const hasDesktop=()=>webGoogle?bridge('status').then(x=>x.ready).catch(()=>false):Promise.resolve(false)
async function desktop(signal){
 const w=window.open("about:blank","_blank","popup,width=550,height=690")
 if(!w)throw Error("Allow sign-in pop-ups in Brave.")
 try{
 const {url,state,ticket}=await bridge('begin',{},signal)
 if(new URL(url).origin!=='https://accounts.google.com')throw Error("Invalid authorization address")
 w.opener=null;w.location.replace(url)
 // Google can sever the popup reference with COOP. Only trust the bridge result.
 for(let i=0;i<210;i++){
 await new Promise(r=>setTimeout(r,1350))
 const result=await bridge('finish',{state,ticket},signal)
 if(!result.waiting)return result
 }
 throw Error('Sign-in timed out. Try again.')
 }finally{if(!w.closed)w.close()}
}
async function verify(value,signal){
 const res=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile?fields=emailAddress',{headers:{Authorization:'Bearer '+value},signal,credentials:'omit',redirect:'error'})
 if(!res.ok)throw Error('Gmail authorization incomplete.')
 const {emailAddress}=await res.json()
 if(!emailAddress)throw Error('Google account unavailable.')
 const drive=await fetch('https://www.googleapis.com/drive/v3/files?pageSize=1&fields=nextPageToken',{headers:{Authorization:'Bearer '+value},signal,credentials:'omit',redirect:'error'})
 if(!drive.ok)throw Error('Drive authorization incomplete.')
 return emailAddress.toLowerCase()
}
function cache(email,grant){live.set(email,{token:grant.token,until:Date.now()+Math.min(3300,Math.max(60,(Number(grant.seconds)||3600)-90))*1000})}
export async function signIn(persistent=true){
 if(prompt)throw Error('Complete or cancel the open Google sign-in first.')
 const controller=prompt=new AbortController()
 const signal=controller.signal
 try{
 const mode=webGoogle?(persistent?'desktop':'temporary'):'android'
 const result=webGoogle?(persistent?await desktop(signal):await authorizeWeb('both',signal)):await native.authorize({service:'both',interactive:true})
 const email=await verify(result.token,signal)
 if(signal.aborted)throw Error("Session closed.")
 if(mode==='desktop'&&!result.refresh)throw Error('Google did not provide a renewal grant. Try adding the account again.')
 cache(email,result)
 login={email,mode,refresh:result.refresh,mail:true,drive:true}
 return email
 }finally{if(prompt===controller)prompt=null}
}
export function pendingLogin(){return login?.email||''}
export async function acceptLogin(session){
 if(!login||!session?.key)return
 const value=login;login=null
 const signal=cycle.signal
 const list=await localGrants(session)
 if(signal.aborted)return
 const old=list.find(x=>x.email===value.email)
 if(old?.mode==='desktop'&&value.mode==='temporary'){selected=old;return}
 const row={...old,...value,mail:old?.mail??true,drive:old?.drive??true}
 await saveGrants(session,[row,...list.filter(x=>x.email!==row.email)])
 if(!signal.aborted)selected=row
}
export function selectAccount(account){selected=account}
export function activeAccount(){return selected}
export function forgetAccount(email){live.delete(email);if(selected?.email===email)selected=null}
export async function getGrant(account,retry=false){
 const {email,mode,refresh}=account
 const old=live.get(email)
 if(!retry&&old?.until>Date.now())return old.token
 const signal=cycle.signal
 const grant=mode==='desktop'?await bridge('renew',{refresh},signal):mode==='android'?await native.authorize({service:'both',interactive:false,email}):null
 if(!grant?.token||await verify(grant.token,signal)!==email||signal.aborted)throw Error('Reconnect this account.')
 cache(email,grant)
 return grant.token
}
export async function googleRead(account,url,signal){
 const u=new URL(url)
 if(u.origin!=='https://gmail.googleapis.com'&&u.origin!=='https://www.googleapis.com')throw Error("Unexpected service")
 const read=async retry=>fetch(url,{credentials:'omit',redirect:'error',signal,headers:{Authorization:'Bearer '+await getGrant(account,retry)}})
 let r=await read(false)
 if(r.status===401)r=await read(true)
 if(!r.ok)throw Error('Google request failed ('+r.status+').')
 return r
}
