import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type V=[number,number,number];
interface Neuron {id:number;pos:V;parent:number;depth:number;phase:number;}
export interface NervousState {seed:number;elapsed:number;neurons:Neuron[];}
export function createNervousState(seed:number):NervousState{
 const neurons:Neuron[]=[];
 for(let root=0;root<6;root++){
  const origin:V=[(root%3-1)*.34,(Math.floor(root/3)-.5)*.4,(hash2(root,1,seed)-.5)*.3];
  const id=neurons.length;neurons.push({id,pos:origin,parent:-1,depth:0,phase:hash2(id,2,seed)});
  let frontier=[id];
  for(let layer=0;layer<4;layer++){
   const next:number[]=[];
   for(const parent of frontier){const p=neurons[parent];for(let branch=0;branch<2;branch++){
    const angle=hash2(p.id,branch+layer*3,seed)*Math.PI*2,lean=(branch?1:-1)*(.08+hash2(p.id,branch+8,seed)*.1);
    const pos:V=[p.pos[0]+Math.cos(angle)*lean,p.pos[1]+.12+(hash2(p.id,branch+4,seed)-.5)*.08,p.pos[2]+Math.sin(angle)*lean];
    const child=neurons.length;neurons.push({id:child,pos,parent:p.id,depth:layer+1,phase:hash2(child,3,seed)});next.push(child);
   }}
   frontier=next;
  }
 }
 return {seed,elapsed:0,neurons};
}
export function advanceNervous(s:NervousState,dt:number,reduced=false):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1);}
export function drawSyntheticNervousSystem(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<NervousState>(()=>createNervousState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createNervousState(rc.seedOffset));advanceNervous(slot,rc.dtScale,rc.reducedMotion);
 const rot=slot.elapsed*.07,scale=Math.min(w*.43,h*.38),cx=mx+w*.5,cy=my+h*.52,points=slot.neurons.map(n=>({n,q:project3D(n.pos[0],n.pos[1],n.pos[2],.15,rot,cx,cy,scale,3.8)}));
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const item of points){if(item.n.parent<0)continue;const parent=points[item.n.parent];ctx.globalAlpha=.22+(.42/(item.n.depth+1));ctx.strokeStyle=pal.fg;ctx.lineWidth=(1.8-item.n.depth*.22)*rc.s;ctx.beginPath();ctx.moveTo(parent.q[0],parent.q[1]);ctx.lineTo(item.q[0],item.q[1]);ctx.stroke();
  const pulse=(slot.elapsed*.32+item.n.phase)%1,x=parent.q[0]+(item.q[0]-parent.q[0])*pulse,y=parent.q[1]+(item.q[1]-parent.q[1])*pulse;ctx.globalAlpha=.95;ctx.fillStyle=pal.accent;ctx.beginPath();ctx.arc(x,y,(1.1+item.n.depth*.12)*rc.s,0,Math.PI*2);ctx.fill();}
 for(const item of points){ctx.globalAlpha=.45+item.n.depth*.09;ctx.fillStyle=item.n.parent<0?pal.accent:pal.fg;ctx.beginPath();ctx.arc(item.q[0],item.q[1],(2.2-item.n.depth*.18)*rc.s,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('SYNTHETIC NERVOUS SYSTEM / SPIKE GRAPH',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.neurons.length} NEURONS / ELECTROCHEMICAL PULSE PROPAGATION`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
