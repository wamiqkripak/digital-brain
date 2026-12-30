import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
try{
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 p.setDefaultTimeout(85000)
 p.on('pageerror',e=>console.log(e.message.slice(0,100)))
 const uid='11111111-1111-4111-8111-111111111111',email='brain@example.test'
 const uploads=new Map(),origin='http://127.0.0.1:4182/'
 let writes=0,bad=false
 await p.route('https://*.supabase.co/**',async r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.pathname==='/auth/v1/settings') return r.fulfill({json:{external:{google:true}}})
  if(url.pathname==='/auth/v1/authorize'){
   assert.equal(url.searchParams.get('provider'),'google')
   assert.equal(url.searchParams.get('prompt'),'select_account')
   assert.equal(url.searchParams.get('include_granted_scopes'),'false')
   assert.equal(url.searchParams.get('redirect_to'),origin+'?backup=check')
   assert(url.searchParams.get('code_challenge'))
   assert(!url.href.includes('gmail.readonly')&&!url.href.includes('drive.readonly'))
   console.log('PASS Google account chooser and PKCE request with no Gmail or Drive scopes')
   return r.fulfill({status:302,headers:{location:'http://localhost:3000/?code=00000000-1234-4111-9123-123456789abc'}})
  }
  if(url.pathname==='/auth/v1/otp'){
   assert(req.postDataJSON().code_challenge)
   return r.fulfill({json:{}})
  }
  if(url.pathname==='/auth/v1/token'||url.pathname==='/auth/v1/user'){
   const now=Date.now()/1000,user={id:uid,email,user_metadata:{},app_metadata:{provider:'email'},aud:'authenticated'}
   const access_token=['header','payload','sig'].map((e,i)=>Buffer.from(JSON.stringify(i===1?{sub:uid,exp:now+3600}:{})).toString('base64url')).join('.')
   return r.fulfill({json:url.pathname.endsWith('user')?user:{access_token,token_type:'bearer',expires_in:3600,expires_at:Math.floor(now)+3600,refresh_token:'fixture_token_only',user}})
  }
  if(url.pathname.startsWith('/storage/v1/object/brain-v3/'+uid+'/')){
   const file=url.pathname.split('/').at(-1)
   if(req.method()==='GET')return r.fulfill({body:bad?Buffer.from('corrupt'):uploads.get(file),contentType:'application/octet-stream'})
   const raw=req.postDataBuffer(),start=raw.indexOf('BRN1'),end=raw.indexOf('\r\n--',start)
   assert(start>=0&&!raw.includes('fixture_token_only')&&!raw.includes('SyncCanaryNote'))
   uploads.set(file,raw.subarray(start,end<0?raw.length:end));writes++
   return r.fulfill({json:{Key:file,Id:'fixture'}})
  }
  return r.abort()
 })
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 const login=async()=>{
  await p.getByLabel('Backup account email').fill(email)
  await p.getByLabel('Cloud password').fill('mock backup credentials')
  await click('Sign in to backups')
 }
 await p.goto(origin+'?backup=check')
 console.log('visible', (await p.locator('body').innerText()).slice(0,350))
 await p.screenshot({path:'./checks/start.png'})
 console.log('google buttons',await p.getByText('Continue with Google').count())
 await p.getByRole('button',{name:'Continue with Google'}).first().waitFor()
 await p.screenshot({path:'./checks/login.png'})
 await click('Continue with Google')
 await p.getByText(/Passed. The downloaded/).waitFor()
 assert.equal(writes,1)
 console.log('PASS isolated test uploaded and recovered sample via simulated storage')
 bad=true;await click('Test again')
 await p.getByText(/Could not complete/).waitFor()
 console.log('PASS corrupted download rejected')
 await click('Continue to Digital Brain')
 await click('Add memory')
 const pass='sample fixture only'
 await p.locator('.password input').first().fill(pass)
 await p.locator('form>label>input[type=password]').first().fill(pass)
 await click('Continue')
 await p.locator('input[type=checkbox]').first().click()
 await click('Open my brain')
 const save=async()=>{
  await p.locator('dialog .option').first().click()
  await p.locator('dialog input').first().fill('SyncCanaryNote')
  await p.locator('textarea').first().fill('Nothing leaves the test browser.')
  await click('Save memory')
 }
 await save()
 const panel=async()=>{
  await click('Connections and AI')
  await p.locator('dialog button.connection').filter({hasText:'Encrypted cloud'}).first().click()
 }
 await panel()
 await p.context().setOffline(true)
 await click('Turn on automatic backup')
 await p.getByText(/Waiting to reconnect/).waitFor()
 assert.equal(writes,2)
 await p.context().setOffline(false)
 await p.getByText(/All changes backed up/).waitFor()
 assert.equal(writes,3)
 assert([...uploads.keys()].some(x=>x.startsWith('auto-')))
 console.log('PASS opt-in, offline wait, reconnect and encrypted automatic snapshot in its own slot')
 bad=false
 await click('Verify automatic backup')
 await p.getByText(/encrypted bytes match this device exactly/).waitFor()
 bad=true
 await click('Verify automatic backup')
 await p.getByText(/Backup size mismatch/).waitFor()
 bad=false
 assert.equal(writes,3)
 console.log('PASS automatic readback compared the current vault, detected a damaged copy and made no additional writes')
 await p.reload()
 await p.locator('.password input').first().fill(pass)
 await click('Unlock')
 await click('Add memory')
 await save()
 await panel()
 await p.getByText(/All changes backed up/).waitFor()
 assert.equal(writes,4)
 assert.equal(uploads.size,2)
 console.log('PASS encrypted sign-in resumes after unlock and next edit updates the same snapshot')
 await click('Turn off automatic backup')
 await p.getByText(/Automatic backup is off/).waitFor()
 await click('Disconnect locally')
 await p.getByRole('button',{name:'Continue with Google'}).waitFor()
 console.log('PASS disable and disconnect')
}finally{await b.close()}

