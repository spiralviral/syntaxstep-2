import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const OPTICAL_SIZE=144;
interface OpticalState {seed:number;elapsed:number;canvas:HTMLCanvasElement|null;surface:CanvasRenderingContext2D|null;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function opticalSource(x:number,y:number,t:number,seed:number):number{
 const rings=Math.sin(Math.hypot(x-.5,y-.5)*38-t*.32),fold=Math.cos(x*13+Math.sin(y*9+t*.2)*2),grid=Math.sin((x*17+y*11)*Math.PI);
 return clamp(.48+rings*.2+fold*.19+grid*.09+(hash2(Math.floor(x*OPTICAL_SIZE),Math.floor(y*OPTICAL_SIZE),seed)-.5)*.05,0,1);
}
export function advanceOptical(s:OpticalState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawOpticalMutations(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<OpticalState>(()=>{let canvas:HTMLCanvasElement|null=null,surface:CanvasRenderingContext2D|null=null;if(typeof document!=='undefined'){canvas=document.createElement('canvas');canvas.width=OPTICAL_SIZE;canvas.height=OPTICAL_SIZE;surface=canvas.getContext('2d');}return {seed:rc.seedOffset,elapsed:0,canvas,surface};});
 if(slot.seed!==rc.seedOffset){slot.seed=rc.seedOffset;slot.elapsed=0;}advanceOptical(slot,rc.dtScale,rc.reducedMotion);
 if(slot.surface&&slot.canvas){const image=slot.surface.createImageData(OPTICAL_SIZE,OPTICAL_SIZE),data=image.data;
  for(let y=0;y<OPTICAL_SIZE;y++)for(let x=0;x<OPTICAL_SIZE;x++){const u=x/OPTICAL_SIZE,v=y/OPTICAL_SIZE,disp=Math.sin(u*12+v*9+slot.elapsed*.23)*.012,red=opticalSource(u+disp,v,slot.elapsed,slot.seed),green=opticalSource(u,v,slot.elapsed,slot.seed),blue=opticalSource(u-disp,v,slot.elapsed,slot.seed),i=(y*OPTICAL_SIZE+x)*4;
   data[i]=Math.round(red*255);data[i+1]=Math.round(green*255);data[i+2]=Math.round(blue*255);data[i+3]=255;}
  slot.surface.putImageData(image,0,0);ctx.save();ctx.imageSmoothingEnabled=true;ctx.drawImage(slot.canvas,mx,my,w,h);ctx.restore();
 }else{
  ctx.save();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);for(let i=0;i<48;i++){const r=(i+1)*Math.min(w,h)*.012,offset=Math.sin(slot.elapsed*.3+i)*5*rc.s;ctx.globalAlpha=.25;ctx.strokeStyle=i%3===0?pal.accent:pal.fg;ctx.beginPath();ctx.arc(mx+w*.5+offset,my+h*.5,r,0,Math.PI*2);ctx.stroke();}ctx.restore();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('OPTICAL MUTATIONS / CHROMATIC DISPERSION',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('RGB CHANNEL MISREGISTRATION / REFRACTIVE PHASE SHIFT',mx+18*rc.s,my+39*rc.s);
}
