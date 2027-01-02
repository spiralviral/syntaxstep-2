import type { StyleRenderCtx } from './types';
import { project3D } from './types';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export interface TerrainState {seed:number;elapsed:number;resolution:number;}
export function terrainHeight(x:number,y:number,t:number,seed:number):number{
 const a=Math.sin(x*7.4+Math.sin(y*4.1+t*.12+seed*.01)*.9);
 const b=Math.cos(y*8.6-x*3.2-t*.09);
 const ridge=1-Math.abs(Math.sin(x*15+y*12+Math.sin(t*.1)*.6));
 const basin=Math.exp(-((x-.23)**2+(y-.68)**2)*11);
 return a*.13+b*.1+ridge*.14+basin*.12-.12;
}
export function advanceTerrain(s:TerrainState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawDataTopographies(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<TerrainState>(()=>({seed:rc.seedOffset,elapsed:0,resolution:32}));
 if(slot.seed!==rc.seedOffset){slot.seed=rc.seedOffset;slot.elapsed=0;}advanceTerrain(slot,rc.dtScale,rc.reducedMotion);
 const n=slot.resolution,cx=mx+w*.5,cy=my+h*.56,scale=Math.min(w*.45,h*.37),rot=slot.elapsed*.075;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const cells:Array<{p:number[][];depth:number;height:number}>=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/(n-1)-.5,v=y/(n-1)-.5,z=terrainHeight(u,v,slot.elapsed,slot.seed),corners=[[u,v,z],[u+1/(n-1),v,z],[u+1/(n-1),v+1/(n-1),z],[u,v+1/(n-1),z]];
  const p=corners.map(q=>project3D(q[0],q[1],q[2],.3,rot,cx,cy,scale,3.8));cells.push({p,depth:p.reduce((a,q)=>a+q[2],0)/4,height:z});}
 cells.sort((a,b)=>a.depth-b.depth);
 for(const cell of cells){ctx.beginPath();cell.p.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);});ctx.closePath();
  ctx.globalAlpha=.18+clamp((cell.height+.3)*.56,0,.55);ctx.fillStyle=cell.height>.12?pal.accent:pal.fg;ctx.fill();
  ctx.globalAlpha=.16;ctx.strokeStyle=pal.fg;ctx.lineWidth=.45*rc.s;ctx.stroke();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('DATA TOPOGRAPHIES / SCALAR TERRAIN',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`32×32 HEIGHT FIELD / ISO-CONTOUR MESH / FIELD ${slot.elapsed.toFixed(1)}`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
