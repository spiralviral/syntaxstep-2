import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
interface Node {id:number;x:number;y:number;vx:number;vy:number;cluster:number;}
interface Edge {a:number;b:number;weight:number;phase:number;}
export interface InformationState {seed:number;elapsed:number;nodes:Node[];edges:Edge[];clock:number;nextId:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createInformationState(seed:number):InformationState{
 const nodes=Array.from({length:54},(_,id)=>{const cluster=id%6,a=hash2(id,1,seed)*Math.PI*2,r=.08+hash2(id,2,seed)*.13,cx=.5+Math.cos(cluster*Math.PI/3)*.29,cy=.5+Math.sin(cluster*Math.PI/3)*.29;
  return {id,x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r,vx:0,vy:0,cluster};});
 const edges:Edge[]=[];for(const n of nodes){const peers=nodes.filter(q=>q.cluster===n.cluster&&q.id!==n.id).sort((a,b)=>Math.hypot(a.x-n.x,a.y-n.y)-Math.hypot(b.x-n.x,b.y-n.y)).slice(0,2);for(const p of peers)if(!edges.some(e=>e.a===Math.min(n.id,p.id)&&e.b===Math.max(n.id,p.id)))edges.push({a:Math.min(n.id,p.id),b:Math.max(n.id,p.id),weight:.3+hash2(n.id,p.id,seed)*.7,phase:hash2(n.id,p.id+4,seed)});}
 return {seed,elapsed:0,nodes,edges,clock:0,nextId:nodes.length};
}
export function advanceInformation(s:InformationState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,4)*(reduced?.2:1);s.elapsed+=factor/60;s.clock+=factor/60;
 const snap=s.nodes.map(n=>({...n}));
 for(let i=0;i<s.nodes.length;i++){const n=s.nodes[i],centerX=.5+Math.cos(n.cluster*Math.PI/3+s.elapsed*.04)*.29,centerY=.5+Math.sin(n.cluster*Math.PI/3+s.elapsed*.04)*.29;let rx=0,ry=0;
  for(let j=0;j<snap.length;j++){if(i===j)continue;const q=snap[j],dx=n.x-q.x,dy=n.y-q.y,d2=dx*dx+dy*dy;if(d2<.035) {rx+=dx/(d2+.0004);ry+=dy/(d2+.0004);}}
  const fx=(centerX-n.x)*.016+rx*.00008,fy=(centerY-n.y)*.016+ry*.00008;n.vx=(n.vx+fx*factor)*.9;n.vy=(n.vy+fy*factor)*.9;n.x=clamp(n.x+n.vx*factor,.04,.96);n.y=clamp(n.y+n.vy*factor,.04,.96);
 }
 if(s.clock>1.1&&s.nodes.length<88){s.clock=0;const id=s.nextId++,cluster=id%6,parents=s.nodes.filter(n=>n.cluster===cluster),p=parents[Math.floor(hash2(id,1,s.seed)*parents.length)];if(p){const a=hash2(id,2,s.seed)*Math.PI*2;s.nodes.push({id,x:clamp(p.x+Math.cos(a)*.04,.04,.96),y:clamp(p.y+Math.sin(a)*.04,.04,.96),vx:0,vy:0,cluster});s.edges.push({a:p.id,b:id,weight:.35+hash2(id,3,s.seed)*.6,phase:hash2(id,4,s.seed)});}}
}
export function drawInformationOrganisms(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<InformationState>(()=>createInformationState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createInformationState(rc.seedOffset));advanceInformation(slot,rc.dtScale,rc.reducedMotion);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const edge of slot.edges){const a=slot.nodes[edge.a],b=slot.nodes[edge.b];if(!a||!b)continue;ctx.globalAlpha=.13+edge.weight*.22;ctx.strokeStyle=a.cluster===b.cluster?pal.fg:pal.accent;ctx.lineWidth=.55*rc.s;ctx.beginPath();ctx.moveTo(mx+a.x*w,my+a.y*h);ctx.lineTo(mx+b.x*w,my+b.y*h);ctx.stroke();
  const pulse=(slot.elapsed*.2+edge.phase)%1;ctx.globalAlpha=.85;ctx.fillStyle=pal.accent;ctx.beginPath();ctx.arc(mx+(a.x+(b.x-a.x)*pulse)*w,my+(a.y+(b.y-a.y)*pulse)*h,1.3*rc.s,0,Math.PI*2);ctx.fill();}
 for(const n of slot.nodes){ctx.globalAlpha=.82;ctx.fillStyle=n.cluster%3===0?pal.accent:pal.fg;ctx.beginPath();ctx.arc(mx+n.x*w,my+n.y*h,(2+ n.cluster%3*.35)*rc.s,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('INFORMATION ORGANISMS / GRAPH CLUSTERS',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.nodes.length} ENTITIES / ${slot.edges.length} RELATIONSHIPS / SIX COMMUNITIES`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
