import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type V=[number,number,number];
interface Relic {id:number;x:number;y:number;z:number;size:number;rotation:number;phase:number;layers:number;}
export interface MachineArchaeologyState {seed:number;elapsed:number;relics:Relic[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createMachineArchaeology(seed:number):MachineArchaeologyState{
 const relics=Array.from({length:7},(_,id)=>({id,x:(hash2(id,1,seed)-.5)*1.1,y:(hash2(id,2,seed)-.5)*.65,z:(hash2(id,3,seed)-.5)*.9,size:.12+hash2(id,4,seed)*.22,rotation:hash2(id,5,seed)*Math.PI,phase:hash2(id,6,seed)*Math.PI*2,layers:3+Math.floor(hash2(id,7,seed)*5)}));
 return {seed,elapsed:0,relics};
}
export function advanceMachineArchaeology(s:MachineArchaeologyState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawMachineArchaeology(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MachineArchaeologyState>(()=>createMachineArchaeology(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createMachineArchaeology(rc.seedOffset));advanceMachineArchaeology(slot,rc.dtScale,rc.reducedMotion);
 const scale=Math.min(w*.44,h*.39),cx=mx+w*.5,cy=my+h*.54,rot=slot.elapsed*.06,objects=slot.relics.map(r=>({r,q:project3D(r.x+Math.sin(slot.elapsed*.2+r.phase)*.025,r.y+Math.cos(slot.elapsed*.17+r.phase)*.02,r.z,.18,r.rotation+rot,cx,cy,scale,3.8)})).sort((a,b)=>a.q[2]-b.q[2]);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 ctx.strokeStyle=pal.fg;ctx.globalAlpha=.12;for(let i=0;i<8;i++){ctx.beginPath();ctx.moveTo(mx+w*(.08+i*.12),my+h*.2);ctx.lineTo(mx+w*(.08+i*.12),my+h*.83);ctx.stroke();}
 for(const {r,q} of objects){
  const radius=r.size*scale;
  for(let layer=0;layer<r.layers;layer++){const offset=layer/r.layers*radius*.8;ctx.globalAlpha=.18+(layer/r.layers)*.36;ctx.strokeStyle=layer%3===0?pal.accent:pal.fg;ctx.lineWidth=(layer%2?1.2:.6)*rc.s;
   ctx.strokeRect(q[0]-radius+offset,q[1]-radius*.64+offset*.3,radius*2-offset*2,radius*1.28-offset*.6);}
  ctx.globalAlpha=.72;ctx.fillStyle=pal.fg;ctx.font=`${7*rc.s}px monospace`;ctx.fillText(`RELIC 0${r.id+1}`,q[0]+radius+5*rc.s,q[1]-radius*.5);
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MACHINE ARCHAEOLOGY / RELIC FIELD',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('LAYERED ASSEMBLAGES / STRATIFIED MECHANISM REMAINS',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
