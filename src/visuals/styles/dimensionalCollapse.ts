import type { StyleRenderCtx } from './types';
import { project3D } from './types';
type V4=[number,number,number,number];
export interface DimensionalState {elapsed:number;angleA:number;angleB:number;}
export function rotate4D(v:V4,a:number,b:number):V4{
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),x=v[0]*ca-v[3]*sa,w=v[0]*sa+v[3]*ca,y=v[1]*cb-v[2]*sb,z=v[1]*sb+v[2]*cb;
 return [x,y,z,w];
}
export function hypercubeVertices():V4[]{const out:V4[]=[];for(let i=0;i<16;i++)out.push([i&1?1:-1,i&2?1:-1,i&4?1:-1,i&8?1:-1]);return out;}
export function advanceDimensional(s:DimensionalState,dt:number,reduced=false):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1);s.angleA=s.elapsed*.24;s.angleB=s.elapsed*.17;}
export function drawDimensionalCollapse(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<DimensionalState>(()=>({elapsed:0,angleA:0,angleB:0}));advanceDimensional(slot,rc.dtScale,rc.reducedMotion);
 const vertices=hypercubeVertices(),points=vertices.map(v=>{const r=rotate4D(v,slot.angleA,slot.angleB),k=2.5/(2.8+r[3]);return [r[0]*k,r[1]*k,r[2]*k] as [number,number,number];});
 const cx=mx+w*.5,cy=my+h*.52,scale=Math.min(w*.38,h*.34);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let i=0;i<16;i++)for(let bit=0;bit<4;bit++){const j=i^(1<<bit);if(j<=i)continue;const a=points[i],b=points[j],p=project3D(a[0],a[1],a[2],.1,slot.elapsed*.11,cx,cy,scale,3.4),q=project3D(b[0],b[1],b[2],.1,slot.elapsed*.11,cx,cy,scale,3.4);
  ctx.globalAlpha=.3+(bit===3?.42:0);ctx.strokeStyle=bit===3?pal.accent:pal.fg;ctx.lineWidth=(bit===3?1.4:.7)*rc.s;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();
 }
 for(let slice=0;slice<7;slice++){const w4=-.75+slice*.25,ring=points.filter((_,i)=>Math.abs(rotate4D(vertices[i],slot.angleA,slot.angleB)[3]-w4)<.5);
  if(ring.length>2){ctx.globalAlpha=.12;ctx.strokeStyle=pal.accent;ctx.beginPath();ring.forEach((p,i)=>{const q=project3D(p[0],p[1],p[2],.1,slot.elapsed*.11,cx,cy,scale,3.4);if(i===0)ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);});ctx.closePath();ctx.stroke();}}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('DIMENSIONAL COLLAPSE / 4D PROJECTION',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('TESSERACT / 6D ROTATION PLANES / W-SLICES',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
