import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const RD_SIZE=88;
export interface ReactionState {seed:number;elapsed:number;u:Float32Array;v:Float32Array;nextU:Float32Array;nextV:Float32Array;steps:number;}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function createReactionState(seed:number):ReactionState{
 const n=RD_SIZE*RD_SIZE,u=new Float32Array(n).fill(1),v=new Float32Array(n),nextU=new Float32Array(n),nextV=new Float32Array(n);
 for(let y=0;y<RD_SIZE;y++)for(let x=0;x<RD_SIZE;x++){const dx=x/RD_SIZE-.5,dy=y/RD_SIZE-.5,r=Math.hypot(dx,dy);if(r<.09||hash2(x,y,seed)>.992){const i=y*RD_SIZE+x;u[i]=.5;v[i]=.25+hash2(x,y+11,seed)*.12;}}
 return {seed,elapsed:0,u,v,nextU,nextV,steps:0};
}
export function reactionStep(s:ReactionState):void{
 const n=RD_SIZE,feed=.0367+.001*Math.sin(s.elapsed*.07),kill=.0649,du=.16,dv=.08;
 for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
  const i=y*n+x,U=s.u[i],V=s.v[i],lapU=s.u[i-1]+s.u[i+1]+s.u[i-n]+s.u[i+n]-4*U,lapV=s.v[i-1]+s.v[i+1]+s.v[i-n]+s.v[i+n]-4*V,uvv=U*V*V;
  s.nextU[i]=clamp(U+du*lapU-uvv+feed*(1-U),0,1);
  s.nextV[i]=clamp(V+dv*lapV+uvv-(kill+feed)*V,0,1);
 }
 const u=s.u;s.u=s.nextU;s.nextU=u;const v=s.v;s.v=s.nextV;s.nextV=v;s.steps++;
}
export function advanceReaction(s:ReactionState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;for(let i=0;i<Math.min(3,Math.floor(factor));i++)reactionStep(s);
}
export function drawCellularMetamorphosis(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<ReactionState>(()=>createReactionState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createReactionState(rc.seedOffset));advanceReaction(slot,rc.dtScale,rc.reducedMotion);
 const cellW=w/RD_SIZE,cellH=h/RD_SIZE;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let y=1;y<RD_SIZE-1;y++)for(let x=1;x<RD_SIZE-1;x++){const i=y*RD_SIZE+x,v=slot.v[i];if(v<.035)continue;ctx.globalAlpha=.18+v*.72;ctx.fillStyle=v>.38?pal.accent:pal.fg;ctx.fillRect(mx+x*cellW,my+y*cellH,cellW+.3,cellH+.3);}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('CELLULAR METAMORPHOSIS / REACTION-DIFFUSION',mx+17*rc.s,my+23*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`GRAY-SCOTT / FEED ${(.0367+.001*Math.sin(slot.elapsed*.07)).toFixed(4)} / KILL 0.0649 / ${slot.steps} STEPS`,mx+17*rc.s,my+38*rc.s);ctx.restore();
}
