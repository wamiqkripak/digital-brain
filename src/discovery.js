import {search,norm,related,pair} from './model.js'
const pad=n=>String(n).padStart(2,'0')
export function dateKey(stamp){
 const d=new Date(stamp)
 return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
}
export const atTime=(items,key)=>items.filter(x=>dateKey(x.time).startsWith(key)).sort((a,b)=>b.time-a.time)
const stop=new Set('that from this about with after your what where email photo screenshot personal meeting notes find near next need their there they were very when first then work which will document pictures free password code google data http www into while please some have back send show something text title memory saved until example test mail com gmail screenshot'.split(' '))
for(const word of 'and are for all the not was can has had how out you our its his her but any one two via who may new now also see use used day https here those these during again other more than they only their would could should which where when before after each over about under just some spring summer winter autumn'.split(' '))stop.add(word)
function clues(text){return [...new Set(norm(text).split(' ').filter(x=>x.length>=3&&!stop.has(x)&&!/^\d+$/.test(x)))].slice(0,90)}
export function signals(x){
 const text=(x.title+' '+(x.text||'').slice(0,1800))
 const tagNames=(x.tags||[]).map(norm).filter(t=>t.length>1&&!stop.has(t))
 const labels=[...text.matchAll(/(?:^|\n|[.;]\s+)(?:from|person|people|place|location|decision|project|client|contact)\s*:\s*([^\n<>.,;]{2,50})/gi)].map(m=>norm(m[1]))
 return {strong:new Set([...tagNames,...labels,...clues(x.title)]),more:new Set(clues(text)),labels}
}
export function neighbors(anchor,items,state){
 const a=signals(anchor)
 return items.filter(x=>x.id!==anchor.id).map(x=>{
 const b=signals(x)
 const exact=related(anchor,x,state)
 const terms=[...a.strong].filter(t=>b.strong.has(t)||b.more.has(t))
 const overlap=[...a.more].filter(t=>b.more.has(t)&&!terms.includes(t))
 const sameDay=dateKey(x.time)===dateKey(anchor.time)
 const label=exact?'Confirmed':terms.slice(0,2).join(' · ')||overlap.slice(0,2).join(' · ')
 // Sharing a date can break ties, but cannot turn a single body word into a link.
 return {x,exact,label,weight:exact?100:terms.length*5+overlap.length+(sameDay?0.5:0)}
 }).filter(r=>r.exact||(r.label&&r.weight>=2&&!state.dismissed.includes(pair(anchor.id,r.x.id)))).sort((a,b)=>b.weight-a.weight)
}
export function reconstruct(items,query,state){
 if(!query.trim())return []
 const direct=search(items,query).slice(0,20)
 const words=clues(query)
 const top=direct.map(x=>{
 const hay=norm([x.title,x.text,x.folder,...x.tags].join(' '))
 return {x,words:words.filter(t=>hay.includes(t))}
 }).sort((a,b)=>b.words.length-a.words.length)
 const seen=new Set(direct.map(x=>x.id))
 const out=top.map(r=>({x:r.x,why:r.words.slice(0,4).join(' · ')||'Text match'}))
 for(const r of top.slice(0,3)){
 for(const n of neighbors(r.x,items,state).slice(0,5)){
 if(!seen.has(n.x.id)){
 out.push({x:n.x,why:(n.exact?'Linked':'Possible')+' · '+n.label})
 seen.add(n.x.id)
 }
 }
 }
 return out.slice(0,30)
}
const lexicon={तस्वीर:'photo',तस्वीरें:'photo',फोटो:'photo',फ़ोटो:'photo',ईमेल:'email',मेल:'email',दस्तावेज़:'document',दस्तावेज:'document',स्कूल:'school',पिकनिक:'picnic',रसीद:'receipt',काम:'work',यात्रा:'travel',मीटिंग:'meeting',चैट:'chat',फाइल:'document',नोट:'note',नोट्स:'note',tasveer:'photo',tasveerein:'photo',tasveeron:'photo',photos:'photo',pictures:'photo',emails:'email',documents:'document',receipts:'receipt',notes:'note'}
const types={email:'Email',gmail:'Email',photo:'Photo',document:'Document',note:'Note',video:'Video',chat:'Chat'}
const filler=new Set('my show for please find me only just those ones more mujhe dikhao dikha do dekhao meri mere mera ki ka ke wali wale ko hain hai aur woh unme se sirf bas और में से दिखाओ मेरे मुझे मेरी की का के सिर्फ वाली वाले वो ढूंढो'.split(' '))
export function converse(items,previous,phrase){
 const raw=phrase.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().split(/\s+/)
 if(raw.some(w=>['reset','clear','रीसेट'].includes(w)))return {rows:items,reset:true}
 const words=raw.map(w=>lexicon[w]||w)
 const kind=words.map(w=>types[w]).find(Boolean)
 const day=words.some(w=>['yesterday','कल','kal'].includes(w))?1:words.some(w=>['today','आज','aaj'].includes(w))?0:null
 const date=new Date();date.setDate(date.getDate()-(day||0))
 const terms=words.filter(w=>!types[w]&&!filler.has(w)&&!['today','कल','आज','yesterday','kal','aaj'].includes(w))
 const prior=previous??items
 const scoped=prior.filter(x=>(!kind||kind===x.kind)&&(day===null||dateKey(x.time)===dateKey(date)))
 const localized=terms.join(' ')
 const rows=localized?search(scoped,localized):scoped
 return {rows,query:localized,kind}
}
export function briefing(items,settings,now=Date.now()){
 if(!settings?.enabled)return []
 const events=[]
 for(const x of items){
 const manual=settings.dates?.[x.id]
 const text=x.title+' '+(x.text||'').slice(0,3000)
 const parsed=/\b(meeting|due|appointment|deadline|interview|call|renewal|renews?|expires?|trial ends?|return by|submit by|follow up)\b/i.test(text)&&text.match(/\b20\d\d-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?\b/)?.[0]
 const mark=manual||parsed
 if(!mark)continue
 if(typeof mark==='string'&&dateKey(new Date(mark.slice(0,10)+'T12:00'))!==mark.slice(0,10))continue
 const time=new Date(mark.length===10?mark+'T09:00':mark).getTime()
 if(time>=now&&time<=now+86400000*(settings.days||3)&&settings.hidden?.[x.id]!==mark)
 events.push({x,time,mark,auto:!manual})
 }
 return events.sort((a,b)=>a.time-b.time)
}
