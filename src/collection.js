import {ingest,stopOCR} from './files'
import {mailPage,drivePage,driveFile} from './google'
import {localGrants,saveGrants} from './vault'
import {risk} from './model'
const blocked=/\b(bank(?:ing)?|paytm|phonepe|gpay|google pay|stocks?|trading|brokerage|zerodha|groww|razorpay|biz|business|payroll|invoice|tax return|payment|wallet|upi|card number|transaction|debit|credit|password|passcode|otp|portfolio|statement|salary|investment|mutual fund|demat|corporate|slack|workplace|work email)\b/i
export const exclude=value=>blocked.test(value)||risk(value)
function advance(account,key,ids=[],next){
 const first=account[key+'Next']?account[key+'First']:ids[0]
 const done=!next||ids.includes(account[key+'Head'])
 return {[key+'First']:first,[key+'Head']:done?first:account[key+'Head'],[key+'Done']:done,[key+'Next']:done?'':next}
}
const gmailFilter='-from:paytm -from:phonepe -from:zerodha -from:groww -subject:bank -subject:payment -subject:invoice -subject:business -subject:statement -subject:OTP'
export async function collect(session,commit,active,photos,gallery){
 if(!session.key2||!active())return false
 const state=session.state
 const seen=new Set([...state.items.map(x=>x.origin),...(state.preferences?.skip||[])])
 const rows=[],ack=[]
 const known=()=>[...seen]
 const grants=await localGrants(session)
 const tasks=[]
 for(const a of grants){
 if(!active())return
 const patch={issue:''},issues=[]
 try{
 if(a.mail){
 const before=rows.length
 const result=await mailPage({account:a.email,connection:a,auto:true,limit:5,page:a.mailNext||'',query:(state.preferences?.mailQuery||'')+' '+gmailFilter,known:known()})
 let failed=false
 for(const file of result.files){if(!active())return;try{await add(file,a.compact)}catch{failed=true}}
 if(failed)issues.push('Gmail · some messages unavailable, retrying')
 else Object.assign(patch,advance(a,'mail',result.ids,result.next))
 patch.mailChecked=Date.now();patch.mailSaved=rows.length-before
 }
 }catch{issues.push('Gmail · check access or network')}
 try{
 if(a.drive&&active()){
 const before=rows.length
 let failed=false
 const result=await drivePage('',a.driveNext||'',a,5)
 for(const item of result.files){
 if(!active())return
 if(exclude(item.name)||seen.has("drive:"+item.id+":"+item.modifiedTime))continue
 try{const file=await driveFile(item,a);await add(file,a.compact)}catch{failed=true}
 }
 if(failed)issues.push('Drive · some files unavailable, retrying')
 else Object.assign(patch,advance(a,'drive',result.ids,result.nextPageToken))
 patch.driveChecked=Date.now();patch.driveSaved=rows.length-before
 }
 }catch{issues.push('Drive · check access or network')}
 patch.issue=issues.join(' · ')
 tasks.push({email:a.email,patch})
 }
 async function add(file,compact=false){
 if(!active()||!file||seen.has(file.ref)||exclude(file.name))return
 try{
 const row=await ingest(file,state,()=>{})
 if(!active()||exclude(row.title+' '+row.text)||row.secret)return
 seen.add(file.ref)
 if(compact){
  delete row.file
  row.compact=true
  row.text=row.text.slice(0,3500)
  row.warning="Space saver · Only the index and an excerpt are saved here. Open the original in Google."
 }
 rows.push({...row,secret:true})
 }finally{if(file.type.startsWith('image/'))await stopOCR()}
 }
 if(photos?.enabled&&photos.access&&state.preferences?.autoPhotos){
 for(const id of photos.ids.slice(0,3)){
 if(!active())return
 try{
 if(!seen.has('gallery:'+id)){
 const {data,type}=await gallery.read({id})
 const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],'Photo '+id+'.'+type.split('/')[1],{type})
 file.ref='gallery:'+id;await add(file)
 }
 ack.push(id)
 }catch{}
 }
 }
 if(!active())return
 if(rows.length&&!await commit({...state,items:[...rows,...state.items]},'Saved privately · '+rows.length))throw Error('Could not save this batch. Check storage and retry.')
 if(ack.length)await gallery.acknowledge({ids:ack}).catch(()=>{})
 const latest=await localGrants(session)
 if(tasks.length)await saveGrants(session,latest.map(x=>({...x,...tasks.find(t=>t.email===x.email)?.patch})))
 return tasks.some(t=>!t.patch.issue&&(t.patch.mailNext||t.patch.driveNext))||photos?.ids?.length>3&&state.preferences?.autoPhotos
}
