import type { StyleRenderCtx } from './types';
import { project3D } from './types';
type V=[number,number,number];
export interface OrigamiState {elapsed:number;fold:number;cols:number;rows:number;}
export function advanceOrigami(s:OrigamiState,dt:number,reduced=false):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1);s.fold=(Math.sin(s.elapsed*.21)+1)*.5;}
function foldedPoint(x:number,y:number,fold:number,parity:number):V{
 const crease=(Math.floor(x*12)+Math.floor(y*12))%2===0?1:-1,angle=fold*1.18*crease*parity;
 const localY=y*Math.cos(angle),z=y*Math.sin(angle);
 return [x-.5,localY-.5,z*.58];
}
export function drawOrigamiMetamaterials(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<OrigamiState>(()=>({elapsed:0,fold:0,cols:12,rows:12}));advanceOrigami(slot,rc.dtScale,rc.reducedMotion);
 const scale=Math.min(w*.47,h*.39),cx=mx+w*.5,cy=my+h*.53,rot=slot.elapsed*.065;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let row=0;row<slot.rows;row++)for(let col=0;col<slot.cols;col++){
  const x0=col/slot.cols,x1=(col+1)/slot.cols,y0=row/slot.rows,y1=(row+1)/slot.rows,parity=(row+col)%2===0?1:-1;
  const corners=[foldedPoint(x0,y0,slot.fold,parity),foldedPoint(x1,y0,slot.fold,parity),foldedPoint(x1,y1,slot.fold,parity),foldedPoint(x0,y1,slot.fold,parity)];
  const p=corners.map(v=>project3D(v[0],v[1],v[2],.16,rot,cx,cy,scale,3.7));
  ctx.beginPath();p.forEach((v,i)=>{if(i===0)ctx.moveTo(v[0],v[1]);else ctx.lineTo(v[0],v[1]);});ctx.closePath();
  ctx.globalAlpha=.12+Math.abs(Math.sin((row+col)*.34+slot.elapsed*.17))*.2;ctx.fillStyle=parity>0?pal.fg:pal.accent;ctx.fill();
  ctx.globalAlpha=.4;ctx.strokeStyle=pal.fg;ctx.lineWidth=.6*rc.s;ctx.stroke();
  const mxp=(p[0][0]+p[2][0])*.5,myp=(p[0][1]+p[2][1])*.5;
  ctx.globalAlpha=.46;ctx.strokeStyle=pal.accent;ctx.beginPath();ctx.moveTo(mxp,myp);ctx.lineTo((p[1][0]+p[3][0])*.5,(p[1][1]+p[3][1])*.5);ctx.stroke();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('ORIGAMI METAMATERIALS / HINGE LATTICE',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`144 PANELS / FOLD ANGLE ${Math.round(slot.fold*100)}% / MOUNTAIN-VALLEY CREASES`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
