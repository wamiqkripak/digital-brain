import React,{useState,useEffect,useRef} from 'react'
import {archive} from './vault'
import {offer} from './files'
import {spaceTitle} from './spaces'
import {Cloud,ShieldCheck} from 'lucide-react'
import {activeUser,connection,ready,signedIn,generation,useCloudState,enableCloud,disableCloud,checkRecovery} from './cloudSync'
import './cloud.css'
import {sendLink,setDeviceSync,verifyAutomatic} from './cloudSync'
import GoogleAccount from './GoogleAccount'
export default function CloudBackup({session,onContinue}){
 const [email,emailSet]=useState(''),[pass,passSet]=useState(''),[info,msg]=useState(''),[busy,wait]=useState(false),[files,list]=useState([]),[passed,verify]=useState(false)
 const {email:who,starting,status,last,enabled,background,deviceInfo,deviceSync}=useCloudState()
 const live=useRef(true)
 const [passwordMode,changeMode]=useState(false)
 const [alternative,showAlternative]=useState(false)
 const [sent,setSent]=useState(false)
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
 useEffect(()=>{
  if(!onContinue)return
  const params=new URLSearchParams(location.search),code=params.get('code')
 if(!code&&!params.has('error'))return
 params.delete('code');params.delete('error');params.delete('error_description');params.delete('error_code')
 history.replaceState(null,'',location.pathname+'?'+params.toString())
  if(code)run('return',code)
 else msg('Sign-in was cancelled or expired. You can try again.')
 },[])
 if(!ready)return <small>Configure a dedicated backup project to use cloud backups.</small>
 async function run(op,file){
 if(busy)return
 const serial=generation()
 const active=()=>serial===generation()&&live.current
 wait(true);msg('')
 try{
 const api=await connection()
 if(!active())return
 if(!who){
 if(op==='email'){
  if(!email.trim()){msg('Enter your email address.');return}
  try{await sendLink(api,email.trim());if(active()){setSent(true);msg('Open the newest email from Supabase and click its link in this Brave profile on this PC. The test will start automatically.')}}
  catch(e){if(active())msg(e.status===429?'Email limit reached. Wait before requesting another link.':e.code==='email_address_not_authorized'?'Use the email you used to create the Supabase project.':e.message||'Could not send a link. Check your connection.')}
  return
 }
 if(op==='return'){
  const r=await api.auth.exchangeCodeForSession(file)
  if(!active())return
  if(r.error||!r.data.session){msg('Sign-in could not finish. Please retry in the same browser or app.');return}
  signedIn(r.data.user);op='check'
 }else{
 if(!email.trim()||pass.length<12){msg("Enter an email and a separate cloud password of at least 12 characters.");return}
 const data={email:email.trim(),password:pass}
 passSet('')
 const r=op==='create'?await api.auth.signUp(data):await api.auth.signInWithPassword(data)
 if(!active())return
 if(r.error){msg(r.error.message);return}
 if(!r.data.session){msg('Open the confirmation email. Once verified, return here and sign in.');return}
 signedIn(r.data.user)
 if(!onContinue){msg('Connected to private storage in Mumbai.');return}
 op='check'
 }
 }
 const user=activeUser()
 if(op==='check'){
 verify(false)
 await checkRecovery()
 if(active()){verify(true);msg('Passed. The downloaded sample was decrypted and matched the original note.')}
 return
 }
 if(op==='disconnect'){await disableCloud(true);verify(false);list([]);wait(false);return}
 if(!user||!session?.key||session.demo)throw Error()
 if(op==='enable'){await enableCloud(session);return}
 if(op==='compare'){const report=await verifyAutomatic(session);if(active())msg(report);return}
 if(op==='devices'){await setDeviceSync(!deviceSync);return}
 if(op==='disable'){await disableCloud();msg('Automatic backup is off. Existing backups are unchanged.');return}
 const bucket=api.storage.from('brain-v3')
 const folder=user.id
 if(op==='save'){
 const body=await archive(session.v)
 if(body.size>49152000){msg('This snapshot exceeds the 49.15 MB limit. Export a local backup instead.');return}
 const id=session.v.rs.replace(/[^a-zA-Z0-9_-]/g,'')
 if(!active()||!id)return
 const r=await bucket.upload(folder+'/vault-'+id+'.brain',body,{upsert:true,contentType:'application/octet-stream'})
 if(r.error)throw r.error
 if(active()){msg('Encrypted backup saved. Keep your recovery code separately.');list([])}
 }else if(op==='list'){
 const r=await bucket.list(folder,{limit:100,sortBy:{column:'updated_at',order:'desc'}})
 if(r.error)throw r.error
 const names=r.data.filter(f=>/^[a-zA-Z0-9_-]+\.brain$/.test(f.name))
 if(active()){list(names);msg(names.length?'Choose a snapshot to download and restore in a separate vault.':'No backups yet.')}
 }else if(op==='download'&&files.includes(file)){
 const r=await bucket.download(folder+'/'+file.name)
 if(r.error)throw r.error
 if(active())await offer(r.data,file.name)
 }
 }catch{if(active())msg('Could not complete the backup request. Check sign-in, network and storage.')}finally{if(active())wait(false)}
 }
 return <section className="v5 cloud5"><div className="v5title"><Cloud size={20}/> {onContinue?'Your Digital Brain account':'Encrypted cloud · Mumbai'}</div>
 <small>{onContinue?'Sign in to check recovery with an encrypted sample. Gmail and Drive permissions are separate.':'Supabase · '+spaceTitle()+' · 49.15 MB per encrypted snapshot'}</small>
 {starting?<small>Checking saved login…</small>:who?<><div className="v5title"><ShieldCheck size={17}/>{who}</div>
 {!onContinue&&<>
 <small>When unlocked, changes queue an encrypted copy of the entire vault, including private items. Queued uploads can finish after you close the tab. This device remembers your login encrypted. Manual backups stay separate.</small>
 <button className="sub" disabled={busy} onClick={()=>run(enabled?'disable':'enable')}>{enabled?'Turn off automatic backup':'Turn on automatic backup'}</button>
 {last>0&&<small>Last automatic backup · {new Date(last).toLocaleString()}</small>}
 {enabled&&<>
 <button className="sub" disabled={busy} onClick={()=>run('compare')}>Verify automatic backup</button>
 {info&&<small role="status">{info}</small>}
 <small>{background}</small>
 <button className="sub" disabled={busy} onClick={()=>run('devices')}>{deviceSync?'Stop receiving new memories':'Receive new memories from my devices'}</button>
 <small>Restore this vault on the other device, then enable automatic backup there. Receive new items when Private search is unlocked. Edits and deletions stay local.</small>
 {deviceSync&&<small>{session.key2?deviceInfo||'Checking other devices when you return to the map.':'Unlock Private search to receive items.'}</small>}
 </>}
 <small>Back up replaces the saved snapshot for this vault, including private memories. Recovery requires your private code.</small>
 <button className="primary" disabled={busy} onClick={()=>run('save')}>Back up this vault</button>
 <button className="sub" disabled={busy} onClick={()=>run('list')}>Browse my backups</button>
 {files.map(f=><button key={f.name} className="sub" disabled={busy} onClick={()=>run('download',f)}>Download · {new Date(f.updated_at).toLocaleString()} · {f.name.slice(-11,-6)}</button>)}
 </>}
 <button className="sub" disabled={busy} onClick={()=>run('check')}>{passed?'Test again':'Test backup and recovery'}</button>
 {onContinue&&<button className="primary" disabled={busy} onClick={onContinue}>Continue to Digital Brain</button>}
 <button className="link" disabled={busy} onClick={()=>run('disconnect')}>Disconnect locally</button></>:<>
 <GoogleAccount disabled={busy}/>
 <button type="button" className="link" disabled={busy} onClick={()=>showAlternative(!alternative)}>{alternative?'Hide other options':'Other sign-in options'}</button>
 {alternative&&<form onSubmit={e=>{e.preventDefault();run(passwordMode?'login':'email')}}>
 <small>{passwordMode?'Use a separate backup password.':'Enter the Google email you used for the new Supabase project. The first link creates your backup account. No password needed.'}</small>
 <input type="email" value={email} autoComplete="email" placeholder="Backup account email" aria-label="Backup account email" onChange={e=>emailSet(e.target.value)}/>
 {passwordMode?<><input type="password" value={pass} autoComplete="off" placeholder="Separate cloud password · 12+ characters" aria-label="Cloud password" onChange={e=>passSet(e.target.value)}/>
 <button type="submit" className="primary" disabled={busy}>Sign in to backups</button>
 <button type="button" className="link" disabled={busy} onClick={()=>run('create')}>Create account and send confirmation email</button></>:<button type="submit" disabled={busy} className="primary">{sent?'Send a new link':'Email me a sign-in link'}</button>}
 <button type="button" className="link" disabled={busy} onClick={()=>{passSet('');changeMode(!passwordMode);msg('')}}>{passwordMode?'Use email link':'Use a password instead'}</button></form>}</>}
 {status&&<small>{status}</small>}
 <small role="status" className={passed?'passedCloud':''}>{busy?'Working…':enabled?'':info}</small></section>
}
