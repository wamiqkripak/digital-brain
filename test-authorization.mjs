import {chromium} from "playwright-core"
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'})
try{
 const p=await b.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(50000)
 await p.goto('http://127.0.0.1:4182/#google')
 await p.getByText(/Automatic private import starts/).waitFor()
 await p.screenshot({path:'./checks/connect-live.png'})
 const [popup]=await Promise.all([p.waitForEvent('popup'),p.getByRole('button',{name:'Connect Gmail and Drive'}).click()])
 await popup.waitForURL(u=>u.origin==='https://accounts.google.com',{timeout:55000,waitUntil:'domcontentloaded'})
 await popup.waitForTimeout(2600)
 const path=new URL(popup.url()).pathname
 console.log('Google sign-in page',path.split('/').slice(0,4).join('/'))
 assert(!/error|denied/i.test(path))
 await popup.locator('input[type=email],#identifierId').first().waitFor({state:'visible',timeout:30000})
 console.log('PASS Real desktop OAuth login sheet in empty Brave profile. No personal sign-in performed.')
}finally{await b.close()}
