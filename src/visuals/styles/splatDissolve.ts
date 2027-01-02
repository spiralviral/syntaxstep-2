import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
interface Splat {id:number;x:number;y:number;z:number;vx:number;vy:number;vz:number;ax:number;ay:number;az:number;angle:number;length:number;phase:number;}
export interface SplatState {seed:number;elapsed:number;points:Splat[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createSplatState(seed:number,count=980):SplatState{
 const points=Array.from({length:count},(_,id)=>{const a=hash2(id,1,seed)*Math.PI*2,b=Math.acos(2*hash2(id,2,seed)-1),r=Math.cbrt(hash2(id,3,seed))*.48;
  const x=Math.sin(b)*Math.cos(a)*r,y=Math.cos(b)*r,z=Math.sin(b)*Math.sin(a)*r;
  return {id,x,y,z,vx:0,vy:0,vz:0,ax:x,ay:y,az:z,angle:hash2(id,4,seed)*Math.PI*2,length:.008+hash2(id,5,seed)*.035,phase:hash2(id,6,seed)*Math.PI*2};
 });
 return {seed,elapsed:0,points};
}
export function advanceSplat(s:SplatState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;
 const dissolve=Math.pow((Math.sin(s.elapsed*.19)+1)*.5,1.6);
 for(const p of s.points){
  const swirl=s.elapsed*.12+p.phase,noise=[Math.sin(swirl)*.4,Math.cos(swirl*1.23)*.35,Math.sin(swirl*.77)*.45];
  const tx=p.ax*(1-dissolve)+noise[0]*dissolve*1.35,ty=p.ay*(1-dissolve)+noise[1]*dissolve*1.35,tz=p.az*(1-dissolve)+noise[2]*dissolve*1.35;
  p.vx=(p.vx+(tx-p.x)*.018*factor)*Math.pow(.86,factor);p.vy=(p.vy+(ty-p.y)*.018*factor)*Math.pow(.86,factor);p.vz=(p.vz+(tz-p.z)*.018*factor)*Math.pow(.86,factor);
  p.x+=p.vx*factor;p.y+=p.vy*factor;p.z+=p.vz*factor;
 }
}
export function drawSplatDissolve(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<SplatState>(()=>createSplatState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createSplatState(rc.seedOffset));advanceSplat(slot,rc.dtScale,rc.reducedMotion);
 const rot=slot.elapsed*.13,scale=Math.min(w*.39,h*.34),cx=mx+w*.5,cy=my+h*.52,c=Math.cos(rot),s=Math.sin(rot);
 const points=slot.points.map(p=>{const x=p.x*c-p.z*s,z=p.x*s+p.z*c,q=project3D(x,p.y,z,.23,0,cx,cy,scale,3.4);return {p,x:q[0],y:q[1],z:q[2]};}).sort((a,b)=>a.z-b.z);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const item of points){
  const p=item.p,dx=(p.vx*c-p.vz*s)*w*2.1,dy=p.vy*h*2.1,depth=clamp((item.z+1)*.5,0,1);
  ctx.globalAlpha=.22+depth*.58;ctx.strokeStyle=p.id%7===0?pal.accent:pal.fg;ctx.lineWidth=(.65+p.length*45)*rc.s;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(item.x-dx*p.length*18,item.y-dy*p.length*18);ctx.lineTo(item.x+dx*p.length*18+Math.cos(p.angle)*p.length*w,item.y+dy*p.length*18+Math.sin(p.angle)*p.length*h);ctx.stroke();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('SPLAT DISSOLVE / BRUSH MATTER',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.points.length.toLocaleString()} SPLATS / RECONDENSATION CYCLE`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
