import React from 'react'
import {Check,X,RotateCcw,FolderOpen,Camera} from 'lucide-react'
export function Refine({items,state,onChange,open}){
 const candidate=items[0]
 const total=state.skip.length
 return <div className="refine">
 <div className="hint">{state.like?'Closer matches':'Best guess'}{(total>0||state.like)&&<button onClick={()=>onChange({skip:[],like:null})}><RotateCcw size={13}/> Reset</button>}</div>
 {candidate?<><button className="guess" onClick={()=>open(candidate)}>{candidate.title}</button>
 <div className="refineActions">
 <button onClick={()=>open(candidate)}><Check size={14}/> Found it</button>
 <button disabled={items.length<2} onClick={()=>onChange({...state,like:candidate,skip:[...state.skip,candidate.id]})}>More like this</button>
 <button onClick={()=>onChange({...state,skip:[...state.skip,candidate.id]})}><X size={14}/> Skip</button>
 </div></>:<small>Try a different clue or reset your choices.</small>}
 </div>
}
export function Albums({items,folder,pick}){
 const groups=new Map()
 for(const x of items)if(x.kind==='Photo'&&x.folder)groups.set(x.folder,1+(groups.get(x.folder)||0))
 if(!groups.size)return null
 return <div className="smartAlbums">
 {[...groups].sort((a,b)=>b[1]-a[1]).map(([name,count])=>
 <button type="button" key={name} aria-pressed={name===folder} onClick={()=>pick(folder===name?'All folders':name)}>
 <FolderOpen size={16}/><b>{name}</b><small>{count}</small></button>)}
 </div>
}
