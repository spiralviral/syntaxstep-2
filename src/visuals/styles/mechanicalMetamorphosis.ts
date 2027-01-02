import type { StyleRenderCtx } from './types';
import { project3D } from './types';
type V=[number,number,number];
export interface MechanicalMorphState {elapsed:number;pose:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function advanceMechanicalMorph(s:MechanicalMorphState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);s.pose=Math.floor(s.elapsed/9)%3;}
function project(v:V,rot:number,cx:number,cy:number,scale:number){return project3D(v[0],v[1],v[2],.18,rot,cx,cy,scale,3.7);}
export function drawMechanicalMetamorphosis(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MechanicalMorphState>(()=>({elapsed:0,pose:0}));advanceMechanicalMorph(slot,rc.dtScale,rc.reducedMotion);
 const mix=(Math.sin(slot.elapsed*.19)+1)*.5,cx=mx+w*.5,cy=my+h*.52,scale=Math.min(w*.43,h*.37),rot=slot.elapsed*.11;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const center=project([0,0,0],rot,cx,cy,scale);ctx.fillStyle=pal.fg;ctx.globalAlpha=.8;ctx.fillRect(center[0]-8*rc.s,center[1]-12*rc.s,16*rc.s,24*rc.s);
 for(let limb=0;limb<6;limb++){
  const angle=limb/6*Math.PI*2+rot,pose=slot.pose,fold=Math.sin(slot.elapsed*.33+limb*1.7)*(pose===1?.9:.38),reach=pose===2?.72:.55;
  let a:V=[Math.cos(angle)*.1,Math.sin(angle)*.1,0];
  for(let segment=0;segment<4;segment++){
   const joint=fold+segment*.12,delta=reach/4;
   const b:V=[a[0]+Math.cos(angle+joint)*delta,a[1]+Math.sin(angle+joint)*delta*.7,a[2]+Math.sin(slot.elapsed*.27+limb+segment)*.08];
   const p=project(a,rot,cx,cy,scale),q=project(b,rot,cx,cy,scale);
   ctx.globalAlpha=.45+segment*.1;ctx.strokeStyle=segment===3?pal.accent:pal.fg;ctx.lineWidth=(5-segment*.7)*rc.s;ctx.lineCap='square';ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();
   ctx.globalAlpha=.9;ctx.fillStyle=pal.fg;ctx.beginPath();ctx.arc(q[0],q[1],(3.8-segment*.4)*rc.s,0,Math.PI*2);ctx.fill();a=b;
  }
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MECHANICAL METAMORPHOSIS / ARTICULATED RIG',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.5;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(['REST / EXTENSION','FOLD / COMPRESSION','RADIAL DEPLOYMENT'][slot.pose]+' / JOINT STATE '+mix.toFixed(2),mx+18*rc.s,my+39*rc.s);ctx.restore();
}
