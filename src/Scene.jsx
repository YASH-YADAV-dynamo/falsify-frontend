import { useEffect, useRef } from 'react'
import * as THREE from 'three'

function start(canvas){
let renderer
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true})}catch{renderer=null}
if(renderer){
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
renderer.setClearColor(0x07090b,1)
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(32,1,.1,100)
const world=new THREE.Group();scene.add(world)

// price path: a random walk drawn as candles; the last 20% sits behind a sealed wall
const N=60,STEP=.26,SEAL=48,rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})()
let p=0;const pts=[];for(let i=0;i<N;i++){p+=(rnd()-.5)*.5+.015;pts.push(p)}
const xOf=i=>(i-N/2)*STEP,base=Math.min(...pts)
const box=new THREE.BoxGeometry(STEP*.55,1,STEP*.55);box.translate(0,.5,0)
const mat=new THREE.MeshBasicMaterial({vertexColors:false})
const bars=new THREE.InstancedMesh(box,mat,N);world.add(bars)
const m=new THREE.Matrix4(),c=new THREE.Color()
const G=new THREE.Color('#39ff88'),R=new THREE.Color('#ff6b86'),D=new THREE.Color('#1c2a24')
pts.forEach((v,i)=>{const h=.25+(v-base)*.9;m.makeScale(1,h,1).setPosition(xOf(i),0,0);bars.setMatrixAt(i,m)
 const up=i===0||v>=pts[i-1];bars.setColorAt(i,i>=SEAL?D:c.copy(up?G:R).multiplyScalar(i>=SEAL?1:.75))})
// price line
const lg=new THREE.BufferGeometry().setFromPoints(pts.map((v,i)=>new THREE.Vector3(xOf(i),.25+(v-base)*.9+.15,.25)))
world.add(new THREE.Line(lg,new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.55})))
// sealed holdout wall
const wallMat=new THREE.MeshBasicMaterial({color:0x39ff88,transparent:true,opacity:.07,side:THREE.DoubleSide,depthWrite:false})
const wg=new THREE.PlaneGeometry(2.2,4.4),wall=new THREE.Group()
const wp=new THREE.Mesh(wg,wallMat),we=new THREE.LineSegments(new THREE.EdgesGeometry(wg),new THREE.LineBasicMaterial({color:0x39ff88,transparent:true,opacity:.7}))
for(const o of [wp,we]){o.rotation.y=Math.PI/2;o.position.y=2.2;wall.add(o)}
wall.position.x=xOf(SEAL-.5);world.add(wall)
// forecast band: a widening cone after "now" (predict chapter)
const bandMat=new THREE.MeshBasicMaterial({color:0x39ff88,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false})
const bp=[],last=pts[SEAL-1],y0=.25+(last-base)*.9+.15
for(let k=0;k<=10;k++){const x=xOf(SEAL-1)+k*STEP,w=.05+k*.07;bp.push(new THREE.Vector3(x,y0-w,.1),new THREE.Vector3(x,y0+w,.1))}
const bg=new THREE.BufferGeometry().setFromPoints(bp),idx=[];for(let k=0;k<10;k++){const a=k*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
bg.setIndex(idx);world.add(new THREE.Mesh(bg,bandMat))
// floor grid
const grid=new THREE.GridHelper(30,60,0x1f3a2c,0x12201a);grid.position.y=-.01;grid.material.transparent=true;grid.material.opacity=.5;world.add(grid)

// one camera framing per chapter: hero, test, predict, start
const V=(x,y,z)=>new THREE.Vector3(x,y,z)
const views=[
 {cam:V(1,3.2,12),look:V(2.6,1.2,0),pos:V(4.6,-1.4,0),yaw:-.5,wall:.4,band:0},
 {cam:V(3.4,2.4,9.2),look:V(4.2,1.8,0),pos:V(5,-1.3,0),yaw:.5,wall:1,band:0},
 {cam:V(2.6,5.6,9.6),look:V(4,1.2,0),pos:V(5.2,-1.2,0),yaw:.05,wall:.3,band:1},
 {cam:V(2.6,4.4,13),look:V(3.6,1,0),pos:V(5.6,-1.3,0),yaw:-.9,wall:.5,band:.3}]
const path=f=>new THREE.CatmullRomCurve3(views.map(f),false,'centripetal')
const CP=path(v=>v.cam),LP=path(v=>v.look),WP=path(v=>v.pos),MP=path(v=>V(v.yaw,v.wall,v.band))
const clamp=x=>Math.min(1,Math.max(0,x))
let prog=0,cur=0
const secs=[...document.querySelectorAll('section')]
const upd=()=>{prog=clamp(scrollY/Math.max(1,secs[secs.length-1].offsetTop))*(views.length-1)}
addEventListener('scroll',upd,{passive:true});upd()
let tx=0;const onMove=e=>{tx=e.clientX/innerWidth*2-1};addEventListener('pointermove',onMove)
const resize=()=>{renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()}
addEventListener('resize',resize);resize()
const cp=new THREE.Vector3(),lp=new THREE.Vector3(),wp2=new THREE.Vector3(),mp=new THREE.Vector3(),clock=new THREE.Clock()
let raf=0
const frame=()=>{const dt=Math.min(clock.getDelta(),1/30),t=reduced?0:clock.elapsedTime
 cur=reduced?prog:cur+(prog-cur)*(1-Math.exp(-dt*3.2))
 const u=clamp(cur/(views.length-1));CP.getPoint(u,cp);LP.getPoint(u,lp);WP.getPoint(u,wp2);MP.getPoint(u,mp)
 const narrow=innerWidth<820;if(narrow){cp.x=0;cp.z*=1.4;lp.x=0;wp2.x=0;wp2.y+=.8}
 cam.position.copy(cp);cam.lookAt(lp);world.position.copy(wp2);world.scale.setScalar(narrow?.6:.74)
 world.rotation.y+=((mp.x+tx*.05+Math.sin(t*.25)*.03)-world.rotation.y)*(1-Math.exp(-dt*3))
 wallMat.opacity=.03+.12*mp.y;we.material.opacity=.3+.6*mp.y;bandMat.opacity=.28*Math.max(0,mp.z)
 wall.position.y=Math.sin(t*.9)*.04
 renderer.render(scene,cam);raf=requestAnimationFrame(frame)}
frame()
return()=>{cancelAnimationFrame(raf);removeEventListener('scroll',upd);removeEventListener('resize',resize);removeEventListener('pointermove',onMove);renderer.dispose()}
}
return()=>{}
}

/** Fixed 3D backdrop: a price path, a sealed holdout wall and a forecast band; the camera changes angle per section. */
export default function Scene(){
  const ref=useRef(null)
  useEffect(()=>start(ref.current),[])
  return <canvas id="scene" ref={ref} aria-hidden="true" />
}
