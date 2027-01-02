import type { StyleRenderCtx } from './types';
import { project3D } from './types';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function ruttBrightness(x:number,y:number,t:number,seed:number):number{
 const a=Math.sin(x*7.4+Math.sin(y*3.1+t*.18+seed)*1.4),b=Math.cos(y*9.2-x*4.3-t*.13);
 const c=Math.sin((x+y)*18+Math.sin(x*11-y*5+t*.1)*.8);
 return clamp(.5+a*.25+b*.18+c*.07,0,1);
}
export function drawRuttEtraRelief(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<{seed:number;elapsed:number}>(()=>({seed:rc.seedOffset,elapsed:0}));
 if(slot.seed!==rc.seedOffset){slot.seed=rc.seedOffset;slot.elapsed=0;}
 slot.elapsed+=Math.max(0,Math.min(8,rc.dtScale))/60*(rc.reducedMotion?.2:1);
 const cx=mx+w*.5,cy=my+h*.54,scale=Math.min(w*.46,h*.4),yaw=Math.sin(slot.elapsed*.11)*.18;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let row=0;row<116;row++){
  const v=row/115-.5,depth=v*.88,points:Array<[number,number,number]>=[];
  for(let col=0;col<=120;col++){
   const x=col/120-.5,brightness=ruttBrightness(x,v,slot.elapsed,slot.seed),z=(brightness-.5)*.72;
   points.push([x*1.6,v*1.45+z*.12,depth+z*.52]);
  }
  ctx.beginPath();
  points.forEach((p,i)=>{const q=project3D(p[0],p[1],p[2],.33,yaw,cx,cy,scale,3.7);if(i===0)ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);});
  ctx.globalAlpha=.2+Math.abs(v)*.32;ctx.strokeStyle=row%9===0?pal.accent:pal.fg;ctx.lineWidth=(row%9===0?1.1:.55)*rc.s;ctx.stroke();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('RUTT-ETRA RELIEF / SCANLINE FIELD',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('BRIGHTNESS → VERTICAL DISPLACEMENT / 3D RELIEF',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
