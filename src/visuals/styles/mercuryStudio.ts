import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const MERCURY_SIZE=192;
interface MercuryState {seed:number;elapsed:number;canvas:HTMLCanvasElement|null;surface:CanvasRenderingContext2D|null;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function field(x:number,y:number,t:number,seed:number):number{
 const centers=[[.36+.11*Math.sin(t*.21),.43+.12*Math.cos(t*.17)],[.64+.13*Math.cos(t*.15),.55+.1*Math.sin(t*.19)],[.52+.08*Math.sin(t*.12),.3+.11*Math.cos(t*.23)]];
 let sum=0;centers.forEach(([cx,cy],i)=>{const dx=x-cx,dy=y-cy;sum+=Math.exp(-(dx*dx+dy*dy)*(i===1?95:125));});
 sum+=Math.exp(-Math.pow((Math.hypot(x-.5,y-.5)-.28)/.04,2))*.38;
 return sum;
}
export function createMercuryState(seed:number):MercuryState{
 let canvas:HTMLCanvasElement|null=null,surface:CanvasRenderingContext2D|null=null;
 if(typeof document!=='undefined'){canvas=document.createElement('canvas');canvas.width=MERCURY_SIZE;canvas.height=MERCURY_SIZE;surface=canvas.getContext('2d');}
 return {seed,elapsed:0,canvas,surface};
}
export function advanceMercury(s:MercuryState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawMercuryStudio(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MercuryState>(()=>createMercuryState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createMercuryState(rc.seedOffset));advanceMercury(slot,rc.dtScale,rc.reducedMotion);
 if(slot.surface&&slot.canvas){
  const image=slot.surface.createImageData(MERCURY_SIZE,MERCURY_SIZE),data=image.data;
  for(let y=0;y<MERCURY_SIZE;y++)for(let x=0;x<MERCURY_SIZE;x++){
   const u=x/MERCURY_SIZE,v=y/MERCURY_SIZE,d=field(u,v,slot.elapsed,slot.seed),dx=(field(u+.004,v,slot.elapsed,slot.seed)-field(u-.004,v,slot.elapsed,slot.seed))*120,dy=(field(u,v+.004,slot.elapsed,slot.seed)-field(u,v-.004,slot.elapsed,slot.seed))*120;
   const nx=-dx,ny=-dy,n=Math.hypot(nx,ny)+1e-4,spec=Math.pow(Math.max(0,(nx*.6+ny*-.8)/n),18),soft=Math.max(0,1-Math.abs(d-.62)*3),haze=Math.exp(-Math.pow((d-.9)*2,2));
   const tone=clamp(.12+soft*.38+spec*.75+haze*.16,0,1),grain=hash2(x,y,slot.seed)*.035,index=(y*MERCURY_SIZE+x)*4;
   const value=Math.round(18+(tone+grain)*225);
   data[index]=value;data[index+1]=value;data[index+2]=Math.min(255,value+Math.round(spec*18));data[index+3]=255;
   if(spec>.5)data[index]=Math.min(255,data[index]+Math.round((spec-.5)*70));
  }
  slot.surface.putImageData(image,0,0);ctx.save();ctx.imageSmoothingEnabled=true;ctx.drawImage(slot.canvas,mx,my,w,h);ctx.restore();
 }else{
  ctx.save();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
  for(let i=0;i<420;i++){const a=i*.177,r=.12+.3*(.5+.5*Math.sin(slot.elapsed*.2+i*.03)),x=mx+w*(.5+Math.cos(a)*r),y=my+h*(.5+Math.sin(a)*r*.65);ctx.globalAlpha=.3+hash2(i,1,slot.seed)*.5;ctx.fillStyle=pal.fg;ctx.beginPath();ctx.arc(x,y,1.3*rc.s,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 ctx.globalAlpha=.85;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MERCURY STUDIO / IMPLICIT CHROME',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('MOVING ISO-SURFACE / SOFTBOX ENVIRONMENT',mx+18*rc.s,my+39*rc.s);
}
