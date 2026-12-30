import {ingest,stopOCR} from './files'
import {exclude} from './collection'

// A folder grant is scoped to this private unlock. No handles, filenames or paths leave the session.
const folders=new WeakMap()
export function watchFolder(session,handle){
 if(!session.key2||session.demo)throw Error('Unlock private search first.')
 folders.set(session.key2,{handle,ignored:new Set(),last:'Ready',busy:false})
}
export function watched(session){return folders.get(session?.key2)}
export function stopFolder(session){folders.delete(session.key2)}
export async function scanFolder(session,commit,active){
 const watch=watched(session)
 if(!watch||watch.busy)return false
 const running=()=>active()&&watch===watched(session)
 const known=new Set(session.state.items.map(x=>x.hash).filter(Boolean))
 const additions=[]
 let inspected=0,skipped=0,more=false
 watch.busy=true
 try{
  if(await watch.handle.queryPermission({mode:'read'})!=='granted'){
   watch.last='Folder access expired. Choose the folder again.'
   return false
  }
  for await(const entry of watch.handle.values()){
   if(!running())return false
   if(entry.kind!=='file'||!/\.(jpe?g|png|webp)$/i.test(entry.name)||exclude(entry.name))continue
   const file=await entry.getFile()
   const signature=JSON.stringify([entry.name,file.size,file.lastModified])
   if(watch.ignored.has(signature))continue
   if(inspected>=3){more=true;break}
   inspected++
   if(!file.size||file.size>10485760){skipped++;watch.ignored.add(signature);continue}
   try{
    const row=await ingest(file,session.state,()=>{})
    if(!running())return false
    if(row.secret||exclude(row.title+' '+row.text)||known.has(row.hash)||(session.state.preferences?.skip||[]).includes('local-photo:'+row.hash)){
     skipped++;watch.ignored.add(signature);continue
    }
    known.add(row.hash)
    additions.push({signature,row:{...row,origin:'local-photo:'+row.hash,secret:true}})
   }catch{skipped++;watch.ignored.add(signature)}
  }
  if(!running())return false
  if(additions.length){
   if(!await commit({...session.state,items:[...additions.map(a=>a.row),...session.state.items]},'Saved private photos · '+additions.length)){
    watch.last='Save failed. Check local storage before retrying.'
    return false
   }
   for(const {signature} of additions)watch.ignored.add(signature)
  }
  watch.last=new Date().toLocaleTimeString()+' · '+additions.length+' saved · '+skipped+' skipped in last batch'+(more?' · More pending':'')
  return more
 }catch{watch.last='Could not read this folder. Check access and try again.';return false}
 finally{watch.busy=false;if(inspected)await stopOCR()}
}
