import type { StyleRenderCtx } from './types';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
interface Blob {x:number;y:number:never;z:number;phase:number;radius:number;}
export interface LiquidState {seed:number;elapsed:number;blobs:Array<{x:number;y:number;phase:number;radius:number}>;}
export function createLiquidState(seed:number):LiquidState{
 return {seed,elapsed:0,blobs:Array.from({length:6},(_,i)=>({x:.5+Math.cos(i/6*Math.PI*2)*.24,y:.5+Math.sin(i/6*Math.PI*2)*.2,phase:i*1.7,radius:.12+(i%3)*.018}))};
}
export function liquidPotential(x:number,y:number,t:number,s:LiquidState):number{
 let sum=0;
 for(const b of s.blobs){const cx=b.x+Math.sin(t*.31+b.phase)*.055,cy=b.y+Math.cos(t*.27+b.phase*.8)*.045,dx=x-cx,dy=y-cy;sum+=Math.exp(-(dx*dx+dy*dy)/(b.radius*b.radius));}
 const ripple=Math.sin(x*23+Math.sin(y*11+t*.4)*1.6)*Math.cos(y*18-x*4-t*.22);
 return sum*.19+ripple*.025;
}
export function advanceLiquid(s:LiquidState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
function edgePoint(x:number,y:number,edge:number,values:number[],level:number):[number,number]{
 const pairs=[[0,1],[1,2],[2,3],[3,0]],coords=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]],a=pairs[edge][0],b=pairs[edge][1],d=values[b]-values[a],t=Math.abs(d)<1e-6?.5:clamp((level-values[a])/d,0,1);
 return [coords[a][0]+(coords[b][0]-coords[a][0])*t,coords[a][1]+(coords[b][1]-coords[a][1])*t];
}
export function drawLiquidMetallurgy(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<LiquidState>(()=>createLiquidState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createLiquidState(rc.seedOffset));advanceLiquid(slot,rc.dtScale,rc.reducedMotion);
 const n=52,levels=[.12,.2,.29,.38,.48,.58,.7],values=new Float32Array((n+1)*(n+1));
 for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)values[y*(n+1)+x]=liquidPotential(x/n,y/n,slot.elapsed,slot);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let l=0;l<levels.length;l++){const level=levels[l];ctx.beginPath();
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const v=[values[y*(n+1)+x],values[y*(n+1)+x+1],values[(y+1)*(n+1)+x+1],values[(y+1)*(n+1)+x]],cross:number[]=[];
   for(let e=0;e<4;e++){const next=(e+1)%4;if((v[e]>=level)!==(v[next]>=level))cross.push(e);}
   const draw=(a:number,b:number)=>{const p=edgePoint(x,y,a,v,level),q=edgePoint(x,y,b,v,level);ctx.moveTo(mx+p[0]/n*w,my+p[1]/n*h);ctx.lineTo(mx+q[0]/n*w,my+q[1]/n*h);};
   if(cross.length===2)draw(cross[0],cross[1]);else if(cross.length===4){draw(0,1);draw(2,3);}
  }
  ctx.strokeStyle=l===3?pal.accent:pal.fg;ctx.globalAlpha=.18+l*.075;ctx.lineWidth=(l===3?1.35:.65)*rc.s;ctx.stroke();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('LIQUID METALLURGY / IMPLICIT SURFACE',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('METABALL MERGING / ISO-CONTOUR TOPOLOGY / SURFACE TENSION',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
