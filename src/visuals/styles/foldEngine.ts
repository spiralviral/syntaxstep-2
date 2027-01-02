import type { StyleRenderCtx } from './types';
import { project3D } from './types';
type V=[number,number,number];
interface FoldPanel {level:number;index:number;hinge:number;phase:number;}
export interface FoldEngineState {elapsed:number;panels:FoldPanel[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createFoldEngineState():FoldEngineState{
 const panels:FoldPanel[]=[];for(let level=0;level<7;level++)for(let i=0;i<2**Math.min(level,6);i++)panels.push({level,index:i,hinge:(i%2?1:-1)*(Math.PI*.36),phase:i*.31+level*.47});
 return {elapsed:0,panels};
}
function rotateX(p:V,a:number):V{return [p[0],p[1]*Math.cos(a)-p[2]*Math.sin(a),p[1]*Math.sin(a)+p[2]*Math.cos(a)];}
export function advanceFoldEngine(s:FoldEngineState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawFoldEngine(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<FoldEngineState>(()=>createFoldEngineState());advanceFoldEngine(slot,rc.dtScale,rc.reducedMotion);
 const cx=mx+w*.5,cy=my+h*.52,scale=Math.min(w*.43,h*.4),cycle=slot.elapsed*.27;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const ordered=slot.panels.map(panel=>{
  const depth=panel.level/6,fold=Math.sin(cycle-panel.phase*.18)*.52+panel.hinge*.34;
  const radius=.12+depth*.82,rotation=panel.phase+cycle*.14;
  const points:V[]=[];
  for(const [x,y] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){
   const local=rotateX([x*radius,y*radius,0],fold),xx=Math.cos(rotation)*local[0]-Math.sin(rotation)*local[2],zz=Math.sin(rotation)*local[0]+Math.cos(rotation)*local[2];
   points.push([xx+(depth-.5)*.18,local[1],zz+depth*.78]);
  }
  const projected=points.map(p=>project3D(p[0],p[1],p[2],.18,cycle*.07,cx,cy,scale,3.7));
  return {projected,depth,level:panel.level};
 }).sort((a,b)=>a.depth-b.depth);
 for(const panel of ordered){ctx.beginPath();panel.projected.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);});ctx.closePath();
  ctx.globalAlpha=.1+panel.depth*.34;ctx.fillStyle=panel.level%3===0?pal.accent:pal.fg;ctx.fill();
  ctx.globalAlpha=.36+panel.depth*.22;ctx.strokeStyle=pal.fg;ctx.lineWidth=.55*rc.s;ctx.stroke();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('FOLD ENGINE / RECURSIVE ARCHITECTURE',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.5;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('HINGE GRAMMAR / 127 PANEL CELLS',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
