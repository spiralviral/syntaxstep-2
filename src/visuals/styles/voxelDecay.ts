import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type Vec3=[number,number,number];
export const VOXEL_SIZE=17;
export interface VoxelState {seed:number;elapsed:number;tick:number;cells:Uint8Array;}
interface VoxelFace {points:Vec3[];depth:number;shade:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const index=(x:number,y:number,z:number)=>(z*VOXEL_SIZE+y)*VOXEL_SIZE+x;
export function createVoxelState(seed:number):VoxelState{
 const cells=new Uint8Array(VOXEL_SIZE**3);
 for(let z=1;z<VOXEL_SIZE-1;z++)for(let y=1;y<VOXEL_SIZE-1;y++)for(let x=1;x<VOXEL_SIZE-1;x++){
  const r=Math.hypot(x-8,y-8,z-8),cut=hash2(x+y*19,z,seed);
  if(r<7.7&&cut>.035)cells[index(x,y,z)]=1;
 }
 return {seed,elapsed:0,tick:0,cells};
}
function exposed(s:VoxelState,x:number,y:number,z:number):boolean{
 const n=VOXEL_SIZE,c=s.cells;
 return x===0||y===0||z===0||x===n-1||y===n-1||z===n-1||c[index(x-1,y,z)]===0||c[index(x+1,y,z)]===0||c[index(x,y-1,z)]===0||c[index(x,y+1,z)]===0||c[index(x,y,z-1)]===0||c[index(x,y,z+1)]===0;
}
export function erodeVoxelState(s:VoxelState,amount=1):void{
 s.tick+=amount;
 for(let z=1;z<VOXEL_SIZE-1;z++)for(let y=1;y<VOXEL_SIZE-1;y++)for(let x=1;x<VOXEL_SIZE-1;x++){
  const i=index(x,y,z);if(!s.cells[i]||!exposed(s,x,y,z))continue;
  const wave=Math.sin(s.elapsed*.42+x*.21+y*.18-z*.24)*.5+.5;
  if(hash2(x+y*23,z,s.seed+Math.floor(s.tick/5))*wave>.82)s.cells[i]=0;
 }
}
export function advanceVoxelDecay(s:VoxelState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;
 if(s.tick<260)erodeVoxelState(s,Math.max(.3,factor*.55));
}
const FACES:ReadonlyArray<{n:Vec3;v:Vec3[]}>= [
 {n:[1,0,0],v:[[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5],[.5,-.5,.5]]},
 {n:[-1,0,0],v:[[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5],[-.5,-.5,-.5]]},
 {n:[0,1,0],v:[[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]]},
 {n:[0,-1,0],v:[[-.5,-.5,.5],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5]]},
 {n:[0,0,1],v:[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]},
 {n:[0,0,-1],v:[[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]},
];
export function drawVoxelDecay(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<VoxelState>(()=>createVoxelState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createVoxelState(rc.seedOffset));advanceVoxelDecay(slot,rc.dtScale,rc.reducedMotion);
 const rot=slot.elapsed*.12,scale=Math.min(w*.36,h*.32),cx=mx+w*.5,cy=my+h*.53,faces:VoxelFace[]=[];
 for(let z=1;z<VOXEL_SIZE-1;z++)for(let y=1;y<VOXEL_SIZE-1;y++)for(let x=1;x<VOXEL_SIZE-1;x++){
  if(!slot.cells[index(x,y,z)])continue;
  for(const face of FACES){
   const nx=x+face.n[0],ny=y+face.n[1],nz=z+face.n[2];if(slot.cells[index(nx,ny,nz)]!==0)continue;
   const points=face.v.map(v=>[x+v[0]-8,y+v[1]-8,z+v[2]-8] as Vec3);
   const transformed=points.map(v=>project3D(v[0]*Math.cos(rot)-v[2]*Math.sin(rot),v[1],v[0]*Math.sin(rot)+v[2]*Math.cos(rot),.19,0,cx,cy,scale,3.7));
   faces.push({points:transformed.map(p=>[p[0],p[1],p[2]]),depth:transformed.reduce((a,p)=>a+p[2],0)/4,shade:.25+Math.max(0,face.n[0]*.4+face.n[1]*.62+face.n[2]*.7)*.65});
  }
 }
 faces.sort((a,b)=>a.depth-b.depth);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const face of faces){ctx.beginPath();ctx.moveTo(face.points[0][0],face.points[0][1]);for(let i=1;i<4;i++)ctx.lineTo(face.points[i][0],face.points[i][1]);ctx.closePath();
  ctx.globalAlpha=.22+face.shade*.58;ctx.fillStyle=face.shade>.73?pal.accent:pal.fg;ctx.fill();ctx.globalAlpha=.3;ctx.strokeStyle=pal.fg;ctx.lineWidth=.45*rc.s;ctx.stroke();
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('VOXEL DECAY / SURFACE EROSION',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.cells.reduce((a,b)=>a+b,0).toLocaleString()} VOXELS / ${slot.tick.toFixed(0)} EROSION STEPS`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
