import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type V=[number,number,number];
interface AssemblyPart {id:number;center:V;size:V;axis:V;phase:number;role:number;}
export interface ExplodedState {seed:number;elapsed:number;parts:AssemblyPart[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createExplodedAssembly(seed:number):ExplodedState{
 const parts:AssemblyPart[]=[];
 for(let i=0;i<48;i++){
  const shell=i<6,face=i%6,ring=Math.floor(i/6),angle=ring/7*Math.PI*2;
  const center:V=shell?[(face===0?.0:face===1?-.0:Math.cos(angle)*.35),Math.sin(angle)*.33,(face-2.5)*.09]:[Math.cos(angle)*(.22+(ring%3)*.12),(hash2(i,1,seed)-.5)*.75,Math.sin(angle)*(.22+(ring%3)*.12)];
  parts.push({id:i,center,size:shell?[.74,.08,.74]:[.12+hash2(i,2,seed)*.18,.055+hash2(i,3,seed)*.11,.13+hash2(i,4,seed)*.18],
   axis:[center[0]*.7+(hash2(i,5,seed)-.5)*.4,center[1]*.7+(hash2(i,6,seed)-.5)*.35,center[2]*.7+(hash2(i,7,seed)-.5)*.4],phase:hash2(i,8,seed)*Math.PI*2,role:i%5});
 }
 return {seed,elapsed:0,parts};
}
export function advanceExplodedAssembly(s:ExplodedState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
function rotate(v:V,a:number):V{const c=Math.cos(a),s=Math.sin(a);return [v[0]*c-v[2]*s,v[1],v[0]*s+v[2]*c];}
export function drawExplodedAssembly(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<ExplodedState>(()=>createExplodedAssembly(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createExplodedAssembly(rc.seedOffset));advanceExplodedAssembly(slot,rc.dtScale,rc.reducedMotion);
 const split=(Math.sin(slot.elapsed*.19)+1)*.5,rot=slot.elapsed*.08,scale=Math.min(w*.4,h*.35),cx=mx+w*.5,cy=my+h*.52;
 const faces=slot.parts.map(part=>{
  const displacement=part.axis.map(v=>v*split*.78) as V,center:V=[part.center[0]+displacement[0],part.center[1]+displacement[1],part.center[2]+displacement[2]];
  const [sx,sy,sz]=part.size,corners:V[]=[[-sx/2,-sy/2,-sz/2],[sx/2,-sy/2,-sz/2],[sx/2,sy/2,-sz/2],[-sx/2,sy/2,-sz/2],[-sx/2,-sy/2,sz/2],[sx/2,-sy/2,sz/2],[sx/2,sy/2,sz/2],[-sx/2,sy/2,sz/2]];
  const polys=[[4,5,6,7],[1,0,3,2],[0,4,7,3],[5,1,2,6],[3,7,6,2],[0,1,5,4]];
  return polys.map((poly,k)=>{const p=poly.map(i=>{const v=corners[i],q=rotate([v[0]+center[0],v[1]+center[1],v[2]+center[2]],rot);return project3D(q[0],q[1],q[2],.22,0,cx,cy,scale,3.8);});
   return {p,depth:p.reduce((a,v)=>a+v[2],0)/4,part,k};});
 }).flat().sort((a,b)=>a.depth-b.depth);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const face of faces){ctx.beginPath();ctx.moveTo(face.p[0][0],face.p[0][1]);for(let i=1;i<4;i++)ctx.lineTo(face.p[i][0],face.p[i][1]);ctx.closePath();
  ctx.globalAlpha=.16+clamp((face.depth+1)*.3,0,.52);ctx.fillStyle=face.part.role===0?pal.accent:pal.fg;ctx.fill();ctx.strokeStyle=pal.fg;ctx.globalAlpha=.38;ctx.lineWidth=.55*rc.s;ctx.stroke();}
 ctx.globalAlpha=.85;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('EXPLODED ASSEMBLY / AXIAL SEPARATION',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.5;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.parts.length} COMPONENTS / EXPLOSION ${Math.round(split*100)}%`,mx+18*rc.s,my+39*rc.s);
 ctx.textAlign='right';ctx.fillText('PART INDEX / SNAP ALIGNMENT',mx+w-18*rc.s,my+24*rc.s);
 for(const part of slot.parts){const c=part.axis.map(v=>part.center[0]+v*split*.78) as V,p=project3D(c[0],c[1],c[2],.22,0,cx,cy,scale,3.8);ctx.globalAlpha=.72;ctx.fillStyle=pal.accent;ctx.font=`${7*rc.s}px monospace`;ctx.fillText(String(part.id+1).padStart(2,'0'),p[0]+5*rc.s,p[1]-4*rc.s);}
 ctx.restore();
}
