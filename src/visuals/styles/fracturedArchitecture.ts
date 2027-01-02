import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
interface Tile {id:number;x:number;y:number;size:number;angle:number;depth:number;seed:number;}
export interface FractureState {seed:number;elapsed:number;tiles:Tile[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createFractureState(seed:number):FractureState{
 const tiles=Array.from({length:256},(_,id)=>({id,x:(id%16)/15-.5,y:Math.floor(id/16)/15-.5,size:.048+hash2(id,1,seed)*.018,angle:hash2(id,2,seed)*Math.PI*2,depth:hash2(id,3,seed),seed:hash2(id,4,seed)}));
 return {seed,elapsed:0,tiles};
}
export function advanceFracture(s:FractureState,dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawFracturedArchitecture(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<FractureState>(()=>createFractureState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createFractureState(rc.seedOffset));advanceFracture(slot,rc.dtScale,rc.reducedMotion);
 const burst=(Math.sin(slot.elapsed*.16)+1)*.5,rot=slot.elapsed*.09,scale=Math.min(w*.46,h*.42),cx=mx+w*.5,cy=my+h*.52;
 const polygons=slot.tiles.map(tile=>{
  const sep=(tile.seed-.35)*burst*.19,points=[];
  for(const k of [0,1,2,3]){const a=tile.angle+Math.PI*.5*k,r=tile.size+(k%2)*.004;const x=tile.x+Math.cos(a)*r+Math.sign(tile.x||1)*sep,y=tile.y+Math.sin(a)*r+Math.sign(tile.y||1)*sep;
   points.push(project3D(x,y,tile.depth*.18+sep,.18,rot,cx,cy,scale,3.8));}
  return {tile,points,depth:tile.depth};
 }).sort((a,b)=>a.depth-b.depth);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const poly of polygons){ctx.beginPath();poly.points.forEach((p,i)=>{if(i===0)ctx.moveTo(p[0],p[1]);else ctx.lineTo(p[0],p[1]);});ctx.closePath();
  ctx.globalAlpha=.16+poly.depth*.46;ctx.fillStyle=poly.tile.id%13===0?pal.accent:pal.fg;ctx.fill();ctx.globalAlpha=.34;ctx.strokeStyle=pal.fg;ctx.lineWidth=.55*rc.s;ctx.stroke();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('FRACTURED ARCHITECTURE / VORONOI CUT',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('256 CELLS / FRACTURE FRONT / CONTROLLED SEPARATION',mx+18*rc.s,my+39*rc.s);ctx.restore();
}
