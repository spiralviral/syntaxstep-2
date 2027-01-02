import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type Vec3=[number,number,number];
interface Cable {id:number;a:Vec3;b:Vec3;c1:Vec3;c2:Vec3;phase:number;thickness:number;}
export interface CableHarnessState {seed:number;elapsed:number;cables:Cable[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createCableHarnessState(seed:number,count=34):CableHarnessState{
 const cables=Array.from({length:count},(_,id)=>{
  const y=(hash2(id,1,seed)-.5)*1.18,z=(hash2(id,2,seed)-.5)*.58;
  const endY=(hash2(id,3,seed)-.5)*1.18,endZ=(hash2(id,4,seed)-.5)*.58;
  return {id,a:[-.7,y,z] as Vec3,b:[.7,endY,endZ] as Vec3,
   c1:[-.25,(y+endY)*.5+(hash2(id,5,seed)-.5)*.82,z+.35] as Vec3,
   c2:[.25,(y+endY)*.5+(hash2(id,6,seed)-.5)*.82,endZ-.35] as Vec3,
   phase:hash2(id,7,seed),thickness:.006+hash2(id,8,seed)*.012};
 });
 return {seed,elapsed:0,cables};
}
export function cablePoint(c:Cable,t:number):Vec3{
 const u=1-t,a=u*u*u,b=3*u*u*t,d=3*u*t*t,e=t*t*t;
 return [a*c.a[0]+b*c.c1[0]+d*c.c2[0]+e*c.b[0],a*c.a[1]+b*c.c1[1]+d*c.c2[1]+e*c.b[1],a*c.a[2]+b*c.c1[2]+d*c.c2[2]+e*c.b[2]];
}
export function advanceCableHarness(s:CableHarnessState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawCableHarness(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<CableHarnessState>(()=>createCableHarnessState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createCableHarnessState(rc.seedOffset));advanceCableHarness(slot,rc.dtScale,rc.reducedMotion);
 const scale=Math.min(w*.46,h*.42),cx=mx+w*.5,cy=my+h*.52,rot=Math.sin(slot.elapsed*.13)*.17;
 const project=(v:Vec3)=>project3D(v[0],v[1],v[2],rot,slot.elapsed*.08,cx,cy,scale,3.6);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 ctx.strokeStyle=pal.fg;ctx.lineWidth=.8*rc.s;ctx.globalAlpha=.2;
 for(let side=0;side<2;side++){const x=side? .76:-.76;for(let i=0;i<8;i++){const y=(i/7-.5)*1.3,p=project([x,y,0]);ctx.beginPath();ctx.arc(p[0],p[1],3*rc.s,0,Math.PI*2);ctx.stroke();}}
 const sorted=slot.cables.map(c=>({c,depth:(c.a[2]+c.b[2])*.5})).sort((a,b)=>a.depth-b.depth);
 for(const {c} of sorted){
  const pts=Array.from({length:43},(_,i)=>project(cablePoint(c,i/42)));
  ctx.globalAlpha=.28;ctx.strokeStyle=pal.fg;ctx.lineWidth=(c.thickness*scale*2.7+2.6)*rc.s;ctx.lineCap='round';ctx.beginPath();pts.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);});ctx.stroke();
  ctx.globalAlpha=.78;ctx.strokeStyle=c.id%7===0?pal.accent:pal.fg;ctx.lineWidth=(c.thickness*scale)*rc.s;ctx.beginPath();pts.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);});ctx.stroke();
  const pulse=(slot.elapsed*.24+c.phase)%1,p=cablePoint(c,pulse),q=project(p);ctx.globalAlpha=.95;ctx.fillStyle=pal.accent;ctx.beginPath();ctx.arc(q[0],q[1],(1.8+c.thickness*scale*3)*rc.s,0,Math.PI*2);ctx.fill();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('CABLE HARNESS / ROUTING MATRIX',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.cables.length} ROUTES / 2 PORT ARRAYS / SIGNAL PULSES`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
