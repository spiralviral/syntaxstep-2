import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const BUFFER_WIDTH=96,BUFFER_HEIGHT=72,BUFFER_LAYERS=6;
export interface BufferArchaeologyState {seed:number;elapsed:number;tick:number;layers:Uint8Array[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createBufferArchaeology(seed:number):BufferArchaeologyState{return {seed,elapsed:0,tick:0,layers:Array.from({length:BUFFER_LAYERS},()=>new Uint8Array(BUFFER_WIDTH*BUFFER_HEIGHT))};}
export function bufferSourceValue(x:number,y:number,t:number,seed:number):number{
 const a=Math.sin(x*.19+Math.sin(y*.13+t*.11)*2),b=Math.cos(y*.22-x*.07+t*.08),c=Math.sin((x+y)*.09+t*.13);
 return Math.round(clamp(1+(a+b+c+hash2(x,y,seed)*.5)*.9,0,3));
}
export function bufferArchaeologyStep(s:BufferArchaeologyState):void{
 const [previous]=s.layers,next=new Uint8Array(BUFFER_WIDTH*BUFFER_HEIGHT),t=s.elapsed;
 for(let y=0;y<BUFFER_HEIGHT;y++)for(let x=0;x<BUFFER_WIDTH;x++){
  const shiftX=Math.round(Math.sin(y*.11+t*.08)*3),shiftY=Math.round(Math.cos(x*.09+t*.07)*2),sx=clamp(x+shiftX,0,BUFFER_WIDTH-1),sy=clamp(y+shiftY,0,BUFFER_HEIGHT-1),old=previous[sy*BUFFER_WIDTH+sx],fresh=bufferSourceValue(x,y,t,s.seed);
  next[y*BUFFER_WIDTH+x]=hash2(x,y,s.seed+s.tick)>.16?old:fresh;
 }
 s.layers.unshift(next);s.layers.length=BUFFER_LAYERS;s.tick++;
}
export function advanceBufferArchaeology(s:BufferArchaeologyState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,6)*(reduced?.2:1);s.elapsed+=factor/60;if(factor>=1)bufferArchaeologyStep(s);
}
export function drawBufferArchaeology(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<BufferArchaeologyState>(()=>createBufferArchaeology(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createBufferArchaeology(rc.seedOffset));advanceBufferArchaeology(slot,rc.dtScale,rc.reducedMotion);
 const cw=w/BUFFER_WIDTH,ch=h/BUFFER_HEIGHT;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let layer=BUFFER_LAYERS-1;layer>=0;layer--){const data=slot.layers[layer];for(let y=0;y<BUFFER_HEIGHT;y++)for(let x=0;x<BUFFER_WIDTH;x++){const value=data[y*BUFFER_WIDTH+x];if(value===0)continue;ctx.globalAlpha=(.12+(BUFFER_LAYERS-layer)*.055)*(value/3);ctx.fillStyle=value===3?pal.accent:pal.fg;ctx.fillRect(mx+x*cw,my+y*ch,cw+.25,ch+.25);}}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('BUFFER ARCHAEOLOGY / TEMPORAL DEBRIS',mx+16*rc.s,my+23*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${BUFFER_LAYERS} PERSISTENT LAYERS / ${slot.tick} CAPTURES / FRAGMENT RETENTION`,mx+16*rc.s,my+38*rc.s);ctx.restore();
}
