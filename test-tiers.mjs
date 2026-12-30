import assert from "node:assert/strict"
import {tiers,limitBytes,currentTier,checkGrowth} from "./src/tiers.js"
import {readFileSync} from 'node:fs'
const active={}
for(const [key,gb] of Object.entries({free:5,basic:20,standard:50,premium:100})){
 if(key!=='free')active[key]={}
 assert.equal(currentTier({entitlements:{active}}),key)
 const max=gb*1e9
 assert.equal(limitBytes(key),max)
 checkGrowth(max,0,key)
 assert.throws(()=>checkGrowth(max+1,max,key),/capacity/)
 checkGrowth(max+1,max+2,key)
 assert.ok(readFileSync("public"+tiers[key].image).length>1000)
 console.log('PASS',key,gb,'GB, map asset, entitlement priority, over-limit rejection and downgrade deletion')
}
assert.equal(currentTier({entitlements:{active:{}}}),'free')

