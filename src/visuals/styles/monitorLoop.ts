import type { StyleRenderCtx } from './types';
interface Buffer {canvas:HTMLCanvasElement;ctx:CanvasRenderingContext2D;}
export interface MonitorLoopState {seed:number;elapsed:number;buffers:Buffer[];read:number;frames:number;}
const SIZE=320,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function createBuffer():Buffer|null{
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=SIZE;canvas.height=SIZE;const ctx=canvas.getContext('2d');return ctx?{canvas,ctx}:null;
}
export function createMonitorLoopState(seed:number):MonitorLoopState{
 return {seed,elapsed:0,buffers:[createBuffer(),createBuffer()].filter((v):v is Buffer=>v!==null),read:0,frames:0};
}
export function advanceMonitorLoop(s:MonitorLoopState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawMonitorLoop(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MonitorLoopState>(()=>createMonitorLoopState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createMonitorLoopState(rc.seedOffset));advanceMonitorLoop(slot,rc.dtScale,rc.reducedMotion);
 const angle=Math.sin(slot.elapsed*.23)*.12,zoom=1.008+Math.sin(slot.elapsed*.17)*.009;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const previous=slot.buffers[slot.read];
 if(previous){
  ctx.save();ctx.translate(mx+w*.5,my+h*.5);ctx.rotate(angle);ctx.scale(zoom,zoom);ctx.globalAlpha=.91;
  ctx.drawImage(previous.canvas,-w*.5,-h*.5,w,h);ctx.restore();
 }
 ctx.save();ctx.translate(mx+w*.5,my+h*.5);ctx.rotate(-angle*.7);
 ctx.strokeStyle=pal.fg;ctx.globalAlpha=.24;ctx.lineWidth=1*rc.s;
 for(let i=0;i<11;i++){const r=(.06+i*.039)*Math.min(w,h);ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
 ctx.globalAlpha=.72;ctx.fillStyle=pal.accent;ctx.fillRect(Math.sin(slot.elapsed*.31)*w*.22-3*rc.s,-h*.13,6*rc.s,h*.26);
 ctx.globalAlpha=.62;ctx.strokeStyle=pal.fg;ctx.beginPath();ctx.moveTo(-w*.38,Math.sin(slot.elapsed*.19)*h*.2);ctx.lineTo(w*.38,Math.cos(slot.elapsed*.17)*h*.2);ctx.stroke();
 ctx.restore();
 if(slot.buffers.length===2){
  const write=1-slot.read,target=slot.buffers[write];target.ctx.clearRect(0,0,SIZE,SIZE);
  target.ctx.drawImage(ctx.canvas,mx,my,w,h,0,0,SIZE,SIZE);slot.read=write;slot.frames++;
 }else{
  ctx.globalAlpha=.22;ctx.strokeStyle=pal.accent;for(let i=0;i<12;i++){ctx.beginPath();ctx.arc(mx+w*.5,my+h*.5,(i+1)*Math.min(w,h)*.035,0,Math.PI*2);ctx.stroke();}
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MONITOR LOOP / CAMERA FEEDBACK',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.frames} FEEDBACK FRAMES / GAIN 0.91 / RECIRCULATION`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
