import React,{useState,useEffect} from "react"
import {Capacitor} from '@capacitor/core'
import {localGrants,saveGrants} from './vault'
import {mailPage,drivePage} from './google'
import {collect} from './collection'
import {signIn,acceptLogin,hasDesktop,forgetAccount,selectAccount,activeAccount,pendingLogin,cancelSignIn} from './accounts'
export function GoogleButton({onDone,session}){
 const [available,ready]=useState(Capacitor.getPlatform()==='android'?true:null),[busy,wait]=useState(false),[notice,msg]=useState('')
 useEffect(()=>{if(Capacitor.getPlatform()==="web")hasDesktop().then(ready)},[])
 async function connect(){
 wait(true);msg("")
 try{
 const email=await signIn(available)
 if(session?.key)await acceptLogin(session)
 msg(session?.key?"Connected · "+email:"Google verified. Finish with your local passphrase below.")
 if(!session?.key)document.querySelector('.login input[type=password]')?.focus()
 await onDone?.(email)
 }catch(e){msg(e.name==="AbortError"?"Sign-in stopped.":e.message||"Could not connect.")}finally{wait(false)}
 }
 if(Capacitor.getPlatform()==='ios')return null
 return <><button type="button" className="googleSign" disabled={busy||available===null} onClick={connect}>
 <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M22 12.2c0-.8-.1-1.5-.2-2.2H12v4h5.6a4.9 4.9 0 0 1-2 3.2v2.7h3.5C21 18.1 22 15.4 22 12.2" fill="#4285f4"/><path fill="#34a853" d="M12 22.3c2.8 0 5.2-.9 7-2.5l-3.5-2.7a6.15 6.15 0 0 1-9.3-3.2H2.7v2.8a10.4 10.4 0 0 0 9.3 5.6"/><path fill="#fbbc05" d="M6.2 13.9a6.5 6.5 0 0 1 0-3.9V7.2H2.7a10.4 10.4 0 0 0 0 9.5z"/><path fill="#ea4335" d="M12 5.6c1.6 0 3 .6 4.1 1.6L19.2 4A10.5 10.5 0 0 0 2.7 7.2L6.2 10A6.2 6.2 0 0 1 12 5.6"/></svg>
 {available===null?"Checking Google connection...":busy?"Waiting for Google…":"Connect Gmail and Drive"}</button>
 {busy&&<button className="link" type="button" onClick={cancelSignIn}>Cancel Google sign-in</button>}
 {!session?.key&&!busy&&!pendingLogin()&&<small>Google connects your sources. Your passphrase unlocks this device.</small>}
 <small>{notice||pendingLogin()&&"Google verified. Unlock or create your local brain to finish."||(available===null?"":available?"Connect Gmail and Drive. Automatic private import starts when you unlock private search.":"Session access only until the desktop helper is ready.")}</small></>
}
export default function AccountsPanel({session,start,commit,privateAccess}){
 const [checking,wait]=useState(false),[checks,report]=useState({}),live=React.useRef(false)
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
 async function check(row){
  wait(true);msg('')
  try{
   const results=await Promise.allSettled([mailPage({account:row.email,connection:row,auto:true,probe:true}),drivePage('','',row,1)])
   if(live.current)report(prev=>({...prev,[row.email]:results.map((r,i)=>(i?'Drive':'Gmail')+(r.status==='fulfilled'?' reachable':' unavailable')).join(' · ')+' · '+new Date().toLocaleTimeString()}))
  }finally{if(live.current)wait(false)}
 }
 async function now(){
  wait(true);msg('Checking enabled sources…')
  try{
   const more=await collect(session,commit,()=>live.current&&!document.hidden)
   if(!live.current)return
   await refresh()
   msg(document.hidden?'Paused while hidden.':more?'More pages available. Return to the map to continue.':'Check complete. See each source below.')
  }catch(e){if(live.current)msg(e.message?.startsWith('Could not save')?e.message:'Check paused. Reconnect the affected account.')}
  finally{if(live.current)wait(false)}
 }
 const [rows,show]=useState([]),[selected,choose]=useState(""),[error,msg]=useState('')
 async function refresh(){
 const list=await localGrants(session)
 const first=list.find(r=>r.email===activeAccount()?.email)||list[0]
 show(list);choose(first?.email||'');selectAccount(first)
 }
 useEffect(()=>{refresh().catch(()=>msg('Unlock your vault to load accounts.'))},[session.v?.salt])
 async function update(row,values){
 const next=values?rows.map(x=>x===row?{...x,...values}:x):rows.filter(x=>x!==row)
 show(next)
 try{await saveGrants(session,next)
 if(!values)forgetAccount(row.email)
 await refresh()
 window.dispatchEvent(new Event("accounts-changed"))
 }catch{show(rows);msg('Account settings could not be saved.')}
 }
 return <div className="accounts">
 {!checking&&<GoogleButton session={session} onDone={async()=>{if(session.demo)start();else await refresh()}}/>}
 {!session.demo&&<small>Google sign-in handles backup. Gmail and Drive need read access for each account. {rows.length?'':'No source account connected here.'}</small>}
 {rows.length>0&&(session.key2?<button className="sub" disabled={checking||!rows.some(r=>r.mail||r.drive)} onClick={now}>{checking?'Checking…':'Import one batch now'}</button>:<button className="sub" onClick={privateAccess}>Unlock private search for imports</button>)}
 {rows.map(row=><section key={row.email} className="linkedAccount">
 <strong>{row.email}</strong><small>{row.mode==='temporary'?'Reconnect after lock':'Device connection · auto-renewal'} · {row.issue||'Private imports'}</small>
 <button className="link" onClick={()=>{selectAccount(row);choose(row.email);sessionStorage.removeItem("mailCursor")}}>{selected===row.email?'Selected for browsing':'Use this account'}</button>
 <button className="link" disabled={checking} onClick={()=>check(row)}>Check Gmail and Drive access</button>
 {checks[row.email]&&<small role="status">{checks[row.email]}</small>}
 {['mail','drive'].map(key=><React.Fragment key={key}><label><input type="checkbox" disabled={checking} checked={!!row[key]} onChange={e=>update(row,{[key]:e.target.checked})}/>Auto-save {key==='mail'?'Gmail':'Drive files'}</label>
 {session.key2&&row[key]&&<small>{row[key+'Checked']?new Date(row[key+'Checked']).toLocaleString()+' · '+row[key+'Saved']+' saved in last batch':'Waiting for first check'} · {session.state.items.filter(x=>x.account===row.email&&x.origin?.startsWith(key==='mail'?'gmail:':'drive:')).length} in vault</small>}</React.Fragment>)}
 <label><input type="checkbox" checked={!!row.compact} onChange={e=>update(row,{compact:e.target.checked})}/>Space saver for new imports</label>
 {row.compact&&<small>Keep a searchable excerpt and link. The original stays in Google. If you delete it there, you may lose it.</small>}
 <button className="link" disabled={checking} onClick={()=>update(row,null)}>Disconnect on this device</button>
 </section>)}
 {rows.length>0&&<small>Private search must be unlocked for automatic saving. Close this panel to start. Messages and supported Drive files are imported in batches. Financial and work filters can miss items. Disconnecting leaves saved memories in place.</small>}
 {error&&<p role="status">{error}</p>}
 </div>
}
