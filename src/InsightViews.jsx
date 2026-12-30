import React,{useState,useMemo} from 'react'
import {History,Copy,ChevronRight} from 'lucide-react'
import {dateKey} from './discovery'
import {search} from './model'
import {replay,allowedContext,buildContext} from './insights'
import './insights.css'

export function Replay({items,open,initialPeriod}){
 const [date,pick]=useState(initialPeriod||dateKey(items[0]?.time||Date.now()))
 const [mode,setMode]=useState(date.length===4?'Year':date.length===7?'Month':'Day')
 const [q,type]=useState(''),[limit,more]=useState(24)
 const period=date.slice(0,{Day:10,Month:7,Year:4}[mode])
 const results=useMemo(()=>replay(items,period,q),[items,period,q])
 const years=[...new Set([date.slice(0,4),...items.map(x=>dateKey(x.time).slice(0,4))])].sort().reverse()
 return <>
 <div className="rail5">{['Day','Month','Year'].map(m=><button key={m} aria-pressed={m===mode} onClick={()=>{setMode(m);pick((date+'-01-01').slice(0,10));more(24)}}>{m}</button>)}</div>
 {mode==='Year'?<select aria-label="Replay year" value={period} onChange={e=>pick(e.target.value)}>{years.map(y=><option key={y}>{y}</option>)}</select>:
 <input aria-label="Replay period" type={mode==='Day'?'date':'month'} value={period} onChange={e=>e.target.value&&pick(e.target.value)}/>}
 <input type="search" aria-label="Replay topic" placeholder="Filter by project, person or phrase" value={q} onChange={e=>{type(e.target.value);more(24)}}/>
 <div className="summary6"><History size={18}/><span>{results.length} memories · {new Set(results.map(x=>x.kind)).size} types</span></div>
 <small>Oldest first, using source dates when available and saved dates otherwise. Open any step to see its source.</small>
 {results.length>0?<><button className="sub" onClick={()=>open(results.at(-1))}>Resume at the latest memory <ChevronRight size={15}/></button>
 <div className="sequence6">{results.slice(0,limit).map((x,i)=>{
 const day=dateKey(x.time)
 return <React.Fragment key={x.id}>{(!i||dateKey(results[i-1].time)!==day)&&<strong>{day}</strong>}
 <button onClick={()=>open(x)}><small>{new Date(x.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} · {x.kind} · {x.folder}</small><b>{x.title}</b></button></React.Fragment>
 })}</div>{results.length>limit&&<button className="link" onClick={()=>more(limit+24)}>More steps</button>}</>:<p>No memories for this period and topic. Try a wider date range.</p>}
 </>
}
export function ContextPack({items}){
 const [query,type]=useState(''),[ids,choose]=useState([]),[msg,status]=useState(''),[limit,more]=useState(20)
 const safe=useMemo(()=>items.filter(allowedContext),[items])
 const matches=useMemo(()=>query.trim()?search(safe,query):safe,[safe,query])
 const preview=useMemo(()=>buildContext(safe,ids),[safe,ids])
 async function copy(){
  try{await navigator.clipboard.writeText(preview);status('Copied to your clipboard. Nothing was sent to an assistant.')}
  catch{status('Clipboard unavailable. Select and copy the preview manually.')}
 }
 return <>
 <p>Choose up to eight sources for a conversation. Private memories and detected credentials are excluded. Only excerpts are included.</p>
 <input aria-label="Context search" type="search" placeholder="Search for a project or topic" value={query} onChange={e=>{type(e.target.value);more(20)}}/>
 <div className="heirs5">{matches.slice(0,limit).map(x=><label key={x.id}><input type="checkbox" checked={ids.includes(x.id)} disabled={ids.length>=8&&!ids.includes(x.id)} onChange={e=>{choose(e.target.checked?[...ids,x.id]:ids.filter(i=>i!==x.id));status('')}}/><span>{x.title}<small>{x.kind} · {dateKey(x.time)}</small></span></label>)}</div>
 {!matches.length&&<small>No eligible sources found.</small>}
 {matches.length>limit&&<button className="link" onClick={()=>more(limit+20)}>More sources</button>}
 {preview&&<><div className="summary6">{ids.length} selected · Review before copying<button className="link" onClick={()=>{choose([]);status('')}}>Clear</button></div>
 <textarea rows={8} readOnly aria-label="Context preview" value={preview}/>
 <small>Common links, numbers and email addresses are masked. Check for names and other sensitive details. Copying places the preview on the system clipboard.</small>
 <button className="primary" onClick={copy}><Copy size={16}/> Copy reviewed context</button></>}
 <small role="status">{msg||'Local preview only. No assistant is connected.'}</small>
 </>
}
