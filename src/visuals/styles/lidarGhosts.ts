import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type V=[number,number,number];
interface ScanPoint {id:number;pos:V;intensity:number;phase:number;}
export interface LidarState {seed:number;elapsed:number;points:ScanPoint[];scan:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createLidarState(seed:number,count=2400):LidarState{
 const points=Array.from({length:count},(_,id)=>{const a=hash2(id,1,seed)*Math.PI*2,b=Math.acos(2*hash2(id,2,seed)-1),mode=id%4;let pos:V;
  if(mode===0){const r=.34+.04*Math.sin(a*5);pos=[Math.sin(b)*Math.cos(a)*r,Math.cos(b)*.55,Math.sin(b)*Math.sin(a)*r];}
  else if(mode===1){const r=.16+hash2(id,3,seed)*.08;pos=[Math.cos(a)*r+.27,Math.sin(a*2)*.08,Math.sin(a)*r-.12];}
  else if(mode===2){pos=[(hash2(id,4,seed)-.5)*.72,(hash2(id,5,seed)-.5)*.92,(hash2(id,6,seed)-.5)*.72];}
  else {const r=.42;pos=[Math.cos(a)*r,Math.sin(a)*r*.62,(hash2(id,7,seed)-.5)*.06];}
  return {id,pos,intensity:.35+hash2(id,8,seed)*.65,phase:hash2(id,9,seed)};
 });
 return {seed,elapsed:0,points,scan:0};
}
export function advanceLidar(s:LidarState,dt:number,reduced=false):void{const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.scan=(s.scan+factor*.0024)%1;}
export function drawLidarGhosts(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<LidarState>(()=>createLidarState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createLidarState(rc.seedOffset));advanceLidar(slot,rc.dtScale,rc.reducedMotion);
 const rot=slot.elapsed*.1,scale=Math.min(w*.43,h*.38),cx=mx+w*.5,cy=my+h*.54,points=slot.points.map(point=>{const x=point.pos[0]*Math.cos(rot)-point.pos[2]*Math.sin(rot),z=point.pos[0]*Math.sin(rot)+point.pos[2]*Math.cos(rot),p=project3D(x,point.pos[1],z,.16,0,cx,cy,scale,3.5);return {point,p,scan:Math.abs(((point.phase-slot.scan+.5)%1)-.5)};}).sort((a,b)=>a.p[2]-b.p[2]);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const {point,p,scan} of points){const pulse=Math.exp(-scan*scan*150),depth=clamp((p[2]+1)*.5,0,1);ctx.globalAlpha=.2+point.intensity*.3+pulse*.55;ctx.fillStyle=pulse>.5?pal.accent:pal.fg;ctx.beginPath();ctx.arc(p[0],p[1],(.55+depth*1.4)*rc.s,0,Math.PI*2);ctx.fill();}
 const scanX=mx+w*(.14+slot.scan*.72);ctx.globalAlpha=.8;ctx.strokeStyle=pal.accent;ctx.lineWidth=1*rc.s;ctx.beginPath();ctx.moveTo(scanX,my+h*.16);ctx.lineTo(scanX,my+h*.86);ctx.stroke();
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('LIDAR GHOSTS / SPATIAL RECONSTRUCTION',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.points.length.toLocaleString()} RETURNS / SCAN SWEEP ${Math.round(slot.scan*100)}% / POINT INTENSITY`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
