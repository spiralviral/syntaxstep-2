import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
interface Node {id:number;x:number;y:number;age:number;}
interface Trace {a:number;b:number;turn:number;phase:number;layer:number;}
export interface CircuitState {seed:number;elapsed:number;nodes:Node[];traces:Trace[];nextId:number;clock:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createCircuitOrganisms(seed:number):CircuitState{
 const nodes=Array.from({length:24},(_,id)=>({id,x:.12+hash2(id,1,seed)*.76,y:.12+hash2(id,2,seed)*.76,age:0}));
 const traces:Trace[]=[];for(let i=1;i<nodes.length;i++){const parent=Math.floor(hash2(i,3,seed)*i);traces.push({a:parent,b:i,turn:hash2(i,4,seed),phase:hash2(i,5,seed),layer:i%3});}
 return {seed,elapsed:0,nodes,traces,nextId:nodes.length,clock:0};
}
export function advanceCircuitOrganisms(s:CircuitState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.clock+=factor/60;
 if(s.clock<.5||s.nodes.length>=86)return;s.clock=0;
 const id=s.nextId++,anchor=s.nodes[Math.floor(hash2(id,1,s.seed)*s.nodes.length)],angle=hash2(id,2,s.seed)*Math.PI*2;
 const x=clamp(anchor.x+Math.cos(angle)*(.08+hash2(id,3,s.seed)*.12),.08,.92),y=clamp(anchor.y+Math.sin(angle)*(.08+hash2(id,4,s.seed)*.12),.08,.92);
 const node={id,x,y,age:0};s.nodes.push(node);s.traces.push({a:anchor.id,b:id,turn:hash2(id,5,s.seed),phase:hash2(id,6,s.seed),layer:id%3});
}
export function drawCircuitOrganisms(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<CircuitState>(()=>createCircuitOrganisms(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createCircuitOrganisms(rc.seedOffset));advanceCircuitOrganisms(slot,rc.dtScale,rc.reducedMotion);
 const px=(x:number)=>mx+x*w,py=(y:number)=>my+y*h;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 ctx.strokeStyle=pal.fg;ctx.globalAlpha=.08;ctx.lineWidth=.5*rc.s;
 for(let i=0;i<=16;i++){ctx.beginPath();ctx.moveTo(px(i/16),my);ctx.lineTo(px(i/16),my+h);ctx.stroke();ctx.beginPath();ctx.moveTo(mx,py(i/16));ctx.lineTo(mx+w,py(i/16));ctx.stroke();}
 for(const trace of slot.traces){
  const a=slot.nodes[trace.a],b=slot.nodes[trace.b],mid=trace.turn>.5?{x:b.x,y:a.y}:{x:a.x,y:b.y};
  ctx.strokeStyle=trace.layer===0?pal.accent:pal.fg;ctx.globalAlpha=.35;ctx.lineWidth=(.7+trace.layer*.25)*rc.s;
  ctx.beginPath();ctx.moveTo(px(a.x),py(a.y));ctx.lineTo(px(mid.x),py(mid.y));ctx.lineTo(px(b.x),py(b.y));ctx.stroke();
  const t=(slot.elapsed*.22+trace.phase)%1,point=t<.5?{x:a.x+(mid.x-a.x)*t*2,y:a.y+(mid.y-a.y)*t*2}:{x:mid.x+(b.x-mid.x)*(t-.5)*2,y:mid.y+(b.y-mid.y)*(t-.5)*2};
  ctx.globalAlpha=.95;ctx.fillStyle=pal.accent;ctx.beginPath();ctx.arc(px(point.x),py(point.y),1.7*rc.s,0,Math.PI*2);ctx.fill();
 }
 for(const node of slot.nodes){ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.beginPath();ctx.arc(px(node.x),py(node.y),2.5*rc.s,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.22;ctx.strokeStyle=pal.accent;ctx.beginPath();ctx.arc(px(node.x),py(node.y),5*rc.s,0,Math.PI*2);ctx.stroke();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('CIRCUIT ORGANISMS / LIVING PCB',mx+17*rc.s,my+23*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.nodes.length} NODES / ${slot.traces.length} ROUTED TRACES / SIGNAL PROPAGATION`,mx+17*rc.s,my+38*rc.s);ctx.restore();
}
