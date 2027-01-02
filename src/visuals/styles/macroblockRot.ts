import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
interface MacroState {seed:number;elapsed:number;canvas:HTMLCanvasElement|null;surface:CanvasRenderingContext2D|null;}
const SIZE=256,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createMacroState(seed:number):MacroState{
 let canvas:HTMLCanvasElement|null=null,surface:CanvasRenderingContext2D|null=null;
 if(typeof document!=='undefined'){canvas=document.createElement('canvas');canvas.width=SIZE;canvas.height=SIZE;surface=canvas.getContext('2d');}
 return {seed,elapsed:0,canvas,surface};
}
export function advanceMacro(s:MacroState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawMacroblockRot(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MacroState>(()=>createMacroState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createMacroState(rc.seedOffset));advanceMacro(slot,rc.dtScale,rc.reducedMotion);
 if(slot.surface&&slot.canvas){
  const g=slot.surface;g.fillStyle=pal.bg;g.fillRect(0,0,SIZE,SIZE);
  for(let y=0;y<SIZE;y+=8)for(let x=0;x<SIZE;x+=8){
   const v=Math.sin(x*.052+slot.elapsed*.3)*Math.cos(y*.049-slot.elapsed*.22),tone=clamp(.5+v*.44,0,1);
   g.globalAlpha=.3+tone*.65;g.fillStyle=(x+y)%5===0?pal.accent:pal.fg;g.fillRect(x,y,7,7);
  }
  for(let i=0;i<22;i++){const y=(i*37+Math.floor(slot.elapsed*17)%SIZE)%SIZE;g.globalAlpha=.35;g.fillStyle=pal.fg;g.fillRect(0,y,SIZE,1);}
  ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
  const block=8+Math.floor((Math.sin(slot.elapsed*.41)+1)*7);
  for(let y=0;y<SIZE;y+=block)for(let x=0;x<SIZE;x+=block){
   const row=Math.floor(y/block),col=Math.floor(x/block),seed=hash2(col,row,slot.seed+Math.floor(slot.elapsed*4));
   const shift=seed>.68?Math.round((seed-.5)*70):0,rot=seed>.9?(seed-.9)*.3:0;
   const sx=Math.max(0,Math.min(SIZE-block,x+shift)),sy=Math.max(0,Math.min(SIZE-block,y+Math.round(shift*.12)));
   ctx.save();ctx.translate(mx+x/SIZE*w+block/SIZE*w/2,my+y/SIZE*h+block/SIZE*h/2);ctx.rotate(rot);
   ctx.globalAlpha=.55+seed*.45;ctx.drawImage(slot.canvas,sx,sy,block,block,-block/SIZE*w/2,-block/SIZE*h/2,block/SIZE*w,block/SIZE*h);ctx.restore();
   if(seed>.78){ctx.globalAlpha=.2;ctx.fillStyle=pal.accent;ctx.fillRect(mx+x/SIZE*w,my+y/SIZE*h,block/SIZE*w,block/SIZE*h);}
  }
  ctx.restore();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MACROBLOCK ROT / COMPRESSION DECAY',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('8×8 TRANSFORMS / BLOCK DISPLACEMENT / QUANTIZATION',mx+18*rc.s,my+39*rc.s);
}
