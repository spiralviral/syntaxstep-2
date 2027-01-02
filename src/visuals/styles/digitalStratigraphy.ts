import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const STRATA_WIDTH=96,STRATA_DEPTH=72;
export interface StratigraphyState {seed:number;elapsed:number;tick:number;height:Float32Array;layers:Uint8Array;clock:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createStratigraphy(seed:number):StratigraphyState{
 const height=new Float32Array(STRATA_WIDTH),layers=new Uint8Array(STRATA_WIDTH*STRATA_DEPTH);
 for(let x=0;x<STRATA_WIDTH;x++){height[x]=.12+Math.sin(x*.13)*.035;for(let y=0;y<Math.floor(height[x]*STRATA_DEPTH);y++)layers[y*STRATA_WIDTH+x]=1+(x+y)%3;}
 return {seed,elapsed:0,tick:0,height,layers,clock:0};
}
export function stratigraphyStep(s:StratigraphyState):void{
 for(let x=1;x<STRATA_WIDTH-1;x++){
  const wave=Math.sin(s.elapsed*.11+x*.07)+Math.cos(x*.17-s.elapsed*.08),deposit=wave>.28&&s.height[x]<.85,erode=wave<-.72&&s.height[x]>.08;
  if(deposit){const y=Math.min(STRATA_DEPTH-1,Math.floor(s.height[x]*STRATA_DEPTH));s.layers[y*STRATA_WIDTH+x]=1+Math.floor(hash2(x,s.tick,s.seed)*5);s.height[x]+=.008+hash2(x,s.tick+4,s.seed)*.009;}
  else if(erode){const y=Math.max(0,Math.floor(s.height[x]*STRATA_DEPTH)-1);s.layers[y*STRATA_WIDTH+x]=0;s.height[x]-=.008;}
 }
 s.tick++;
}
export function advanceStratigraphy(s:StratigraphyState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.clock+=factor;if(s.clock>=2){stratigraphyStep(s);s.clock=0;}
}
export function drawDigitalStratigraphy(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<StratigraphyState>(()=>createStratigraphy(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createStratigraphy(rc.seedOffset));advanceStratigraphy(slot,rc.dtScale,rc.reducedMotion);
 const cw=w/STRATA_WIDTH,ch=h/STRATA_DEPTH;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let y=0;y<STRATA_DEPTH;y++)for(let x=0;x<STRATA_WIDTH;x++){const type=slot.layers[y*STRATA_WIDTH+x];if(type===0)continue;
  ctx.globalAlpha=.38+type*.09;ctx.fillStyle=type===5?pal.accent:pal.fg;ctx.fillRect(mx+x*cw,my+h-(y+1)*ch,cw+.25,ch+.25);}
 ctx.globalAlpha=.72;ctx.strokeStyle=pal.accent;ctx.lineWidth=1*rc.s;
 ctx.beginPath();for(let x=0;x<STRATA_WIDTH;x++){const px=mx+(x+.5)*cw,py=my+h-slot.height[x]*h;if(x===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.stroke();
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('DIGITAL STRATIGRAPHY / SEDIMENT LEDGER',mx+16*rc.s,my+23*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`TIME LAYERS / ${slot.tick} DEPOSITION CYCLES / EROSION FRONT`,mx+16*rc.s,my+38*rc.s);ctx.restore();
}
