import type { StyleRenderCtx } from './types';
import { project3D } from './types';
type V=[number,number,number];
export interface TopologicalState {elapsed:number;resolution:number;}
export function knotPoint(t:number,p:number,q:number,phase=0):V{
 const a=t*Math.PI*2+phase,r=.34+.12*Math.cos(q*a);
 return [r*Math.cos(p*a),r*Math.sin(p*a),.12*Math.sin(q*a)];
}
export function advanceTopological(s:TopologicalState,dt:number,reduced=false):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1);}
export function drawTopologicalDreams(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<TopologicalState>(()=>({elapsed:0,resolution:420}));advanceTopological(slot,rc.dtScale,rc.reducedMotion);
 const cx=mx+w*.5,cy=my+h*.52,scale=Math.min(w*.4,h*.36),rot=slot.elapsed*.13;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const forms=[[2,3,0],[3,5,1.4],[2,5,2.8]] as const;
 for(let f=0;f<forms.length;f++){
  const [p,q,phase]=forms[f],points:V[]=[];
  for(let i=0;i<=slot.resolution;i++)points.push(knotPoint(i/slot.resolution,p,q,phase));
  const projected=points.map(v=>project3D(v[0],v[1],v[2],.18,rot,cx,cy,scale,3.6));
  for(let layer=0;layer<4;layer++){ctx.beginPath();projected.forEach((v,i)=>{if(i===0)ctx.moveTo(v[0]+layer*1.2*rc.s,v[1]+layer*.8*rc.s);else ctx.lineTo(v[0]+layer*1.2*rc.s,v[1]+layer*.8*rc.s);});
   ctx.strokeStyle=f===1?pal.accent:pal.fg;ctx.globalAlpha=.18+layer*.12;ctx.lineWidth=(3.8-layer*.72)*rc.s;ctx.lineCap='round';ctx.stroke();}
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('TOPOLOGICAL DREAMS / KNOT MANIFOLD',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('TORUS KNOTS / LINKED LOOPS / PARAMETRIC SURFACES',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
