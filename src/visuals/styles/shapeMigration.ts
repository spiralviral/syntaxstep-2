import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type Vec3=[number,number,number];
export interface MorphPoint {id:number;x:number;y:number;z:number;vx:number;vy:number;vz:number;phase:number;}
export interface ShapeMigrationState {seed:number;elapsed:number;points:MorphPoint[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
export function createShapeMigrationState(seed:number,count=720):ShapeMigrationState{
 const points=Array.from({length:Math.max(64,Math.min(1400,count))},(_,id)=>{
  const a=hash2(id,1,seed)*Math.PI*2,b=Math.acos(2*hash2(id,2,seed)-1),r=Math.cbrt(hash2(id,3,seed));
  return {id,x:Math.sin(b)*Math.cos(a)*r*.55,y:Math.cos(b)*r*.55,z:Math.sin(b)*Math.sin(a)*r*.55,vx:0,vy:0,vz:0,phase:hash2(id,4,seed)*Math.PI*2};
 });
 return {seed,elapsed:0,points};
}
export function shapeMigrationTarget(point:MorphPoint,mode:number,seed:number):Vec3{
 const a=point.phase,b=Math.acos(2*hash2(point.id,7,seed)-1);
 if(mode===0){const r=.53+.04*Math.sin(a*5);return [Math.sin(b)*Math.cos(a)*r,Math.cos(b)*r,Math.sin(b)*Math.sin(a)*r];}
 if(mode===1){const major=.35,minor=.15,v=a*2.4;return [(major+minor*Math.cos(v))*Math.cos(a),minor*Math.sin(v), (major+minor*Math.cos(v))*Math.sin(a)];}
 const face=point.id%6,u=hash2(point.id,8,seed)*1.02-.51,v=hash2(point.id,9,seed)*1.02-.51;
 if(face===0)return [.5,u,v];if(face===1)return [-.5,u,v];if(face===2)return [u,.5,v];if(face===3)return [u,-.5,v];if(face===4)return [u,v,.5];return [u,v,-.5];
}
export function advanceShapeMigration(s:ShapeMigrationState,dt:number,reduced=false,bass=0,build=0,drop=0):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;
 const phase=s.elapsed/(12*(1+build*.3)),from=Math.floor(phase)%3,to=(from+1)%3,mix=smooth((phase%1-(.57+build*.12))/(.31-build*.12));
 for(const p of s.points){
  const a=shapeMigrationTarget(p,from,s.seed),b=shapeMigrationTarget(p,to,s.seed);
  const tx=a[0]+(b[0]-a[0])*mix,ty=a[1]+(b[1]-a[1])*mix,tz=a[2]+(b[2]-a[2])*mix;
  p.vx=(p.vx+(tx-p.x)*(.012+bass*.004+drop*.002)*factor)*Math.pow(.88,factor);
  p.vy=(p.vy+(ty-p.y)*(.012+bass*.004+drop*.002)*factor)*Math.pow(.88,factor);
  p.vz=(p.vz+(tz-p.z)*(.012+bass*.004+drop*.002)*factor)*Math.pow(.88,factor);
  p.x+=p.vx*factor;p.y+=p.vy*factor;p.z+=p.vz*factor;
 }
}
export function drawShapeMigration(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<ShapeMigrationState>(()=>createShapeMigrationState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createShapeMigrationState(rc.seedOffset));
 advanceShapeMigration(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)),rc.beat.isDrop?1:0);
 const portrait=rc.composition?.profile.layout==='portrait',rot=slot.elapsed*(portrait?.11:.14),c=Math.cos(rot),s=Math.sin(rot),scale=Math.min(w*(portrait?.47:.39),h*(portrait?.29:.34)),cx=mx+w*.5,cy=my+h*.51;
 const projected=slot.points.map(p=>{const x=p.x*c-p.z*s,z=p.x*s+p.z*c,q=project3D(x,p.y,z,.28,0,cx,cy,scale,3.4);return {p,x:q[0],y:q[1],z:q[2]};}).sort((a,b)=>a.z-b.z);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 ctx.strokeStyle=pal.fg;ctx.globalAlpha=.1;ctx.lineWidth=.7*rc.s;
 for(let r=0;r<4;r++){ctx.beginPath();ctx.ellipse(cx,cy,scale*(.42+r*.13),scale*(.16+r*.07),0,0,Math.PI*2);ctx.stroke();}
 for(let i=0;i<projected.length;i+=9){const a=projected[i],b=projected[(i+17)%projected.length];ctx.globalAlpha=.09;ctx.strokeStyle=pal.fg;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
 for(const item of projected){const depth=clamp((item.z+1)*.5,0,1),r=(.75+depth*1.5)*rc.s;ctx.globalAlpha=.24+depth*.62;ctx.fillStyle=item.p.id%9===0?pal.accent:pal.fg;ctx.beginPath();ctx.arc(item.x,item.y,r,0,Math.PI*2);ctx.fill();}
 const mode=Math.floor(slot.elapsed/12)%3;
 ctx.globalAlpha=.88;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('SHAPE MIGRATION / MORPH FIELD',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.5;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(['SPHERE','TOROIDAL MANIFOLD','CUBIC POLYHEDRON'][mode]+'  /  SPRING RELAXATION',mx+18*rc.s,my+39*rc.s);
 ctx.textAlign='right';ctx.fillText(`${slot.points.length.toLocaleString()} AGENTS`,mx+w-18*rc.s,my+24*rc.s);ctx.restore();
}
