import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
interface Frame {canvas:HTMLCanvasElement;ctx:CanvasRenderingContext2D;}
export interface TimeCubeState {seed:number;elapsed:number;captureClock:number;write:number;frames:Frame[];source:Frame|null;captures:number;}
const SIZE=160,FRAME_COUNT=18,clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function canvasFrame():Frame|null{
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=SIZE;canvas.height=SIZE;
 const ctx=canvas.getContext('2d');return ctx?{canvas,ctx}:null;
}
export function createTimeCubeState(seed:number):TimeCubeState{
 const source=canvasFrame(),frames=Array.from({length:FRAME_COUNT},()=>canvasFrame()).filter((v):v is Frame=>v!==null);
 return {seed,elapsed:0,captureClock:0,write:0,frames,source,captures:0};
}
export function drawTemporalSource(frame:Frame,t:number,seed:number):void{
 const g=frame.ctx;g.fillStyle='#050505';g.fillRect(0,0,SIZE,SIZE);
 g.strokeStyle='#eeeeee';g.globalAlpha=.42;g.lineWidth=1;
 for(let i=0;i<9;i++){const r=10+i*9+Math.sin(t*.5+i)*3;g.beginPath();g.arc(80,80,r,0,Math.PI*2);g.stroke();}
 const x=80+Math.sin(t*.41+seed)*32,y=80+Math.cos(t*.33+seed*.7)*28;
 g.globalAlpha=.88;g.fillStyle='#eeeeee';g.beginPath();g.arc(x,y,11+Math.sin(t*.7)*3,0,Math.PI*2);g.fill();
 g.globalAlpha=.8;g.fillStyle='#ff3030';g.fillRect(80+Math.cos(t*.27)*42,70+Math.sin(t*.37)*40,8,8);
 g.globalAlpha=.45;g.strokeStyle='#ff3030';g.beginPath();g.moveTo(0,80+Math.sin(t*.19)*22);g.lineTo(SIZE,80+Math.cos(t*.21)*22);g.stroke();
 g.globalAlpha=1;
}
export function captureTimeCube(s:TimeCubeState):void{
 if(!s.source||s.frames.length===0)return;
 drawTemporalSource(s.source,s.elapsed,s.seed);
 const target=s.frames[s.write];target.ctx.clearRect(0,0,SIZE,SIZE);target.ctx.drawImage(s.source.canvas,0,0);
 s.write=(s.write+1)%s.frames.length;s.captures++;
}
export function advanceTimeCube(s:TimeCubeState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.captureClock+=factor;
 while(s.captureClock>=3){captureTimeCube(s);s.captureClock-=3;}
}
export function drawTimeCube(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<TimeCubeState>(()=>createTimeCubeState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createTimeCubeState(rc.seedOffset));advanceTimeCube(slot,rc.dtScale,rc.reducedMotion);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const cols=10,rows=14,gap=1.25*rc.s,cw=(w-gap*(cols+1))/cols,ch=(h-gap*(rows+1))/rows;
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const age=Math.floor(hash2(x,y,slot.seed)*Math.max(1,slot.frames.length)),index=(slot.write-1-age+slot.frames.length)%Math.max(1,slot.frames.length),frame=slot.frames[index];
  const dx=mx+gap+x*(cw+gap),dy=my+gap+y*(ch+gap),sx=(hash2(x,y+13,slot.seed)*.3+.35)*SIZE,sy=(hash2(x+7,y,slot.seed)*.3+.35)*SIZE;
  if(frame)ctx.drawImage(frame.canvas,Math.max(0,sx-24),Math.max(0,sy-24),48,48,dx,dy,cw,ch);
  else {ctx.globalAlpha=.25+age*.025;ctx.fillStyle=(x+y)%5===0?pal.accent:pal.fg;ctx.fillRect(dx,dy,cw,ch);}
  ctx.globalAlpha=.42;ctx.strokeStyle=pal.fg;ctx.lineWidth=.55*rc.s;ctx.strokeRect(dx,dy,cw,ch);
 }
 ctx.globalAlpha=.9;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('TIME CUBE / TEMPORAL MOSAIC',mx+18*rc.s,my+22*rc.s);
 ctx.globalAlpha=.5;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.captures} CAPTURES / ${slot.frames.length} FRAME HISTORY / VARIABLE AGE PER CELL`,mx+18*rc.s,my+h-14*rc.s);ctx.restore();
}
