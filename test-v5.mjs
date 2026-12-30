import {chromium} from "playwright-core"
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {neighbors,converse,reconstruct,briefing,dateKey,atTime} from './src/discovery.js'
import {empty} from './src/model.js'
const output='./checks/'
const ok=t=>console.log('PASS',t)
const t=Date.now(),items=['School group','School trip','Rent'].map((title,id)=>({title,id:'x'+id,time:t+id,kind:id?'Email':'Photo',tags:[id===2?'Home':'Kyoto'],text:id?'From: Sia\nProject: Orchid\nMeet at Kyoto':'Location: Kyoto\nSchool trip'}))
const s={...empty(),items}
assert.equal(atTime(items,dateKey(t)).length,3)
assert.equal(atTime(items,dateKey(t).slice(0,4)).length,3)
assert.equal(briefing(items,{enabled:false,dates:{x0:t+3600000}}).length,0)
assert.equal(briefing(items,{enabled:true,dates:{x0:t+3600000}}).length,1)
assert.equal(briefing([{...items[0],text:'deadline 2030-05-01 10:00'}],{enabled:true},new Date('2030-04-30T03:00').getTime()).length,1)
ok('Day and year timeline plus opt-in manual and inferred deadlines')
assert.equal(converse(items,null,'mujhe school ki photo dikhao').rows.length,1)
assert.equal(converse(items,items.slice(0,2),'सिर्फ फोटो').rows.length,1)
assert.equal(converse(items,items.slice(0,2),'only emails').rows.length,1)
assert(near(items[0],items[1]))
function near(x,y){const n=neighbors(x,items,s).find(r=>r.x===y);return n&&!n.exact}
assert(reconstruct(items,'Kyoto trip',s).some(r=>r.x.kind==='Photo'))
assert(reconstruct(items,'Kyoto trip',s).some(r=>r.x.kind==='Email'))
const noisy=['Kyoto in spring','For our studio','Ads for spring'].map((title,i)=>({title,time:t,id:'noise'+i,text:'For our team',tags:[],kind:'Note'}))
assert.equal(neighbors(noisy[0],noisy,s).length,0)
assert.deepEqual(reconstruct(noisy,'Kyoto',s).map(r=>r.x.id),['noise0'])
ok('No inferred link from a shared date, generic words, season or single body clue')
ok('English, Hindi and Hinglish follow-ups, tentative links and cross-source reconstruction')
const bundle=await build({stdin:{contents:'export * from "./src/vault.js"; export * from "./src/model.js"',resolveDir:process.cwd()},bundle:true,format:'esm',write:false})
const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe'})
const origin='http://127.0.0.1:4182'
try{
 const p=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{console.log('Runtime error',e.message.slice(0,120));errors.push(e.name)})
 p.setDefaultTimeout(45000)
 await p.route(origin+'/test-vault.js',r=>r.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text}))
 await p.goto(origin)
 const button=name=>p.getByRole('button',{name,exact:true}).first().click()
 const shot=name=>p.screenshot({path:output+name+'.png'})
 const input=name=>p.getByLabel(name,{exact:true}).first()
 const close=()=>button('Close')
 await button('Explore')
 await shot('studio')
 const launch=name=>p.locator('.tools5 button').filter({hasText:name}).first().click()
 assert.equal(await p.locator('.tools5 button').count(),10)
 await launch('Timeline');await button('Year');await shot('timeline');await button('All tools')
 await launch('Reconstruct');await input('Event clues').fill('Kyoto flight')
 assert(await p.locator('.result5').count()>=2);await shot('reconstruct');await button('All tools')
 await launch('Knowledge graph')
 await p.locator('.orb5').waitFor();await shot('graph')
 await button('All tools')
 await launch('Conversation')
 await input('Follow-up').fill('Kyoto');await button('Ask')
 await input('Follow-up').fill('सिर्फ फोटो');await button('Ask')
 assert((await p.locator('.result5').count())>=1);await shot('conversation')
 await button('All tools');await launch('Upcoming')
 await button('Allow in-app briefings')
 await p.getByText('Turn off briefings',{exact:true}).waitFor()
 await close()
 ok('Ten tools render in Brave with timeline, graph, reconstruction, conversation and opt-in briefings')
 const result=await p.evaluate(async()=>{
 const v=await import('/test-vault.js'),pass='secret fixture phrase'
 const vault=await v.prepare(pass,v.recoveryCode(),v.empty())
 await v.install(vault)
 const session=await v.unlock(vault,pass,true)
 const shared={title:'Selected file',text:'test',kind:'Document',time:Date.now(),id:'a',tags:['kyoto'],folder:'Documents',secret:false,mime:'text/plain',name:'fixture.txt',file:new File(['demo bytes'],'fixture.txt')}
 const priv={...shared,id:'b',title:'private second',secret:true,file:null}
 const others={...shared,id:'c',title:'excluded',file:null}
 const saved=await v.save(session,{...session.state,items:[shared,priv,others]})
 const code=v.recoveryCode()
 const file=await v.legacyPackage(saved.state.items.slice(0,2),'Recipient','Keep these',code)
 const bad=await v.recoverFile(file,v.recoveryCode(),pass).then(()=>false).catch(()=>true)
 const receipt=await v.recoverFile(file,code,pass)
 return [bad,receipt.files.size,receipt.session.state.items.map(x=>x.title),!(await file.text()).includes('Selected file'),(await v.loadVault()).rev===saved.v.rev]
 })
 assert.deepEqual(result,[true,1,['For Recipient','Selected file','private second'],true,true])
 ok('Selective encrypted inheritance, separate recovery code, included attachment, exclusion and wrong-code rejection')
 await p.reload()
 await p.locator('.password input').first().fill('secret fixture phrase')
 await button('Unlock')
 await p.locator('body[data-receive=yes]').waitFor()
 await button('Explore');await launch('Vaults')
 await input('Choose vault').selectOption('new')
 await p.waitForURL(/space=/)
 await p.getByText('Create your brain',{exact:true}).first().waitFor()
 assert.equal(await p.evaluate(async()=>!!await (await import('/test-vault.js')).loadVault()),false)
 await input('Choose vault').selectOption({label:'Personal'})
 await p.waitForURL(origin+'/')
 assert(await p.evaluate(async()=>!!await (await import('/test-vault.js')).loadVault()))
 ok('Switching to new client vault exposes no personal database or open personal session')
 assert.deepEqual(errors,[])
}finally{await b.close()}
