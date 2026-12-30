// Handle Supabase's default localhost redirect for local Windows testing.
// Forward only a single PKCE code to the local UI. Never log a callback or handle tokens.
import http from 'node:http'
for(const host of ['127.0.0.1','::1']){
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
  if(req.method!=='GET'||req.headers.host!=='localhost:3000'||!req.url.startsWith('/?')){
   res.writeHead(404);return res.end()
  }
  const params=new URLSearchParams(req.url.slice(2)), code=params.get('code')
  if(!code&&!params.has('error')){res.writeHead(404);return res.end()}
  const dest=new URL('http://127.0.0.1:4182/?backup=check')
  if(code&&/^[a-z0-9_-]{20,160}$/i.test(code))dest.searchParams.set('code',code)
  else dest.searchParams.set('error','expired')
  res.writeHead(303,{Location:dest.href+'#return'});res.end()
 })
 server.on('error',()=>console.warn('Local email return port unavailable on '+host))
 server.listen(3000,host,()=>console.log('Email return ready on '+host))
}
