import {BufferGeometry,Float32BufferAttribute,WebGLRenderer,Points,ShaderMaterial,Scene,OrthographicCamera,LineSegments,Color,AdditiveBlending,Group,Vector3} from "three"

// Project the same geometry as the software renderer. Upload each vertex once.
export function particles(canvas,gl,cloud,plan,view,small){
 const renderer=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setClearColor(0,0)
 const scene=new Scene(),group=new Group(),camera=new OrthographicCamera(-1,1,1,-1,.1,10)
 camera.position.z=4
 scene.add(group)
 const {pts,tracks,links,tint}=cloud
 const clock={value:0},scale={value:1},resolution={value:1}
 const draw=(list,lines=false,signal=false)=>{
  const positions=[],colors=[],sizes=[],phases=[]
  for(const p of list){
   positions.push(p.x,p.y,p.z)
   const c=new Color(p.hue).convertLinearToSRGB()
   colors.push(c.r,c.g,c.b)
   sizes.push(p.weight);phases.push(p.phase)
  }
  const geom=new BufferGeometry()
  for(const [name,array,n] of [['position',positions,3],['rgb',colors,3],['weight',sizes,1],['phase',phases,1]])geom.setAttribute(name,new Float32BufferAttribute(array,n))
  const material=new ShaderMaterial({transparent:true,blending:AdditiveBlending,depthTest:false,depthWrite:false,uniforms:{time:clock,scale,dpi:resolution},vertexShader:`
   attribute vec3 rgb;attribute float weight,phase;
   varying vec3 color;varying float alpha;
   uniform float time,scale,dpi;
   void main(){
    vec3 v=(modelMatrix*vec4(position,1.)).xyz;
    float d=clamp(.5+v.z*.4,.05,1.);
    color=rgb;
    alpha=${lines?(signal?'0.9':'0.145'):'(.2+.66*d)*(.83+.17*sin(phase+time*2.))'};
    float z=4.6/(4.6-v.z);
    gl_Position=projectionMatrix*viewMatrix*vec4(v.xy*z*scale,v.z,1.);
    gl_PointSize=max(1.25,weight*dpi*(.95+d)*1.46);
   }`,
   fragmentShader:`varying vec3 color;varying float alpha;void main(){
     float intensity=1.;
     ${lines?'':'float r=length(gl_PointCoord-vec2(.5)); intensity=1.-smoothstep(.12,.51,r);'}
     gl_FragColor=vec4(color,alpha*intensity);
   }`})
  const mesh=lines?new LineSegments(geom,material):new Points(geom,material)
  mesh.frustumCulled=false;group.add(mesh);return mesh
 }
 const wire=links.flat(),bright=[]
 for(const row of tracks)for(let i=1;i<row.l.length;i++)(row.hue===tint?bright:wire).push(row.l[i-1],row.l[i])
 draw(wire,true)
 if(bright.length)draw(bright,true,true)
 draw(pts)
 const lights=Array.from({length:8},(_,i)=>({...tracks[0].l[0],hue:i?tint:'#ffffff',weight:i?3.4:5}))
 const glow=draw(lights),coords=glow.geometry.attributes.position
 let w=0,h=0
 function frame(t,width,height,dpi,rot){
  if(w!==width||h!==height){
   w=width;h=height
   renderer.setSize(w,h,false)
   camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;camera.updateProjectionMatrix()
  }
  clock.value=t;scale.value=Math.min(w,h)*(plan==='free'?.465:.449)*(1+.009*Math.sin(t*2.3))
  resolution.value=Math.max(.76,Math.min(1.9,w/490))
  group.rotation.set(rot.pitch,rot.yaw,0)
  for(let i=0;i<8;i++){
   const path=tracks[i?(13*i)%tracks.length:tracks.length-1].l
   const n=((t*.105+.131*i)%1)*(path.length-1),j=Math.floor(n),a=path[j],b=path[j+1],k=n-j
   coords.setXYZ(i,a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k,a.z+(b.z-a.z)*k)
  }
  coords.needsUpdate=true
  renderer.render(scene,camera)
 }
 return {frame,dispose(){group.children.forEach(x=>{x.geometry.dispose();x.material.dispose()});renderer.dispose()}}
}
