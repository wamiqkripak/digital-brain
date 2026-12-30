import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=name=>readFileSync('capture/'+name,'utf8')
assert.deepEqual(JSON.parse(read('manifest.json')).permissions,['activeTab','scripting'])
let payload,tab={id:1,url:'https://chatgpt.com/c/synthetic',windowId:1}
const button={},status={}
const context={URL,document:{querySelector:k=>k==='button'?button:status},chrome:{
 tabs:{query:async q=>q.active?[tab]:[{url:'http://127.0.0.1:4182',id:3,windowId:1}],captureVisibleTab:async()=> 'data:image/jpeg;base64,AA==',sendMessage:async(_,m)=>{payload=m;return true},update:async()=>{}},
 windows:{update:async()=>{}},
 scripting:{executeScript:async()=>[{result:{text:'User selected content',href:tab.url}}]}
},window:{close(){}}}
vm.runInNewContext(read('capture.js'),context)
await button.onclick()
assert.equal(payload.site,'ChatGPT')
assert.equal(payload.text,'User selected content')
assert(payload.image.startsWith('data:image/jpeg;'))
payload=null
tab.url='https://example.bank'
await button.onclick()
assert.equal(payload,null)
let sent=false,fn
vm.runInNewContext(read('receive.js'),{location:{origin:'http://127.0.0.1:4182'},document:{body:{dataset:{}}},window:{postMessage(){sent=true}},chrome:{runtime:{id:'a',onMessage:{addListener(f){fn=f}}}}})
fn({type:'brain-v4-capture'},{id:'a'},accepted=>assert.equal(accepted,false))
assert.equal(sent,false)
console.log('PASS Simulated extension capture, non-chat rejection and locked-vault rejection')
