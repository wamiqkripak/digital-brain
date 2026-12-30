import React,{useState} from 'react'
import {Capacitor,registerPlugin} from '@capacitor/core'
import {connection,useCloudState} from './cloudSync'
import {spaceId} from './spaces'
const native=registerPlugin('BrainTransfer')
const base=import.meta.env.VITE_SUPABASE_URL
export const mobileReturn='com.digitalbrain.app://auth/callback'
export default function GoogleAccount({disabled=false}){
 const {email,starting}=useCloudState()
 const [pending,wait]=useState(false),[notice,msg]=useState('')
 if(email)return <small role="status">Signed in · {email}</small>
 async function begin(){
  if(pending||disabled||starting)return
  wait(true);msg('')
  try{
   const platform=Capacitor.getPlatform()
   const settings=await fetch(base+'/auth/v1/settings',{cache:'no-store',redirect:'error',headers:{apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}})
   if(!settings.ok)throw Error()
   if(!(await settings.json()).external?.google){msg('Google sign-in is not enabled in the Mumbai project yet.');return}
   const api=await connection()
   const redirectTo=platform==='web'?'http://127.0.0.1:4182/?backup=check':mobileReturn
   const {data,error}=await api.auth.signInWithOAuth({provider:'google',options:{redirectTo,skipBrowserRedirect:true,queryParams:{prompt:'select_account',include_granted_scopes:'false'}}})
   if(error||!data?.url)throw Error()
   const target=new URL(data.url)
   if(target.origin!==base||target.pathname!=='/auth/v1/authorize'||target.searchParams.get('provider')!=='google'||!target.searchParams.get('code_challenge'))throw Error()
   localStorage.setItem('brain-auth-return',JSON.stringify({space:spaceId,at:Date.now()}))
   if(platform==='android')await native.openLogin({url:target.href})
   else if(platform==='ios')window.open(target.href,'_system')
   else window.location.assign(target.href)
  }catch{msg('Could not start Google sign-in. Check your connection and try again.')}
  finally{wait(false)}
 }
 return <div className="googleAccount"><button type="button" className="googleSign" disabled={disabled||pending||starting} onClick={begin}>
 <span aria-hidden="true" className="gLetter">G</span>{pending?'Opening Google…':'Continue with Google'}</button>
 {notice&&<small role="status">{notice}</small>}</div>
}
