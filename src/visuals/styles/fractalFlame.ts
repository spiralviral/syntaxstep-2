import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export interface FlameState {seed:number;elapsed:number;x:number;y:number;iteration:number;density:Float32Array;canvas:HTMLCanvasElement|null;surface:CanvasRenderingContext2D|null;}
export const FLAME_SIZE=160;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function paletteRgb(color:string):[number,number,number]{const m=/^#?([\da-f]{6})$/i.exec(color);if(!m)return [0,0,0];const n=Number.parseInt(m[1],16);return [(n>>16)&255,(n>>8)&255,n&255];}
export function flameTransform(x:number,y:number,variant:number):[number,number]{
 if(variant===0)return [Math.sin(x*1.5),Math.sin(y*1.5)];
 if(variant===1){const r=Math.hypot(x,y)+1e-5,a=Math.atan2(y,x);return [Math.sin(a)/r,Math.cos(a)*r];}
 if(variant===2){const r2=x*x+y*y+1e-5,a=Math.atan2(y,x)+r2;return [Math.sqrt(r2)*Math.cos(a),Math.sqrt(r2)*Math.sin(a)];}
 const r=Math.hypot(x,y)+1e-5,a=Math.atan2(y,x);return [(x-y)*(x+y)/r,2*x*y/r];
}
export function createFlameState(seed:number):FlameState{
 let canvas:HTMLCanvasElement|null=null,surface:CanvasRenderingContext2D|null=null;
 if(typeof document!=='undefined'){canvas=document.createElement('canvas');canvas.width=FLAME_SIZE;canvas.height=FLAME_SIZE;surface=canvas.getContext('2d');}
 return {seed,elapsed:0,x:.07,y:.03,iteration:0,density:new Float32Array(FLAME_SIZE*FLAME_SIZE),canvas,surface};
}
export function flameIteration(s:FlameState,count=1800,high=0):void{
 for(let i=0;i<count;i++){
  const pick=hash2(s.iteration,1,s.seed),variant=pick<high*.32?2:Math.floor(pick*4),p=flameTransform(s.x,s.y,variant);
  s.x=p[0]*.72+(hash2(s.iteration,2,s.seed)-.5)*.24;
  s.y=p[1]*.72+(hash2(s.iteration,3,s.seed)-.5)*.24;
  if(!Number.isFinite(s.x)||!Number.isFinite(s.y)||Math.abs(s.x)>4||Math.abs(s.y)>4){s.x=(hash2(s.iteration,4,s.seed)-.5)*.2;s.y=(hash2(s.iteration,5,s.seed)-.5)*.2;}
  const px=Math.floor((s.x*.22+.5)*FLAME_SIZE),py=Math.floor((s.y*.22+.5)*FLAME_SIZE);
  if(px>=0&&px<FLAME_SIZE&&py>=0&&py<FLAME_SIZE)s.density[py*FLAME_SIZE+px]=Math.min(9,s.density[py*FLAME_SIZE+px]+.16);
  s.iteration++;
 }
}
export function advanceFlame(s:FlameState,dt:number,reduced=false,bass=0,high=0):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;
 for(let i=0;i<s.density.length;i++)s.density[i]*=Math.pow(.986,factor);
 flameIteration(s,Math.max(160,Math.floor(1800*factor*(.72+bass*.32+high*.28))),high);
}
export function drawFractalFlame(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<FlameState>(()=>createFlameState(rc.seedOffset)),portrait=rc.composition?.profile.layout==='portrait',flameSize=portrait?Math.min(w*.9,h*.54):0,flameX=portrait?mx+(w-flameSize)*.5:mx,flameY=portrait?my+(h-flameSize)*.5:my,flameW=portrait?flameSize:w,flameH=portrait?flameSize:h;
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createFlameState(rc.seedOffset));advanceFlame(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.motion.high*.65+rc.frame.highEnergy*.25+(rc.choreography?.high??0)*.1));
 if(slot.surface&&slot.canvas){
  const image=slot.surface.createImageData(FLAME_SIZE,FLAME_SIZE),data=image.data;
  const foreground=paletteRgb(pal.fg),accent=paletteRgb(pal.accent);
  for(let i=0;i<slot.density.length;i++){const v=1-Math.exp(-slot.density[i]*.7),index=i*4,base=v>.72?accent:foreground;
   data[index]=Math.round(base[0]*v);data[index+1]=Math.round(base[1]*v);data[index+2]=Math.round(base[2]*v);data[index+3]=Math.round(v*255);
  }
  slot.surface.putImageData(image,0,0);ctx.save();ctx.imageSmoothingEnabled=true;ctx.drawImage(slot.canvas,flameX,flameY,flameW,flameH);ctx.restore();
 }else{
  for(let y=0;y<FLAME_SIZE;y+=2)for(let x=0;x<FLAME_SIZE;x+=2){const v=slot.density[y*FLAME_SIZE+x];if(v>.08){ctx.globalAlpha=clamp(v*.12,0,.8);ctx.fillStyle=v>2.2?pal.accent:pal.fg;ctx.fillRect(flameX+x/FLAME_SIZE*flameW,flameY+y/FLAME_SIZE*flameH,Math.max(1,flameW/FLAME_SIZE*2),Math.max(1,flameH/FLAME_SIZE*2));}}
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('FRACTAL FLAME / ITERATED VARIATIONS',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`ITERATIONS ${slot.iteration.toLocaleString()} / HISTOGRAM ACCUMULATION`,mx+18*rc.s,my+39*rc.s);
}
