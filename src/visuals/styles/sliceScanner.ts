import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
export interface SlicePoint {id:number;x:number;y:number;z:number;weight:number;}
export interface SliceState {seed:number;elapsed:number;points:SlicePoint[];}
export interface SliceFrame {samples:Array<{x:number;y:number;z:number;distance:number;sectionX:number;selected:boolean}>;histogram:number[];angle:number;offset:number;selectedCount:number;}
export function createSliceScannerState(seed:number,count=1320):SliceState {
 const points=Array.from({length:Math.max(80,Math.min(2200,count))},(_,id)=>{
  const a=id*2.3999632297,b=Math.acos(2*hash2(id,1,seed)-1);let x:number,y:number,z:number;
  if(id%5<3){const r=.55+.08*Math.sin(a*3);x=Math.sin(b)*Math.cos(a)*r;y=Math.cos(b)*.64;z=Math.sin(b)*Math.sin(a)*r;}
  else {const q=.24+hash2(id,2,seed)*.16;x=Math.cos(a)*.72*(1+q);y=Math.sin(a*2.1)*.12+Math.cos(a*3)*q*.22;z=Math.sin(a)*.72*(1+q);}
  return {id,x,y,z,weight:.35+hash2(id,3,seed)*.65};
 });
 return {seed,elapsed:0,points};
}
export function advanceSliceScanner(s:SliceState,dt:number,reduced=false):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1);}
export function buildSliceFrame(s:SliceState,mid=0,build=0):SliceFrame {
 const angle=s.elapsed*(.31+mid*.09),offset=Math.sin(s.elapsed*.19)*(.29-build*.08),c=Math.cos(angle),si=Math.sin(angle),histogram=Array.from({length:24},()=>0);
 const samples=s.points.map(p=>{const x=p.x*c-p.z*si,z=p.x*si+p.z*c,distance=x*c+z*si-offset,sectionX=-x*si+z*c,selected=Math.abs(distance)<.052;
  if(selected)histogram[Math.max(0,Math.min(23,Math.floor((sectionX+1.15)/2.3*24)))]+=1;
  return {x,y:p.y,z,distance,sectionX,selected};
 });
 return {samples,histogram,angle,offset,selectedCount:samples.filter(p=>p.selected).length};
}
export function drawSliceScanner(rc:StyleRenderCtx):void {
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<SliceState>(()=>createSliceScannerState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createSliceScannerState(rc.seedOffset));
 advanceSliceScanner(slot,rc.dtScale*(1+rc.motion.high*.12+rc.frame.highEnergy*.06+(rc.choreography?.high??0)*.04),rc.reducedMotion);const f=buildSliceFrame(slot,Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1),Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0))),portrait=rc.composition?.profile.layout==='portrait',u=Math.max(.55,Math.min(1.2,rc.s)),mainW=w*(portrait?.94:.68),cx=mx+mainW*.5,cy=my+(portrait?.38:.53)*h,scale=Math.min(mainW*.39,h*(portrait?.24:.35)),chartX=portrait?mx+18*u:mx+mainW+18*u,chartW=portrait?w-36*u:w-mainW-36*u,top=my+h*(portrait?.73:.22),chartH=h*(portrait?.18:.48);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 ctx.globalAlpha=.18;ctx.strokeStyle=pal.fg;for(let i=0;i<7;i++){const x=mx+mainW*(.12+i*.12);ctx.beginPath();ctx.moveTo(x,my+h*.13);ctx.lineTo(x,my+h*.88);ctx.stroke();}
 ctx.globalAlpha=.75;ctx.strokeStyle=pal.accent;ctx.lineWidth=1.2*u;const plane=[[f.offset,-.72,-.88],[f.offset,.72,-.88],[f.offset,.72,.88],[f.offset,-.72,.88]];
 ctx.beginPath();plane.forEach((p,i)=>{const q=project3D(p[0],p[1],p[2],.27,0,cx,cy,scale,3.4);if(i===0)ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);});ctx.closePath();ctx.stroke();ctx.globalAlpha=.08;ctx.fillStyle=pal.accent;ctx.fill();
 for(const p of f.samples){const q=project3D(p.x,p.y,p.z,.27,0,cx,cy,scale,3.4);ctx.globalAlpha=p.selected?.96:.2;ctx.fillStyle=p.selected?pal.accent:pal.fg;ctx.beginPath();ctx.arc(q[0],q[1],(p.selected?1.75:.72)*u,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.85;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*u}px monospace`;ctx.fillText('SLICE SCANNER / VOLUME 01',mx+17*u,my+22*u);
 ctx.globalAlpha=.48;ctx.font=`${8*u}px monospace`;ctx.fillText(`PLANE ${f.angle.toFixed(2)} RAD / ${f.selectedCount} INTERSECTIONS`,mx+17*u,my+36*u);
 ctx.globalAlpha=.85;ctx.fillText('CROSS-SECTION',chartX,top-18*u);ctx.globalAlpha=.24;ctx.strokeStyle=pal.fg;ctx.beginPath();ctx.moveTo(chartX,top+chartH);ctx.lineTo(chartX+chartW,top+chartH);ctx.stroke();
 const max=Math.max(1,...f.histogram),gap=1.5*u,bw=(chartW-gap*23)/24;f.histogram.forEach((v,i)=>{ctx.globalAlpha=.25+.7*v/max;ctx.fillStyle=pal.accent;ctx.fillRect(chartX+i*(bw+gap),top+chartH-v/max*chartH,bw,v/max*chartH);});
 ctx.globalAlpha=.55;ctx.fillStyle=pal.fg;ctx.fillText('X / DENSITY',chartX,top+chartH+15*u);ctx.restore();
}
