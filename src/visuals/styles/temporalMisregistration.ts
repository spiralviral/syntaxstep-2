import type { StyleRenderCtx } from './types';
import { project3D } from './types';
type V=[number,number,number];
export interface MisregistrationState {elapsed:number;offsets:number[];}
function posePoint(t:number,phase:number):V{
 const a=t*Math.PI*2,r=.27+.12*Math.sin(a*3+phase)+.04*Math.cos(a*7-phase);
 return [Math.cos(a)*r,Math.sin(a)*r*.76,.12*Math.sin(a*2.4+phase)];
}
export function advanceMisregistration(s:MisregistrationState,dt:number,reduced=false):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1);}
export function drawTemporalMisregistration(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MisregistrationState>(()=>({elapsed:0,offsets:[0,.22,.47,.73]}));advanceMisregistration(slot,rc.dtScale,rc.reducedMotion);
 const cx=mx+w*.5,cy=my+h*.52,scale=Math.min(w*.38,h*.33),rot=slot.elapsed*.12;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let layer=slot.offsets.length-1;layer>=0;layer--){const time=slot.elapsed-slot.offsets[layer],points:V[]=[];
  for(let i=0;i<=220;i++)points.push(posePoint(i/220,time*.8+layer*.43));
  const project=points.map(v=>project3D(v[0]+Math.sin(time*.17)*.045,v[1]+Math.cos(time*.19)*.035,v[2],.12,rot+time*.09,cx,cy,scale,3.5));
  ctx.beginPath();project.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);});ctx.closePath();
  ctx.globalAlpha=.17+layer*.12;ctx.strokeStyle=layer===0?pal.accent:pal.fg;ctx.lineWidth=(layer===0?1.5:.8)*rc.s;ctx.stroke();
  for(let i=0;i<project.length;i+=11){ctx.globalAlpha=.35+layer*.08;ctx.fillStyle=layer===0?pal.accent:pal.fg;ctx.beginPath();ctx.arc(project[i][0],project[i][1],1.1*rc.s,0,Math.PI*2);ctx.fill();}
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('TEMPORAL MISREGISTRATION / MULTI-STATE OBJECT',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('4 TIME OFFSETS / SPATIAL ECHO / GEOMETRY HISTORY',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
