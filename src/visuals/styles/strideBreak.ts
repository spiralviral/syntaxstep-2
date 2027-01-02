import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
interface StrideSurface {canvas:HTMLCanvasElement;ctx:CanvasRenderingContext2D;}
export interface StrideBreakState {seed:number;elapsed:number;source:StrideSurface|null;}
const SIZE=192,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function createSurface():StrideSurface|null{
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=SIZE;canvas.height=SIZE;const ctx=canvas.getContext('2d');return ctx?{canvas,ctx}:null;
}
export function createStrideBreakState(seed:number):StrideBreakState{return {seed,elapsed:0,source:createSurface()};}
export function advanceStrideBreak(s:StrideBreakState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function buildWrongStridePixels(source:Uint8ClampedArray,stride:number):Uint8ClampedArray{
 const out=new Uint8ClampedArray(SIZE*SIZE*4),max=SIZE*SIZE,offset=Math.max(1,Math.floor(stride));
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const dst=(y*SIZE+x)*4,src=(((y*offset+x)%max)+max)%max*4;
  const band=y%24<8?0:y%24<16?1:2;
  out[dst]=source[src+(band===0?0:band===1?1:2)];
  out[dst+1]=source[src+(band===1?1:0)];
  out[dst+2]=source[src+(band===2?2:1)];
  out[dst+3]=255;
 }
 return out;
}
export function drawStrideBreak(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<StrideBreakState>(()=>createStrideBreakState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createStrideBreakState(rc.seedOffset));advanceStrideBreak(slot,rc.dtScale,rc.reducedMotion);
 if(slot.source){
  const g=slot.source.ctx;g.fillStyle=pal.bg;g.fillRect(0,0,SIZE,SIZE);
  for(let y=0;y<SIZE;y+=8)for(let x=0;x<SIZE;x+=8){const tone=.5+.5*Math.sin(x*.07+y*.05+slot.elapsed*.21);g.globalAlpha=.3+tone*.65;g.fillStyle=(x+y)%4===0?pal.accent:pal.fg;g.fillRect(x,y,7,7);}
  g.globalAlpha=.8;g.strokeStyle=pal.fg;for(let i=0;i<18;i++){g.beginPath();g.moveTo(0,i*11+Math.sin(slot.elapsed+i)*4);g.lineTo(SIZE,i*11+Math.cos(slot.elapsed*.7+i)*4);g.stroke();}
  const image=g.getImageData(0,0,SIZE,SIZE),stride=SIZE+Math.round(Math.sin(slot.elapsed*.15)*42)+19,bytes=buildWrongStridePixels(image.data,stride),out=g.createImageData(SIZE,SIZE);out.data.set(bytes);
  ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.putImageData(out,mx,my);ctx.restore();
 }else{
  ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
  const drift=Math.sin(slot.elapsed*.15)*w*.12;
  for(let row=0;row<64;row++){const y=my+row*h/64+Math.sin(row*.31+slot.elapsed)*h*.018;ctx.globalAlpha=.15+(row%8)*.045;ctx.fillStyle=row%4===0?pal.accent:pal.fg;ctx.fillRect(mx+drift+(row%11)*w*.013,y,w*.92,h/64*.65);}
  ctx.restore();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('STRIDE BREAK / MISADDRESSED IMAGE ROWS',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('ROW WIDTH OFFSET / CHANNEL BANDS / BIT-PLANE SHEAR',mx+18*rc.s,my+39*rc.s);
}
