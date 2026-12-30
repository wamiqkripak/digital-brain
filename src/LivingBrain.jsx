import React,{useEffect,useRef} from "react"
import {particles} from "./particleRenderer"
import {Euler,Matrix4,Vector3} from 'three'
const {sin,cos,PI,sqrt,pow}=Math, TAU=2*PI
export const home=plan=>plan==='free'?{yaw:-.91,pitch:.22}:{yaw:0,pitch:0}
// A deterministic point cloud with actual depth. Each row traces a continuous filament.
function make(plan){
 let seed=773
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const pts=[],tracks=[],links=[]
 const tint=plan==='basic'?'#ff883a':plan==='standard'?'#16fce9':plan==='premium'?'#ff394b':'#b4a8ff'
 const cool=plan==='free'?['#41ddff','#548aff','#9d89ff','#e08aff','#ff80cd']:['#899bbd','#d0e2ff','#cbd8ff','#e8ecff','#ffffff']
 function point(x,y,z,hue,weight=1){
 const p={x,y,z,hue,weight,phase:rand()*TAU}
 pts.push(p);return p
 }
 function strand(n,fn,hue,width){
 const l=[]
 for(let j=0;j<=n;j++){const a=fn(j/n);l.push(point(...a,hue,.85+rand()*.75))}
 tracks.push({l,hue,width})
 return l
 }
 if(plan==='free'){
 // Two folded hemispheres separated by a medial fissure, with a paired cerebellum and brainstem.
 for(const side of [-1,1]){
 for(let j=0;j<47;j++){
 const v=-1.48+j/46*2.96
 const line=[]
 for(let k=0;k<=110;k++){
 const u=TAU*k/110
 const t=u+.10*sin(6*v+u*3)+.035*sin(u*8-3*v)
 const a=v+.085*sin(5*u+v*5)*cos(v)+.04*sin(12*u-v*2)
 const folds=sin(14*a+1.8*sin(5*t+2*a)+.7*cos(t*9))
 const r=1-.082*pow(.5+.5*folds,3)-.028*pow(.5+.5*cos(17*t+5*a),5)
 const z=sin(t)*cos(a)*r
 const x=side*(.035+.409*(1+cos(t)*cos(a)*r))
 const y=.105+.715*sin(a)*r+.067*z-.09*pow(Math.abs(z),3)
 const c=cool[Math.min(4,Math.max(0,Math.floor(2.25+x*1.8+z*1.25+.46*sin(t*4))))]
 line.push(point(x,y,z*1.07,c,.5+rand()*.8+(folds<-.6?.42:0)))
 }
 tracks.push({l:line,hue:line[20].hue,width:.56})
 }
 for(let i=0;i<16;i++){
 const v=-1.48+i*.195
 strand(48,t=>[side*.23+.26*cos(TAU*t)*cos(v),-.49+.225*sin(v)+.012*sin(14*PI*t),-.53+.40*sin(TAU*t)*cos(v)],cool[1+i%3],.44)
 }
 }
 for(let i=0;i<15;i++)strand(19,t=>[.10*sin(TAU*i/15)*(1-.36*t),-.41-t*.45,-.19-.29*t+.09*cos(TAU*i/15)],cool[2],.38)
 }else if(plan==='basic'){
 for(let j=0;j<78;j++){
 const v=(j/77-.5)*PI
 strand(130,t=>{
 const u=TAU*t+.8*v,b=v+.13*sin(u*3+v*4)*cos(v),r=.91+.064*sin(17*v+sin(3*u)+cos(v*4))
 return [r*cos(b)*cos(u),r*sin(b)+.11*cos(u)*cos(b),r*cos(b)*sin(u)]
 },cool[j%4],.6)
 }
 strand(132,t=>{const x=1.90*(t-.5);return [x,.38*x+.07*sin(5*x),sqrt(Math.max(.01,1-1.16*x*x))]},tint,2.4)
 }else if(plan==='standard'){
 for(let j=0;j<66;j++){
 const q=j/65,r=.042+.87*pow(q,.78)
 strand(105,t=>{const a=t*TAU+q*1.95,d=r*(1+.073*sin(6*a+q*6)+.036*cos(11*a-5*q))
 return [d*cos(a)-.17*(1-q),d*sin(a)-.22*(1-q),.59-1.48*(1-q)**3+.17*sin(5*a+3*q)*r]},cool[j%4],.35)
 }
 const net=Array.from({length:240},(_,i)=>{const a=rand()*TAU,r=.76+.25*rand();return point(r*cos(a),r*sin(a),rand()-.4,'#e8fcff',rand()*2+1)})
 for(const p of net)for(const q of net)if(q.x>p.x&&(p.x-q.x)**2+(p.y-q.y)**2+(p.z-q.z)**2<.055)links.push([p,q])
 strand(183,t=>[1.25*t-.17,.65*t-.22+.078*sin(9*t),-.8+1.66*t],tint,2.2)
 }else{
 // A looping axon crosses in front of its stem and sweeps out into an open tail.
 const vine=t=>{
 const arcs=[
 [[-.88,-.19],[-.64,.09],[-.24,-.04],[.26,.39]],
 [[.26,.39],[.87,.93],[.05,1.05],[-.39,.47]],
 [[-.39,.47],[-.87,-.14],[-.71,-.92],[-.04,-.74]],
 [[-.04,-.74],[.35,-.64],[.46,-.15],[.89,-.08]]]
 const i=Math.min(3,Math.floor(4*t)),u=4*t-i,v=1-u
 const [a,b,c,d]=arcs[i]
 const coord=j=>v*v*v*a[j]+3*v*v*u*b[j]+3*v*u*u*c[j]+u*u*u*d[j]
 return [coord(0),coord(1),.35*cos(TAU*t-.6)+.11*sin(TAU*2*t)]
 }
 for(let j=0;j<29;j++){
 const d=j/29*TAU
 strand(110,t=>{let [x,y,z]=vine(t)
 return [x+.071*cos(d+11*t),y+.076*sin(9*t+d),z+.088*cos(d+17*t)]},cool[j%4],.32)
 }
 for(let j=0;j<420;j++){
 const t=rand(),[x,y,z]=vine(t),h=.048+.14*rand(),a=rand()*TAU
 const from=point(x,y,z,cool[2],.7)
 for(let i=1;i<=3;i++){
 const p=point(x+cos(a+.18*i)*h,y+sin(a+.18*i)*h,z+(rand()-.5)*.27,cool[3],1+rand())
 links.push([from,p])
 }
 }
 strand(204,vine,tint,2.9)
 }
 for(let i=0;i<270;i++){
 const a=rand()*TAU,b=rand()*PI,r=.92+.29*rand()
 point(r*sin(b)*cos(a),r*cos(b),r*sin(b)*sin(a),cool[i%4],rand()*.87+.3)
 }
 return {pts,links,tracks,tint}
}
export default function LivingBrain({plan,view,small=false}){
 const ref=useRef()
 useEffect(()=>{
 const el=ref.current
 const gl=el.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true})
 const ctx=gl?null:el.getContext('2d',{alpha:true})
 const {pts,tracks,links,tint}=make(plan)
 const gpu=gl?particles(el,gl,{pts,tracks,links,tint},plan,view,small):null
 el.dataset.renderer=gpu?'WebGL2':'Canvas'
 const rot={...view.current}
 let frames=0,since=performance.now()
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const v=new Vector3(),matrix=new Matrix4(),euler=new Euler()
 let stamp='',id,last=0,w=0,h=0,visible=true
 const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting})
 observer.observe(el)
 function draw(ts){
 id=requestAnimationFrame(draw)
 if(!visible||document.hidden||(!small&&document.querySelector('dialog[open]')&&!el.closest('dialog'))||ts-last<14)return
 const ease=reduce?1:1-Math.exp(-Math.min(100,ts-last)/58)
 if(ts-since>1000){el.dataset.fps=String(Math.round(frames*1000/(ts-since)));since=ts;frames=0}
 last=ts
 const dpi=Math.min(window.devicePixelRatio||1,1.8)
 const width=Math.round(el.clientWidth*dpi),height=Math.round(el.clientHeight*dpi)
 if(!width||!height)return
 if(reduce){const next=[width,height,view.current.yaw,view.current.pitch,view.current.manual].join(',');if(stamp===next)return;stamp=next}
 if(width!==w||height!==h){w=width;h=height;if(!gpu){el.width=w;el.height=h}}
 frames++
 const t=reduce?0:ts*.001,look=view.current
 const yaw=look.yaw+(look.manual?0:.28*sin(t*.44)),pitch=look.pitch+(look.manual?0:.09*cos(t*.57))
 rot.yaw+=(yaw-rot.yaw)*ease;rot.pitch+=(pitch-rot.pitch)*ease
 if(gpu){gpu.frame(t,w,h,dpi,rot);return}
 matrix.makeRotationFromEuler(euler.set(rot.pitch,rot.yaw,0,'XYZ'))
 const scale=Math.min(w,h)*(plan==="free"?.465:.449)*(1+.009*sin(2.3*t))
 ctx.clearRect(0,0,w,h)
 ctx.globalCompositeOperation="lighter"
 for(const p of pts){
 v.set(p.x,p.y,p.z).applyMatrix4(matrix)
 const s=scale*4.6/(4.6-v.z)
 p.px=w*.5+v.x*s;p.py=h*.5-v.y*s;p.depth=Math.max(.08,Math.min(1,(v.z+1.24)*.46))
 }
 ctx.lineJoin='round'
 for(const row of tracks){
 const {l,hue,width}=row,hot=hue===tint
 ctx.strokeStyle=hue;ctx.globalAlpha=hot?.94:.17
 ctx.lineWidth=dpi*width;ctx.beginPath()
 for(let j=0;j<l.length;j++)ctx.lineTo(l[j].px,l[j].py)
 if(hot){ctx.shadowColor=tint;ctx.shadowBlur=10*dpi}
 ctx.stroke();ctx.shadowBlur=0
 }
 ctx.lineWidth=dpi*.48;ctx.strokeStyle='#d9edff';ctx.globalAlpha=.21;ctx.beginPath()
 for(const [a,b] of links){ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py)}ctx.stroke()
 const particleScale=Math.max(.78,Math.min(1.9,w/495))
 for(const p of pts){
 ctx.fillStyle=p.hue
 ctx.globalAlpha=(.18+.65*p.depth)*(.78+.22*sin(t*2+p.phase))
 const r=p.weight*particleScale*(.7+p.depth)
 ctx.fillRect(p.px-r/2,p.py-r/2,r,r)
 }
 for(let i=0;i<8;i++){
 const track=tracks[i===0?tracks.length-1:(i*13)%tracks.length].l
 const p=track[Math.floor(((t*.105+.131*i)%1)*track.length)]
 const g=ctx.createRadialGradient(p.px,p.py,0,p.px,p.py,16*dpi)
 g.addColorStop(0,'#fff');g.addColorStop(.19,tint);g.addColorStop(1,'transparent')
 ctx.globalAlpha=.4+.3*sin(t*3+i);ctx.fillStyle=g;ctx.fillRect(p.px-16*dpi,p.py-16*dpi,32*dpi,32*dpi)
 }
 }
 id=requestAnimationFrame(draw)
 return()=>{cancelAnimationFrame(id);observer.disconnect();gpu?.dispose()}
 },[plan,view,small])
 return <canvas ref={ref} className="livingBrain" aria-label={plan+" interactive 3D brain"}/>
}
