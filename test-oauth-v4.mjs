import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
try{
 const p=await b.newPage()
 p.setDefaultTimeout(75000)
 const ctx=p.context()
 let polls=0,profile=0
 await ctx.route('https://accounts.google.com/**',r=>r.fulfill({body:'<title>Consent test</title>',contentType:'text/html',headers:{'Cross-Origin-Opener-Policy':'same-origin'}}))
 await ctx.route('http://127.0.0.1:4184/**',r=>{
 const action=new URL(r.request().url()).pathname
 const json=action==='/status'?{ready:true}:action==='/begin'?{url:'https://accounts.google.com/test',state:'fixture',ticket:'fixture'}:action==='/renew'?{token:'fixture'}:++polls<3?{waiting:true}:{token:'fixture',refresh:'example'}
 return r.fulfill({json,headers:{'Access-Control-Allow-Origin':'http://127.0.0.1:4182','Access-Control-Allow-Headers':'content-type'}})
 })
 await ctx.route('https://gmail.googleapis.com/**',r=>{profile++;return r.fulfill({json:{emailAddress:'demo@example.test'}})})
 await ctx.route('https://www.googleapis.com/**',r=>r.fulfill({json:{}}))
 await p.goto('http://127.0.0.1:4182/#google')
 const button=name=>p.getByRole('button',{name,exact:true}).first().click()
 await button('Connect Gmail and Drive')
 await p.getByText('Create your brain',{exact:true}).first().waitFor()
 assert(polls>=3&&profile>0)
 await p.locator('.password input').first().fill('only a testing phrase')
 await p.locator('form>label>input[type=password]').first().fill('only a testing phrase')
 await button('Continue')
 await p.locator('input[type=checkbox]').first().click()
 await button('Open my brain')
 await button('Connections and AI')
 await p.getByText('demo@example.test',{exact:true}).first().waitFor()
 console.log('PASS Simulated severed Google popup, delayed consent, account linking and encrypted vault creation')
 await p.getByLabel(/Space saver/).check()
 await button('Close')
 await button('Connections and AI')
 assert(await p.getByLabel(/Space saver/).isChecked())
 await button('Disconnect on this device')
 await p.getByText('demo@example.test',{exact:true}).first().waitFor({state:'hidden'})
 console.log('PASS Account-specific compact mode retained across panel reopen, account removed')
}finally{await b.close()}
