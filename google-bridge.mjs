// Separate local origin. Google scripts never run in the vault.
import "./env.mjs";
import http from "node:http";
import { randomBytes } from "node:crypto";
const client = process.env.BRAIN_GOOGLE_WEB_CLIENT || ""; // public OAuth identifier, no secret
const googleOrigin = "https://accounts.google.com";
const server = http.createServer((request, response) => {
  const nonce = randomBytes(20).toString("hex");
  const host = "127.0.0.1:4183";
  if (
    request.headers.host !== host ||
    request.method !== "GET" ||
    request.url !== "/connect"
  ) {
    response.writeHead(404);
    response.end();
    return;
  }
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy":
      "default-src 'none'; script-src 'nonce-" +
      nonce +
      "' " +
      googleOrigin +
      "/gsi/client; frame-src " +
      googleOrigin +
      "/gsi/; style-src 'unsafe-inline' " +
      googleOrigin +
      "/gsi/style; connect-src " +
      googleOrigin +
      "/gsi/; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(`<!doctype html><html lang="en"><head><title>Connect Google · Digital Brain</title>
 <meta name="viewport" content="width=device-width, initial-scale=1"/>
 <style>body{color:#faf9ff;background:radial-gradient(ellipse at 10% 0,#28234d,transparent 62%),#090913;font:16px/1.55 system-ui;margin:0;display:grid;place-items:center;min-height:100vh}
 main{max-width:390px;padding:30px}b{color:#a8cdfa}h1{font-size:30px;letter-spacing:-1px;line-height:1.12}p{color:#c5c2d9}button{background:#b6a2ff;color:#180d2c;border:0;border-radius:15px;padding:16px;font:600 16px system-ui;width:100%;cursor:pointer}button:disabled{opacity:.5}small{display:block;color:#b8b5cf;margin-top:18px}</style></head>
 <body><main><b>Digital Brain · Private test</b><h1 id="title">Connect Google</h1>
 <p id="description">Return to the app and start the connection there.</p>
 <button id="go" disabled>Continue with Google</button><small id="status" role="status"></small></main>
 <script nonce="${nonce}">
 const parentWindow=window.opener, vault='http://127.0.0.1:4182'
 const statusText=document.getElementById('status'), go=document.getElementById('go')
 const scopes={gmail:'gmail.readonly',drive:'drive.readonly',backup:'drive.appdata'}
 const labels={gmail:'Gmail',drive:'Google Drive',backup:'Encrypted backups',both:'Gmail and Google Drive'}
 let client,scope,challenge
 function init(){
 if(!window.google||!scope||client)return
 const ask=scope==='both'?['gmail','drive']:[scope]
 const list=ask.map(x=>'https://www.googleapis.com/auth/'+scopes[x])
 client=google.accounts.oauth2.initTokenClient({
   client_id:'${client}',scope:list.join(' '),include_granted_scopes:false,
   prompt:'select_account',state:challenge,
   callback:result=>{
     if(!result.access_token||result.error||result.state!==challenge||!google.accounts.oauth2.hasGrantedAllScopes(result,...list)){
       statusText.textContent='Access incomplete. Choose the requested permissions, or close this window.';go.disabled=false;return
     }
     if(!parentWindow||parentWindow.closed){statusText.textContent='The app closed. Please start again.';return}
     parentWindow.postMessage({kind:'brain-result',challenge,token:result.access_token,expires:Number(result.expires_in)},vault)
     statusText.textContent='Google approved. Checking the connection in Digital Brain…'
   }, error_callback:()=>{go.disabled=false;statusText.textContent='Sign-in was closed or blocked. Allow pop-ups for this local window and try again.'}
 })
 go.disabled=false
 statusText.textContent='Use a Google account approved for your project. Access lasts for this session.'
 go.onclick=()=>{go.disabled=true;statusText.textContent='Finish sign-in in the Google window.';client.requestAccessToken()}
 }
 window.addEventListener('message',e=>{
 if(e.origin!==vault||e.source!==parentWindow||!e.data)return
 if(e.data.kind==='brain-done'&&challenge&&challenge===e.data.challenge){window.close();return}
 if(scope||e.data.kind!=='brain-request'||!Object.hasOwn(labels,e.data.service))return
 scope=e.data.service;challenge=e.data.challenge
 document.getElementById('title').textContent=labels[scope]
 document.getElementById('description').textContent=scope==='backup'?'Allow this app to manage its own hidden Drive folder for encrypted backups.':'Allow read-only access. The app checks availability first. You choose what to import. No emails will be sent or files changed.'
 statusText.textContent='Loading Google sign-in…';init()
 })
 if(parentWindow)parentWindow.postMessage({kind:'brain-ready'},vault)
 </script><script nonce="${nonce}" src="https://accounts.google.com/gsi/client"></script><script nonce="${nonce}">if(window.google)init();else statusText.textContent="Google sign-in could not load. Check your connection."</script></body></html>`);
});
server.on("error", (err) => {
  if (err.code !== "EADDRINUSE") throw err;
  console.warn("Google helper port already in use. Check the local launcher.");
});
server.listen(4183, "127.0.0.1", () =>
  console.log("Google helper listening on loopback."),
);
