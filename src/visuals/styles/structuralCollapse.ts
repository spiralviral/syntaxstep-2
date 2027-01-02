import type { StyleRenderCtx } from './types';
import { project3D } from './types';
interface Node {id:number;x:number;y:number;z:number;vx:number;vy:number;fixed:boolean;}
interface Beam {a:number;b:number;rest:number;stress:number;alive:boolean;kind:number;}
export interface CollapseState {seed:number;elapsed:number;nodes:Node[];beams:Beam[];load:number;steps:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createCollapseState(seed:number):CollapseState{
 const cols=14,rows=10,nodes:Node[]=[],beams:Beam[]=[];
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)nodes.push({id:y*cols+x,x:(x/(cols-1)-.5)*1.12,y:y/(rows-1)*.9-.45,z:Math.sin(x*.42)*.035,vx:0,vy:0,fixed:y===0&&(x===0||x===cols-1)});
 const add=(a:number,b:number,kind:number)=>{const p=nodes[a],q=nodes[b],rest=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);beams.push({a,b,rest,stress:0,alive:true,kind});};
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const i=y*cols+x;if(x<cols-1)add(i,i+1,0);if(y<rows-1)add(i,i+cols,1);if(x<cols-1&&y<rows-1)add(i,i+cols+1,2);if(x>0&&y<rows-1)add(i,i+cols-1,2);}
 return {seed,elapsed:0,nodes,beams,load:0,steps:0};
}
export function collapseStep(s:CollapseState,dt=1):void{
 const pressure=.0015+.003*(.5+.5*Math.sin(s.elapsed*.42)),factor=clamp(dt,0,3);
 for(const n of s.nodes){if(n.fixed)continue;n.vy+=pressure*factor;n.vx+=Math.sin(s.elapsed*.3+n.id*.17)*.000035*factor;n.x+=n.vx*factor;n.y+=n.vy*factor;n.vx*=.992;n.vy*=.992;}
 for(let pass=0;pass<4;pass++)for(const beam of s.beams){if(!beam.alive)continue;const a=s.nodes[beam.a],b=s.nodes[beam.b],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,d=Math.max(.0001,Math.hypot(dx,dy,dz)),extension=(d-beam.rest)/beam.rest;beam.stress=Math.max(0,Math.abs(extension));
  if(extension>.95&&s.steps>20){beam.alive=false;continue;}
  const correction=(d-beam.rest)*.19,ux=dx/d,uy=dy/d,uz=dz/d;
  if(!a.fixed){a.x+=ux*correction*.5;a.y+=uy*correction*.5;a.z+=uz*correction*.5;}
  if(!b.fixed){b.x-=ux*correction*.5;b.y-=uy*correction*.5;b.z-=uz*correction*.5;}
 }
 s.steps++;
}
export function advanceCollapse(s:CollapseState,dt:number,reduced=false):void{const factor=clamp(dt,0,4)*(reduced?.2:1);s.elapsed+=factor/60;collapseStep(s,factor);}
export function drawStructuralCollapse(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<CollapseState>(()=>createCollapseState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createCollapseState(rc.seedOffset));advanceCollapse(slot,rc.dtScale,rc.reducedMotion);
 const scale=Math.min(w*.46,h*.39),cx=mx+w*.5,cy=my+h*.53,rot=slot.elapsed*.05;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const beam of slot.beams){if(!beam.alive)continue;const a=slot.nodes[beam.a],b=slot.nodes[beam.b],p=project3D(a.x,a.y,a.z,.14,rot,cx,cy,scale,3.6),q=project3D(b.x,b.y,b.z,.14,rot,cx,cy,scale,3.6),stress=clamp(beam.stress*1.7,0,1);
  ctx.globalAlpha=.25+stress*.65;ctx.strokeStyle=stress>.48?pal.accent:pal.fg;ctx.lineWidth=(beam.kind===2?.65:1.1+stress)*rc.s;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('STRUCTURAL COLLAPSE / STRESS LATTICE',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.beams.filter(b=>b.alive).length} LOAD PATHS / ${slot.beams.filter(b=>!b.alive).length} FAILURES / LOAD ${slot.steps}`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
