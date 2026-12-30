import {useEffect,useSyncExternalStore} from 'react'
import {archive,backupGrant,loadVault,recoveryProbe,incoming} from './vault'
import {backgroundReady,backgroundLabel,exclusive,enqueue,clearJob} from './cloudQueue'
const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const ready=/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)&&key?.startsWith('sb_publishable_')
const listeners=new Set()
const initial={email:'',enabled:false,status:'',last:0,starting:false,deviceSync:false,deviceInfo:'',background:''}
let permit=null,queueTimer,renewTimer
const tag=s=>s.v.rs.replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')
const slotName=(s,r)=>'auto-'+tag(s)+'_'+r.slot+'.brain'
const pathFor=(s,r)=>r.uid+'/'+slotName(s,r)
function stopPreparing(){clearTimeout(queueTimer);clearTimeout(renewTimer);permit=null}
async function prepareUploads(){
 const serial=epoch,slot=record?.slot
 const valid=()=>serial===epoch&&slot&&record?.slot===slot
 if(!valid())return
 const id=pathFor(current,record)
 clearTimeout(renewTimer)
 if(!await backgroundReady()){
  if(valid())show({background:'Keep the app open on this device. Background Sync is unavailable.'})
  return
 }
 if(!valid())return
 try{
  const {data,error}=await api.storage.from('brain-v3').createSignedUploadUrl(id,{upsert:true})
  if(!valid())return
  if(error||!data?.signedUrl)throw Error()
  const target=new URL(data.signedUrl)
  if(target.origin!==url||target.pathname!=='/storage/v1/object/upload/sign/brain-v3/'+id||!target.searchParams.get('token'))throw Error()
  permit={id,signed:data.signedUrl,until:Date.now()+110*60*1000}
  show({background:backgroundLabel()})
  queueLatest()
 }catch{if(valid())show({background:'Background upload unavailable. Keep this tab open.'})}
 if(valid())renewTimer=setTimeout(prepareUploads,permit?90*60*1000:60000)
}
function queueLatest(){
 clearTimeout(queueTimer)
 const s=current,cap=permit
 if(!s||!record||s.v.rev===record.rev||!cap||cap.until<=Date.now())return
 const rev=s.v.rev
 const valid=()=>permit===cap&&current?.v.rev===rev&&record&&record.rev!==rev
 queueTimer=setTimeout(async()=>{
  if(!valid())return
  try{
   const body=await archive(s.v)
   if(body.size>49152000||!valid())return
   const ok=await enqueue(cap.id,{...cap,body,publishable:key},valid)
   if(valid())show({background:ok?'Encrypted changes queued. '+backgroundLabel():'Keep this window open to finish the upload.'})
  }catch{if(valid())show({background:'Could not queue the upload. Keep this window open.'})}
 },300)
}
let view=initial,api,person,epoch=0,current,record,timer,subscription,delay=5000,writing=Promise.resolve(),sending=false
function show(patch){view={...view,...patch};listeners.forEach(f=>f())}
function subscribe(f){listeners.add(f);return()=>listeners.delete(f)}
export function useCloudState(){return useSyncExternalStore(subscribe,()=>view)}
export const activeUser=()=>person
export const generation=()=>epoch
export function forgetSupabase(){
 stopPreparing()
 epoch++;clearTimeout(timer);subscription?.unsubscribe();api?.auth.stopAutoRefresh()
 api=null;person=null;record=null;current=null;sending=false;delay=5000;show(initial)
}
function persist(value){
 const s=current
 const work=writing.then(()=>backupGrant(s,value))
 writing=work.catch(()=>{})
 return work
}
function tokens(auth){return {access_token:auth.access_token,refresh_token:auth.refresh_token}}
export async function connection(){
 const serial=epoch
 const {createClient}=await import('@supabase/supabase-js')
 if(!ready||serial!==epoch)throw Error('Locked')
 if(!api){
  // Email links may return in a new tab. Share only the short-lived PKCE verifier.
  const memory=new Map()
  const storage={
   getItem(k){return k.endsWith('-code-verifier')?localStorage.getItem('brain-backup-pkce'):memory.get(k)??null},
   setItem(k,v){if(k.endsWith('-code-verifier'))localStorage.setItem('brain-backup-pkce',v);else memory.set(k,v)},
   removeItem(k){if(k.endsWith('-code-verifier'))localStorage.removeItem('brain-backup-pkce');else memory.delete(k)}
  }
  api=createClient(url,key,{auth:{flowType:'pkce',storageKey:'brain-'+crypto.randomUUID(),storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})
  subscription=api.auth.onAuthStateChange((_event,auth)=>{
   if(serial!==epoch||!auth||!record||record.uid!==auth.user.id)return
   record={...record,tokens:tokens(auth)}
   persist(record).catch(()=>{if(serial===epoch)show({status:'Could not remember this login. Reconnect after unlocking.'})})
  }).data.subscription
 }
 return api
}
export function signedIn(user){
 person=user;show({email:user.email})
}
export async function sendLink(client,email){
 const result=await client.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:'http://127.0.0.1:4182/?backup=check'}})
 if(result.error)throw result.error
}
export async function checkRecovery(){
 const serial=epoch,uid=person.id
 const bucket=api.storage.from('brain-v3')
 const probe=await recoveryProbe()
 if(serial!==epoch)throw Error()
 const path=uid+'/checks/rehearsal.brain'
 const r=await bucket.upload(path,probe.body,{upsert:true,contentType:'application/octet-stream',cacheControl:'0'})
 if(r.error||serial!==epoch)throw Error('Upload failed')
 const copy=await bucket.download(path,{cacheNonce:crypto.randomUUID()})
 if(copy.error||serial!==epoch)throw Error('Download failed')
 await probe.verify(copy.data)
}
async function reconnect(s){
 const serial=epoch
 show({starting:true})
 try{
  await writing
  const saved=await backupGrant(s)
  if(!saved||serial!==epoch)return
  if(person&&person.id!==saved.uid){show({status:'This vault uses another backup account. Disconnect before switching.'});return}
  const client=await connection()
  if(serial!==epoch)return
  const result=person?await client.auth.getSession():await client.auth.setSession(saved.tokens)
  if(serial!==epoch)return
  const auth=result.data.session
  if(result.error||auth?.user?.id!==saved.uid)throw Error()
  signedIn(auth.user)
  record={...saved,tokens:tokens(auth)}
  await persist(record)
  if(serial!==epoch)return
  show({enabled:true,last:record.last,deviceSync:!!record.deviceSync})
  prepareUploads()
  schedule()
 }catch{if(serial===epoch)show({status:'Automatic backup paused. Check your connection and sign in again.'})}
 finally{if(serial===epoch)show({starting:false})}
}
// Compare the current encrypted archive with the device's own automatic slot.
// This only reads bytes. It never installs a restore or sends a recovery key.
export async function verifyAutomatic(s){
 const serial=epoch,slot=record?.slot
 const active=()=>serial===epoch&&slot&&slot===record?.slot&&current?.v.rev===s.v.rev&&s.v.rev===record.rev&&!sending
 if(!active())return 'Wait for all changes to be backed up before verifying.'
 const body=await archive(s.v)
 if(!active())return 'The vault changed. Finish syncing and verify again.'
 const downloaded=await api.storage.from('brain-v3').download(pathFor(s,record),{cacheNonce:crypto.randomUUID()})
 if(downloaded.error||!downloaded.data)throw Error('Download failed')
 const copy=downloaded.data
 if(copy.size!==body.size)return 'Backup size mismatch. Keep the local vault and check sync.'
 const block=1024*1024
 for(let i=0;i<body.size;i+=block){
   if(!active())return 'The vault changed. Finish syncing and verify again.'
   const [a,b]=await Promise.all([body,copy].map(async blob=>new Uint8Array(await blob.slice(i,i+block).arrayBuffer())))
   if(!a.every((value,k)=>value===b[k]))return 'Backup contents differ. Keep the local vault and check sync.'
 }
 if(!active()||(await loadVault())?.rev!==s.v.rev)return 'The vault changed. Finish syncing and verify again.'
 return 'Verified automatic backup · '+body.size.toLocaleString()+' encrypted bytes match this device exactly.'
}
export async function enableCloud(s){
 if(!s?.key||s.demo||!person||current?.v.salt!==s.v.salt)throw Error()
 const serial=epoch,uid=person.id
 const {data}=await api.auth.getSession()
 if(serial!==epoch||data.session?.user.id!==uid)throw Error()
 const saved=await backupGrant(s)
 if(serial!==epoch)throw Error()
 if(saved&&saved.uid!==uid)throw Error('Different account')
 const next={uid,tokens:tokens(data.session),slot:saved?.slot||crypto.randomUUID(),last:saved?.last||0,rev:saved?.rev||'',deviceSync:false}
 await persist(next)
 if(serial!==epoch)return
 record=next;show({enabled:true,last:next.last});prepareUploads();schedule()
}
export async function disableCloud(disconnect=false){
 const s=current
 const id=record&&s?pathFor(s,record):null
 stopPreparing()
 clearTimeout(timer);record=null;show({enabled:false,status:'',last:0,deviceSync:false,deviceInfo:'',background:''})
 if(s)await persist(null)
 if(id)await exclusive(id,()=>clearJob(id)).catch(()=>show({status:'Automatic backup off. An already queued upload may finish.'}))
 if(disconnect){forgetSupabase();current=s}
}
function schedule(ms=3000){
 clearTimeout(timer)
 if(!record||!current||sending)return
 if(current.v.rev===record.rev){show({status:'All changes backed up.'});return}
 queueLatest()
 if(!navigator.onLine){show({status:'Offline. Waiting to reconnect.'});return}
 show({status:ms>3000?'Upload interrupted. Retrying automatically.':'Changes pending…'})
 timer=setTimeout(send,ms)
}
async function send(){
 const s=current,serial=epoch,slot=record?.slot
 const active=()=>serial===epoch&&record?.slot===slot&&!!record
 if(!active()||!s||sending)return
 sending=true;show({status:'Backing up…'})
 let retry=0
 try{
  const body=await archive(s.v)
  if(!active())return
  if(body.size>49152000){show({status:'Over 49.15 MB. Automatic backup paused. Export a local copy.'});return}
  if((await loadVault())?.rev!==s.v.rev||!active())return
  const id=pathFor(s,record)
  const {error}=await exclusive(id,async()=>{
   if(!active()||current.v.rev!==s.v.rev)return {error:Error('Changed during upload')}
   if(!active()||current.v.rev!==s.v.rev)return {error:Error('Vault no longer active')}
   const result=await api.storage.from('brain-v3').upload(id,body,{upsert:true,contentType:'application/octet-stream',cacheControl:'0'})
   if(!result.error)await clearJob(id).catch(()=>{})
   return result
  })
  if(!active())return
  if(error)throw error
  const next={...record,rev:s.v.rev,last:Date.now()}
  await persist(next)
  if(!active())return
  record={...record,rev:next.rev,last:next.last};delay=5000
  show({status:'All changes backed up.',last:next.last,...(permit?{background:backgroundLabel()}:{})})
 }catch(e){
  if(!active())return
  if([400,401,403,413].includes(Number(e.statusCode||e.status)))show({status:'Backup rejected. Check storage and reconnect your account.'})
  else{retry=delay;delay=Math.min(delay*2,300000)}
 }finally{
  if(serial===epoch){
   sending=false
   if(record&&(!active()||current?.v.rev!==s.v.rev))schedule()
   else if(retry)schedule(retry)
  }
 }
}
export async function setDeviceSync(enabled){
 if(!record)return
 record={...record,deviceSync:enabled}
 await persist(record)
 if(record)show({deviceSync:enabled,deviceInfo:''})
}
export function useCloudSync(session,commit,available){
 const {deviceSync}=useCloudState()
 const salt=session?.key&&!session.demo&&ready?session.v.salt:null
 useEffect(()=>{
  if(!salt)return
  current=session
  reconnect(session)
  const resume=()=>{if(!view.starting&&!person&&!record)reconnect(current);else{if(record&&!permit)prepareUploads();schedule()}}
  const offline=()=>schedule()
  window.addEventListener('online',resume)
  window.addEventListener('offline',offline)
  return()=>{window.removeEventListener('online',resume);window.removeEventListener('offline',offline);forgetSupabase()}
 },[salt])
 useEffect(()=>{if(salt){current=session;schedule()}},[salt,session?.v?.rev])
 useEffect(()=>{
  if(!deviceSync||!salt||!session?.key2||!available)return
  let cancelled=false,busy=false
  const s=session,serial=epoch,seen=new Map()
  const active=()=>!cancelled&&serial===epoch&&record?.deviceSync&&current?.v.rev===s.v.rev
  async function pull(){
   if(busy||!active()||!navigator.onLine||document.hidden)return
   busy=true
   try{
    const bucket=api.storage.from('brain-v3'),uid=record.uid
    const prefix='auto-'+tag(s)+'_'
    const {data,error}=await bucket.list(uid,{search:prefix,limit:100,sortBy:{column:'updated_at',order:'desc'}})
    if(error)throw error
    if(!active())return
    for(const file of data){
     if(!active())return
     if(!file.name?.startsWith(prefix)||!/^[-a-zA-Z0-9_]+\.brain$/.test(file.name)||file.name===slotName(s,record))continue
     if(file.updated_at&&seen.get(file.name)===file.updated_at)continue
     const copy=await bucket.download(uid+'/'+file.name,{cacheNonce:crypto.randomUUID()})
     if(!active())return
     if(copy.error||copy.data.size>49152000)throw Error()
     const rows=await incoming(copy.data,s)
     if(!active())return
     if(rows.length){
      await commit({...s.state,items:[...rows,...s.state.items]},'New memories from another device',false,s)
      return
     }
     seen.set(file.name,file.updated_at)
    }
    if(active())show({deviceInfo:'Other devices checked at '+new Date().toLocaleTimeString()})
   }catch{if(active())show({deviceInfo:'Could not check other devices. Retrying.'})}
   finally{busy=false}
  }
  const first=setTimeout(pull,1500),interval=setInterval(pull,90000)
  window.addEventListener('online',pull)
  return()=>{cancelled=true;clearTimeout(first);clearInterval(interval);window.removeEventListener('online',pull)}
 },[deviceSync,salt,session?.v?.rev,!!session?.key2,available])
}
