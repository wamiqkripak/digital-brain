import { chromium } from 'playwright-core'
import {resolve} from 'node:path'
const b=await chromium.launch({executablePath:'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+resolve('./checks/mic.wav')]})
try{
 const p=await b.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(105000)
 p.on('pageerror',x=>console.log(x.message.slice(0,130)))
 p.on('response',r=>{if(r.status()>399)console.log(r.status(),new URL(r.url()).pathname)})
 await p.goto('http://127.0.0.1:4182')
 await p.locator('canvas.livingBrain').first().waitFor()
 await p.waitForTimeout(1600)
 await p.screenshot({path:'./checks/map-v3.png'})
 const can=p.locator('canvas.livingBrain').first()
 const pos=await can.boundingBox()
 await p.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2)
 await p.mouse.down();await p.mouse.move(pos.x+pos.width*.8,pos.y+pos.height*.3,{steps:6});await p.mouse.up()
 await p.getByRole('button',{name:'Voice search'}).click()
 await p.waitForFunction(()=>Array.from(document.querySelectorAll('input')).some(x=>/london/i.test(x.value)),null,{timeout:150000})
 console.log('PASS Synthetic microphone to on-device Whisper to search field')
}finally{await b.close()}
