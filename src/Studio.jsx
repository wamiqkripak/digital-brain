import React,{useEffect,useMemo,useRef,useState} from 'react'
import {CalendarDays,ScanSearch,LockKeyhole,History,Bell,Orbit,AudioLines,KeyRound,ArrowLeft,ChevronRight,Mic,FolderOpen,ShieldCheck} from 'lucide-react'
import {atTime,dateKey,neighbors,briefing,reconstruct,converse} from './discovery'
import {visuallyRelated,describeMatches} from './intelligence'
import {Replay,ContextPack} from './InsightViews'
import {leads} from './insights'
import {Layers,NotebookTabs} from 'lucide-react'
import {search,pair} from './model'
import {legacyPackage,recoveryCode} from './vault'
import {offer} from './files'
import {dictate,stopVoice} from './voice'
import {spaces,spaceId,spaceTitle,newSpace,switchSpace} from './spaces'
import './studio.css'

const tools=[
 ['Timeline',CalendarDays,'Day, month or year','#a4bcff'],
 ['Visual search',ScanSearch,'Describe a scene or pick a photo','#7ee6da'],
 ['Memory Replay',Layers,'Retrace a project or day','#c3acff'],
 ['Personal AI Context',NotebookTabs,'Prepare a private preview','#a9eed2'],
 ['Vaults',LockKeyhole,'Personal and client','#f1bc87'],
 ['Reconstruct',History,'Piece together clues','#c4a5ff'],
 ['Upcoming',Bell,'Proactive intelligence and reminders','#ff9cad'],
 ['Knowledge graph',Orbit,'Explore links','#81cfff'],
 ['Conversation',AudioLines,'Ask and narrow down','#71e4b6'],
 ['Inheritance',KeyRound,'Choose what to pass on','#f4d69e']
]
const stamp=n=>new Date(n).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})
export function VaultChooser(){
 const [warn,set]=useState('')
 return <div className="vaultChooser"><select aria-label="Choose vault" value={spaceId} onChange={e=>{try{e.target.value==='new'?newSpace():switchSpace(e.target.value)}catch{set('Storage unavailable')}}}>
 <option value="">Personal</option>{spaces().map((id,i)=><option key={id} value={id}>Client {i+1}</option>)}<option value="new">+ New client vault</option></select>{warn}</div>
}
export function ActionBar({launch,count}){
 return <div className="act5">
 <button onClick={()=>launch('')}><Orbit size={16}/> Explore</button>
 <button onClick={()=>launch('Vaults')}><LockKeyhole size={14}/> {spaceTitle()}</button>
 <button onClick={()=>launch('Timeline')}><CalendarDays size={15}/> Timeline</button>
 {count>0&&<button onClick={()=>launch('Upcoming')}><Bell size={14}/>{count}</button>}
 </div>
}
function Row({x,why,open}){
 return <button className="result5" onClick={()=>open(x)}><span><b>{x.title}</b><small>{x.kind} · {stamp(x.time)}{why?' · '+why:''}</small></span><ChevronRight size={16}/></button>
}
function Rows({items,open,empty='No matches in this vault.'}){
 const [limit,set]=useState(16)
 return <>{items.slice(0,limit).map(r=><Row key={(r.x||r).id} x={r.x||r} why={r.why} open={open}/>)}{!items.length&&<p>{empty}</p>}{items.length>limit&&<button className="link" onClick={()=>set(limit+20)}>Show more</button>}</>
}
function Timeline({items,open,replayPeriod}){
 const [mode,change]=useState('Day'),[date,choose]=useState(dateKey(items[0]?.time||Date.now()))
 const key=date.slice(0,mode==='Day'?10:mode==='Month'?7:4)
 const rows=atTime(items,key)
 const years=[...new Set([...items.map(x=>dateKey(x.time).slice(0,4)),date.slice(0,4)])].sort().reverse()
 const periods=[...new Set(items.map(x=>dateKey(x.time).slice(0,key.length)))].sort().reverse()
 return <>
 <div className="rail5">{['Day','Month','Year'].map(v=><button key={v} aria-pressed={mode===v} onClick={()=>change(v)}>{v}</button>)}</div>
 {mode==='Year'?<select aria-label="Timeline year" value={key} onChange={e=>choose(e.target.value+'-01-01')}>{years.map(y=><option key={y}>{y}</option>)}</select>:<input type={mode==='Day'?'date':'month'} aria-label="Timeline period" value={key} onChange={e=>e.target.value&&choose(e.target.value+(mode==='Month'?'-01':''))}/>}
 <div className="rail5">{periods.slice(0,12).map(v=><button key={v} aria-pressed={v===key} onClick={()=>choose((v+'-01-01').slice(0,10))}>{v}</button>)}</div>
 <small>{rows.length} memories · {new Set(rows.map(x=>x.kind)).size} sources · Saved or source dates</small>
 {rows.length>0&&<button className="sub" onClick={()=>replayPeriod(key)}>Replay this {mode.toLowerCase()}</button>}
 <Rows items={rows} open={open}/>
 </>
}
function Visual({items,open,s}){
 const [rows,set]=useState([]),[status,describe]=useState('Search by description or compare a photo. Both run on this device.'),[url,preview]=useState(''),[q,type]=useState('')
 const ctrl=useRef(null)
 useEffect(()=>()=>ctrl.current?.abort(),[])
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 async function byText(e){
 e.preventDefault()
 if(!q.trim())return
 ctrl.current?.abort();set([]);preview('')
 const signal=(ctrl.current=new AbortController()).signal
 describe('Searching your visible photos and videos…')
 try{
 const result=await describeMatches(q.trim(),items,signal)
 if(signal.aborted)return
 set(result.ranked)
 describe(result.ranked.length+' matches · '+(result.indexed?result.indexed+' visual indexes checked.':result.failed?'Visual model unavailable. Showing text results.':'Text and tags only. Index visible memories in Connections → AI search for scene matches.'))
 }catch{if(!signal.aborted)describe('Could not finish the search. Try a shorter description.')}
 }
 async function match(file){
 if(!file)return
 ctrl.current?.abort();set([]);preview('')
 if(file.size>10485760){describe('Choose an image up to 10 MB.');return}
 const signal=(ctrl.current=new AbortController()).signal
 preview(URL.createObjectURL(file));describe('Reading the image…')
 try{
 const ranked=await visuallyRelated(file,items,signal,describe)
 if(signal.aborted)return
 const best=ranked.filter(o=>o.score>.12).slice(0,6)
 const found=best.map(({x})=>({x,why:'Visual similarity · '+x.folder}))
 const seen=new Set(best.map(r=>r.x.id))
 for(const {x} of best.slice(0,3))for(const r of neighbors(x,items,s).slice(0,4)){
 if(seen.has(r.x.id))continue
 found.push({x:r.x,why:'Shared context · '+r.label});seen.add(r.x.id)
 }
 set(found);describe(found.length?'Closest images first, then related clues. Locations come from saved text and tags.':'No matching photos. Try a different image or unlock private search.')
 }catch{if(!signal.aborted)describe('Unable to compare that image. Try a smaller JPG or PNG.')}
 }
 return <><form className="search6" onSubmit={byText}><label>What do you remember?<input type="search" aria-label="Describe a photo" placeholder="Picnic, red blanket, school friends…" value={q} onChange={e=>{ctrl.current?.abort();type(e.target.value);set([]);preview('');describe('Search descriptions, scenes and text inside your photos.')}}/></label>
 <button className="primary" disabled={!q.trim()}>Find photos</button></form>
 <label className="pick5">{url?<img src={url} alt="Search reference"/>:<ScanSearch/>} Compare a reference photo (optional)<input className="file5" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{type('');match(e.target.files[0]);e.target.value=''}}/></label><small role="status">{status}</small>{!!rows.length&&<Rows items={rows} open={open}/>}</>
}
function Recall({items,s,open}){
 const [query,type]=useState('')
 const rows=useMemo(()=>reconstruct(items,query,s),[items,query,s])
 return <><p>Enter fragments you remember. Possible connections stay separate until you confirm them.</p>
 <input aria-label="Event clues" value={query} onChange={e=>type(e.target.value)} placeholder="Kyoto, flight, spring…"/>
 {query&&<><small>{rows.length} results · {new Set(rows.map(x=>x.x.kind)).size} sources</small><Rows items={rows} open={open}/></>}</>
}
function Graph({items,s,open,commit}){
 const [id,select]=useState(items[0]?.id),[q,type]=useState('')
 const anchor=items.find(x=>x.id===id)||items[0]
 const links=useMemo(()=>anchor?neighbors(anchor,items,s).slice(0,8):[],[anchor,s,items])
 if(!anchor)return <p>Add memories to begin building connections.</p>
 const edit=(row,field)=>{const key=pair(anchor.id,row.x.id);commit({...s,[field]:[...new Set([...s[field],key])]},field==='links'?'Connection saved':'Suggestion dismissed')}
 return <>
 <input aria-label="Find a graph memory" value={q} onChange={e=>type(e.target.value)} placeholder="Find a memory to explore"/>
 {q&&search(items,q).slice(0,5).map(x=><button key={x.id} className="sub" onClick={()=>{select(x.id);type('')}}>{x.title}</button>)}
 <div className="orb5"><svg viewBox="0 0 320 206" aria-label="Connected memories">
 {links.map(({x,exact},i)=>{const theta=2*Math.PI*i/links.length,a=160+124*Math.cos(theta),b=103+77*Math.sin(theta)
 return <g key={x.id} role="button" tabIndex="0" aria-label={'Explore '+x.title} onClick={()=>select(x.id)} onKeyDown={e=>{if(e.key==='Enter')select(x.id)}}>
 <line x1="160" y1="103" x2={a} y2={b} stroke={exact?'#89ffe0':'#ada4ff'} strokeDasharray={exact?'':'4 6'}/>
 <circle cx={a} cy={b} r="18" fill="#282445" stroke={exact?'#89ffe0':'#ada4ff'}/><text x={a} y={b+5}>{i+1}</text></g>})}
 <circle cx="160" cy="103" r="28" fill="#9575eb"/><text x="160" y="108">Focus</text>
 </svg></div><button className="sub" onClick={()=>open(anchor)}>{anchor.title}</button>
 <small>Solid lines are exact or confirmed. Dotted lines suggest shared people, projects, places or topics.</small>
 {!links.length&&<p>No shared clues found for this memory.</p>}
 {links.map((r,i)=><div key={r.x.id}><Row x={r.x} open={open} why={(i+1)+' · '+r.label}/>{!r.exact&&<div className="rail5"><button onClick={()=>edit(r,'links')}>Confirm link</button><button onClick={()=>edit(r,'dismissed')}>Dismiss</button></div>}</div>)}</>
}

function Conversation({items,open}){
 const [state,set]=useState({rows:null,history:[]}),[q,type]=useState(''),[phase,listen]=useState(''),[error,msg]=useState('')
 useEffect(()=>()=>stopVoice(true),[])
 function ask(words){
 if(!words.trim())return
 set(prev=>{
 const answer=converse(items,prev.rows,words)
 if(answer.reset)return {rows:null,history:[]}
 const entry={words,n:answer.rows.length}
 return {rows:answer.rows.length?answer.rows:prev.rows,history:[...prev.history,entry].slice(-6)}
 })
 type('')
 }
 async function record(){
 if(phase){stopVoice();return}
 msg('')
 try{await dictate({continuous:true,onState:listen,onPhrase:ask})}catch(e){msg(e.message)}
 }
 const last=state.history.at(-1)
 return <><p>Search by voice or type. Try “Kyoto”, then “only photos” or “सिर्फ फोटो”. Say “reset” to start again.</p>
 <small>English · हिन्दी · Hinglish · 3 minutes per recording</small>
 <button className={'voiceNote sub '+(phase?'listening':'')} onClick={record}><Mic size={16}/>{phase?'Stop listening':'Start conversation'}</button>
 {(phase||error)&&<small role="status">{error||phase}</small>}
 <form onSubmit={e=>{e.preventDefault();ask(q)}} className="chat5"><input value={q} aria-label="Follow-up" onChange={e=>type(e.target.value)} placeholder="What do you remember?"/><button className="primary">Ask</button></form>
 {state.history.map((e,i)=><div className="utterance5" key={i}><span>{e.words}</span><small>{e.n} found</small></div>)}
 {last&&<><button className="link" onClick={()=>ask('reset')}>Reset conversation</button>{last.n?<Rows items={state.rows} open={open}/>:<p>No match. Try another clue against your last successful results.</p>}</>}
 </>
}
function Upcoming({items,s,open,commit,demo}){
 const prefs=s.preferences||{},cfg=prefs.brief||{}
 const [id,select]=useState(items[0]?.id||''),[time,pick]=useState('')
 const update=delta=>commit({...s,preferences:{...prefs,brief:{...cfg,...delta}}},'Briefing preferences saved')
 const upcoming=briefing(items,cfg)
 const suggestions=leads(items,cfg).filter(r=>!upcoming.some(a=>a.x.id===r.x.id))
 return <><p>Show meeting and deadline reminders inside the unlocked app. It checks dated memories and times you set. No external calendar access.</p>
 <button className="sub" onClick={()=>update({enabled:!cfg.enabled})}>{cfg.enabled?'Turn off briefings':'Allow in-app briefings'}</button>
 {cfg.enabled&&<>
 <label>Look ahead<select aria-label="Briefing horizon" value={cfg.days||3} onChange={e=>update({days:Number(e.target.value)})}>{[1,3,7,30].map(n=><option key={n} value={n}>{n} {n===1?'day':'days'}</option>)}</select></label>
 <small>Dates use YYYY-MM-DD, at 09:00 local time if no hour is present.</small>
 {upcoming.map(e=><div className="brief5" key={e.x.id}><Row x={e.x} open={open} why={(e.auto?'Detected · ':'')+new Date(e.time).toLocaleString()}/>
 {neighbors(e.x,items,s).slice(0,2).map(n=><Row key={n.x.id} x={n.x} why={'Related · '+n.label} open={open}/>)}
 <button className="link" onClick={()=>update({hidden:{...cfg.hidden,[e.x.id]:e.mark}})}>Dismiss reminder</button></div>)}
 {!upcoming.length&&<small>No upcoming dates found.</small>}
 <strong>Proactive intelligence</strong>
 <small>Possible commitments from the past 30 days. Review the source before scheduling a reminder. Nothing is sent.</small>
 {suggestions.map(({x,why})=><div className="brief5" key={x.id}><Row x={x} open={open} why={why}/>
 <button className="link" onClick={()=>{select(x.id);pick('');document.querySelector('[aria-label="Reminder time"]')?.focus()}}>Choose reminder time</button>
 <button className="link" onClick={()=>update({reviewed:{...cfg.reviewed,[x.id]:x.time}})}>Mark reviewed</button></div>)}
 {!suggestions.length&&<small>No open suggestions.</small>}
 {items.length>0&&<><label>Attach a reminder<select aria-label="Reminder memory" value={id} onChange={e=>select(e.target.value)}>{items.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
 <input type="datetime-local" aria-label="Reminder time" value={time} onChange={e=>pick(e.target.value)}/>
 <button className="primary" disabled={!time||!(new Date(time)>new Date())} onClick={()=>update({dates:{...cfg.dates,[id]:time},hidden:{...cfg.hidden,[id]:null}})}>Save reminder</button>
 {cfg.dates?.[id]&&<button className="link" onClick={()=>update({dates:{...cfg.dates,[id]:null}})}>Remove scheduled time</button>}</>}
 </>}{demo&&<small>Sample settings last until reload.</small>}</>
}
function Legacy({items}){
 const [recipient,name]=useState(''),[instructions,note]=useState(''),[selected,pick]=useState([]),[code]=useState(()=>recoveryCode()),[saved,confirm]=useState(false),[status,msg]=useState(''),[busy,wait]=useState(false)
 const active=useRef(true)
 useEffect(()=>{active.current=true;return()=>{active.current=false}},[])
 async function give(){
 wait(true)
 try{
 const result=await legacyPackage(items.filter(x=>selected.includes(x.id)),recipient,instructions,code)
 if(!active.current)return
 await offer(result,'selected-memories.brain')
 msg('Encrypted package prepared. Give the code separately to a trusted person. They can restore it in a new vault.')
 }catch{msg('Package creation failed. Check file access or select fewer memories.')}finally{wait(false)}
 }
 return <><p>Create a separate encrypted copy for someone you trust. Only the selected items, their text and included originals go into it. Anyone with both the package and its code can read it.</p>
 <input aria-label="Recipient" value={recipient} onChange={e=>name(e.target.value)} placeholder="Intended recipient"/>
 <textarea aria-label="Handoff instructions" value={instructions} placeholder="Instructions for your recipient" onChange={e=>note(e.target.value)}/>
 <small>Choose individual memories. Cloud excerpts contain no original file.</small>
 <div className="heirs5">{items.map(x=><label key={x.id}><input type="checkbox" checked={selected.includes(x.id)} onChange={e=>pick(e.target.checked?[...selected,x.id]:selected.filter(i=>i!==x.id))}/>{x.title}{x.secret?' · Private':''}</label>)}</div>
 <small>New recovery code for this package only</small><code className="code5">{code}</code>
 <label className="check5"><input type="checkbox" checked={saved} onChange={e=>confirm(e.target.checked)}/>I saved this code separately.</label>
 <button className="primary" disabled={busy||!saved||!recipient.trim()||!selected.length} onClick={give}>Export {selected.length} selected memories</button>
 <small role="status">{status||'No automatic transfer, email, beneficiary verification or legal designation.'}</small></>
}
export default function Studio(props){
 const {tool,launch,demo,start,items}=props
 const screens={'Timeline':Timeline,'Memory Replay':Replay,'Personal AI Context':ContextPack,'Visual search':Visual,'Reconstruct':Recall,'Upcoming':Upcoming,'Knowledge graph':Graph,'Conversation':Conversation,'Inheritance':Legacy}
 const Current=screens[tool]
 return <section className="v5">
 {tool&&<button className="link" onClick={()=>launch('')}><ArrowLeft size={15}/> All tools</button>}
 {!tool?<><small>{spaceTitle()} · {items.length} visible memories</small><div className="tools5">{tools.map(([name,Icon,description,color])=><button key={name} style={{'--glow':color}} onClick={()=>launch(name)}><Icon size={21}/><b>{name}</b><small>{description}</small></button>)}</div></>:tool==='Vaults'?<><p>Switching closes this session. Each vault has its own encrypted storage, passphrase, recovery code and connected Google accounts.</p>
 <VaultChooser/><small>Vault labels stay on this device. Give each vault a different passphrase. The phone gallery and device biometric key are reserved for Personal.</small>{demo&&<button className="primary" onClick={start}>Set up this vault</button>}</>:tool==='Inheritance'&&(demo||spaceId)?<p>Inheritance is available only inside your real personal vault. Client data is excluded.</p>:Current?<Current {...props}/>:null}
 </section>
}
