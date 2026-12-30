import {writeFileSync} from 'node:fs'
import {zipSync,strToU8} from 'fflate'
import {historyFiles} from './src/history.js'
import assert from 'node:assert/strict'
const entries=[
 {name:'Vancouver ride',chat_messages:[{sender:'human',text:'Any ideas for our Saturday trip?'},{sender:'assistant',text:'Try a bicycle trip to Vancouver in July. Rent bikes near Stanley Park and follow the seawall.'}]},
 {title:'Workshop notes',current_node:'a',mapping:{a:{message:{author:{role:'assistant'},content:{parts:['Bring watercolor paper and two paint brushes to the landscape painting workshop on Sunday.']}}}}}
]
const data=zipSync({'conversations.json':strToU8(JSON.stringify(entries)),'WhatsApp - Neighbours.txt':strToU8('08/12/26, 09:02 - Maya: Meet me at the flower market.\n08/12/26, 09:03 - Sam: I will bring the picnic basket.')})
const rows=await historyFiles(new File([data],'Sample-chats.zip'),'Auto-detect')
assert.deepEqual(rows.map(f=>f.brainSource.provider),['Claude','ChatGPT','WhatsApp'])
writeFileSync(process.argv[2]||'Sample-chats.zip',data)
console.log('PASS starter ZIP contains three synthetic chats')
