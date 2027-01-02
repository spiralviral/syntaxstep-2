import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const POWDER_COLS=88,POWDER_ROWS=132;
export interface PowderState {seed:number;elapsed:number;tick:number;accumulator:number;cells:Uint8Array;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createPowderState(seed:number):PowderState{
 const cells=new Uint8Array(POWDER_COLS*POWDER_ROWS);
 for(let x=0;x<POWDER_COLS;x++)cells[(POWDER_ROWS-2)*POWDER_COLS+x]=4;
 for(let x=0;x<POWDER_COLS;x++){cells[x]=4;cells[(POWDER_ROWS-1)*POWDER_COLS+x]=4;}
 return {seed,elapsed:0,tick:0,accumulator:0,cells};
}
function move(cells:Uint8Array,from:number,to:number,value:number):void{if(cells[to]===0){cells[to]=value;cells[from]=0;}}
export function powderStep(s:PowderState,bass=0,mid=0,high=0,kick=false,build=0):void{
 const c=s.cells,cols=POWDER_COLS,rows=POWDER_ROWS,dir=s.tick%2?1:-1;
 for(let y=rows-3;y>=1;y--)for(let k=0;k<cols-2;k++){
  const x=dir===1?k+1:cols-2-k,index=y*cols+x,value=c[index];if(value!==1&&value!==2)continue;
  const below=index+cols;
  if(c[below]===0){move(c,index,below,value);continue;}
  const side=hash2(x,y,s.seed+s.tick)>.5?1:-1;
  const d1=(y+1)*cols+x+side,d2=(y+1)*cols+x-side;
  if(c[d1]===0){move(c,index,d1,value);continue;}
  if(c[d2]===0){move(c,index,d2,value);continue;}
  if(value===2){const lateral=x+dir;if(c[y*cols+lateral]===0)move(c,index,y*cols+lateral,value);}
 }
 for(let y=1;y<rows-3;y++)for(let x=1;x<cols-1;x++){
  const index=y*cols+x;if(c[index]!==3)continue;
  const r=hash2(x,y,s.seed+s.tick*1.7);
  if(r<.035){c[index]=0;continue;}
  const up=index-cols,diag=up+(r>.5?1:-1);
  if(c[up]===0&&r<.72)move(c,index,up,3);
  else if(c[diag]===0&&r<.88)move(c,index,diag,3);
 }
 if(s.tick%2===0){
  for(let k=0;k<5+Math.floor(bass*4+build*3);k++){const x=22+Math.floor(hash2(k,s.tick,s.seed)*9),index=2*cols+x;if(c[index]===0)c[index]=1;}
  for(let k=0;k<4+Math.floor(mid*4);k++){const x=55+Math.floor(hash2(k+9,s.tick,s.seed)*7),index=2*cols+x;if(c[index]===0)c[index]=2;}
 }
 if(s.tick%Math.max(4,17-Math.floor(high*8))===0){const x=69+Math.floor(hash2(s.tick,5,s.seed)*6),index=(rows-14)*cols+x;if(c[index]===0)c[index]=3;}
 if(kick){for(let k=0;k<9;k++){const x=40+Math.floor(hash2(k,s.tick,s.seed)*8),index=2*cols+x;if(c[index]===0)c[index]=3;}}
 s.tick++;
}
export function advancePowder(s:PowderState,dt:number,reduced=false,bass=0,mid=0,high=0,kick=false,build=0):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.accumulator+=factor;
 let n=0;while(s.accumulator>=1&&n<8){powderStep(s,bass,mid,high,kick&&n===0,build);s.accumulator-=1;n++;}
}
export function drawPowderChamber(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<PowderState>(()=>createPowderState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createPowderState(rc.seedOffset));advancePowder(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1),Math.min(1,rc.motion.high*.65+rc.frame.highEnergy*.25+(rc.choreography?.high??0)*.1),rc.beat.kick,Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)));
 const portrait=rc.composition?.profile.layout==='portrait',panelW=portrait?Math.min(w,h*(POWDER_COLS/POWDER_ROWS)):w,panelH=portrait?panelW*(POWDER_ROWS/POWDER_COLS):h,ox=mx+(w-panelW)*.5,oy=my+(h-panelH)*.5,cw=panelW/POWDER_COLS,ch=panelH/POWDER_ROWS;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let y=0;y<POWDER_ROWS;y++)for(let x=0;x<POWDER_COLS;x++){
  const value=slot.cells[y*POWDER_COLS+x];if(value===0)continue;
  ctx.globalAlpha=value===4?.9:value===3?.82:.72;
  ctx.fillStyle=value===1?pal.fg:value===2?pal.accent:value===3?pal.accent:pal.fgHigh;
  ctx.fillRect(ox+x*cw,oy+y*ch,cw+.25,ch+.25);
 }
 ctx.globalAlpha=.9;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('POWDER CHAMBER / MATERIAL AUTOMATON',mx+15*rc.s,my+22*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`SAND / WATER / FIRE  /  STEP ${slot.tick.toString().padStart(5,'0')}`,mx+15*rc.s,my+36*rc.s);ctx.restore();
}
