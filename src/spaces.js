const listKey="brain-local-spaces-v5"
const valid=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
const query=typeof location==='undefined'?'':new URLSearchParams(location.search).get('space')
function returnSpace(){
 if(typeof location==='undefined')return ''
 const params=new URLSearchParams(location.search)
 if(!params.has('code')&&!params.has('error'))return ''
 try{
  const saved=JSON.parse(localStorage.getItem('brain-auth-return'))
  localStorage.removeItem('brain-auth-return')
  const id=saved&&Date.now()-saved.at<900000&&valid(saved.space)?saved.space:''
  if(id)params.set('space',id)
  params.set('backup','check')
  history.replaceState(null,'',location.pathname+'?'+params)
  return id
 }catch{return ''}
}
const returned=returnSpace()
export const spaceId=returned||(valid(query)?query:'')
export const databaseName=spaceId?'brain-client-'+spaceId:'brain-local-1'
export function spaces(){
 try{return [...new Set(JSON.parse(localStorage.getItem(listKey)||'[]').filter(valid))]}catch{return []}
}
export function switchSpace(id){
 if(id&&!valid(id))return
 sessionStorage.removeItem('mailCursor')
 const url=new URL(location.href)
 url.search='';url.hash=''
 if(id)url.searchParams.set('space',id)
 location.replace(url.href)
}
export function newSpace(){
 const id=crypto.randomUUID()
 localStorage.setItem(listKey,JSON.stringify([...spaces(),id]))
 switchSpace(id)
}
export function spaceTitle(){
 if(!spaceId)return 'Personal'
 const i=spaces().indexOf(spaceId)
 return i<0?'Client vault':'Client '+(i+1)
}
