import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
try{
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 p.setDefaultTimeout(70000)
 const uid='11111111-1111-4111-8111-111111111111',email='brain@example.test'
 let uploaded,filename
 await p.route('https://*.supabase.co/**',async r=>{
 const req=r.request(),url=new URL(req.url())
 if(url.pathname==='/auth/v1/token'){
 const now=Date.now()/1000
 const access_token=['header','payload','sig'].map((e,i)=>Buffer.from(JSON.stringify(i===1?{sub:uid,exp:now+3600}:{})).toString('base64url')).join('.')
 return r.fulfill({json:{access_token,token_type:'bearer',expires_in:3600,expires_at:Math.floor(now)+3600,refresh_token:'fixture',user:{id:uid,email,user_metadata:{},app_metadata:{provider:'email'},aud:'authenticated'}}})
 }
 if(url.pathname.startsWith('/storage/v1/object/brain-v3/'+uid+'/vault-')){
 filename=url.pathname.split('/').at(-1)
 if(req.method()==='GET')return r.fulfill({body:uploaded,contentType:'application/octet-stream'})
 uploaded=req.postDataBuffer()
 return r.fulfill({json:{Key:filename,Id:'fixture'}})
 }
 if(url.pathname.includes('/object/list/'))return r.fulfill({json:[{name:filename,updated_at:new Date().toISOString()}]})
 return r.abort()
 })
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 await p.goto('http://127.0.0.1:4182')
 await click('Add memory')
 const pass='sample fixture only'
 await p.locator('.password input').first().fill(pass)
 await p.locator('form>label>input[type=password]').first().fill(pass)
 await click('Continue')
 await p.locator('input[type=checkbox]').first().click()
 await click('Open my brain')
 await p.locator('dialog .option').first().click()
 await p.locator('dialog input').first().fill('UniqueCanaryOnlyForBackupTests')
 await p.locator('textarea').first().fill('Nothing leaves the test browser.')
 await click('Save memory')
 await click('Connections and AI')
 await p.locator('dialog button.connection').filter({hasText:'Encrypted cloud'}).first().click()
 await click('Other sign-in options')
 await click('Use a password instead')
 await p.getByLabel('Backup account email').fill(email)
 await p.getByLabel('Cloud password').fill('mock backup credentials')
 await click('Sign in to backups')
 await click('Back up this vault')
 await p.getByText(/Encrypted backup saved/).waitFor()
 assert(uploaded.includes('BRN1')&&!uploaded.includes('UniqueCanaryOnlyForBackupTests')&&!uploaded.includes(pass))
 await click('Browse my backups')
 await p.getByText(/Download ·/).first().waitFor()
 await p.screenshot({path:'./checks/private-storage.png'})
 console.log('PASS Simulated Supabase sign-in, user folder, private snapshot upload without plaintext and backup listing')
}finally{await b.close()}
