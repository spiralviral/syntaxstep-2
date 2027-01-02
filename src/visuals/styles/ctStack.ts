import type { StyleRenderCtx } from './types';
import { project3D } from './types';
export interface CtStackState {seed:number;elapsed:number;slices:number;}
export function ctVolumeDensity(x:number,y:number,z:number,t:number,seed:number):number{
 const shell=Math.exp(-Math.pow((Math.hypot(x*.92,y*1.12,z)-.42)/.09,2));
 const inner=Math.exp(-Math.pow((Math.hypot(x-.12,y+.08,z*.8)-.2)/.06,2))*.7;
 const trabecula=Math.sin(x*32+Math.sin(y*19+t*.13+seed)*2)*Math.cos(y*26-z*17-t*.1);
 return Math.max(0,Math.min(1,shell*.7+inner+trabecula*.075));
}
export function drawCtStack(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<CtStackState>(()=>({seed:rc.seedOffset,elapsed:0,slices:42}));
 if(slot.seed!==rc.seedOffset){slot.seed=rc.seedOffset;slot.elapsed=0;}
 slot.elapsed+=Math.max(0,Math.min(8,rc.dtScale))/60*(rc.reducedMotion?.2:1);
 const fan=(Math.sin(slot.elapsed*.22)+1)*.5,rot=slot.elapsed*.11,scale=Math.min(w*.39,h*.34),cx=mx+w*.5,cy=my+h*.52;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let i=0;i<slot.slices;i++){
  const u=i/(slot.slices-1)-.5,z=u*(.72+fan*.9),gap=(i%3)*.002;
  const alpha=.11+ctVolumeDensity(0,0,z,slot.elapsed,slot.seed)*.36;
  for(let row=0;row<=8;row++){
   ctx.beginPath();
   for(let col=0;col<=40;col++){
    const x=col/40*1.1-.55,y=row/8*1.05-.525,d=ctVolumeDensity(x,y,z,slot.elapsed,slot.seed);
    const point=project3D(x,y,z+gap,rot*.35,rot,cx,cy,scale,3.5);
    const offset=(d-.25)*h*.028;
    if(col===0)ctx.moveTo(point[0],point[1]-offset);else ctx.lineTo(point[0],point[1]-offset);
   }
   ctx.strokeStyle=i%5===0?pal.accent:pal.fg;ctx.globalAlpha=alpha;ctx.lineWidth=(i%5===0?1.05:.55)*rc.s;ctx.stroke();
  }
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('CT STACK / VOLUMETRIC SLICES',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.slices} PLANES / FAN SEPARATION ${Math.round(fan*100)}% / DENSITY FIELD`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
