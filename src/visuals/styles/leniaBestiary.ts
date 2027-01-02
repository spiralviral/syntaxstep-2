import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export const LENIA_SIZE=72;
export interface LeniaState {seed:number;elapsed:number;accumulator:number;grid:Float32Array;next:Float32Array;steps:number;}
const OFFSETS:Array<[number,number,number]>=[];for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){const r=Math.hypot(x,y);if(r>0&&r<=5)OFFSETS.push([x,y,Math.exp(-(((r-3.1)/1.45)**2))]);}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function createLeniaState(seed:number):LeniaState{
 const grid=new Float32Array(LENIA_SIZE*LENIA_SIZE),next=new Float32Array(grid.length);
 const centers=[[.28,.31],[.66,.38],[.49,.72]];
 for(let y=0;y<LENIA_SIZE;y++)for(let x=0;x<LENIA_SIZE;x++){
  const nx=x/LENIA_SIZE,ny=y/LENIA_SIZE;let value=0;
  centers.forEach(([cx,cy],i)=>{const dx=Math.min(Math.abs(nx-cx),1-Math.abs(nx-cx)),dy=Math.min(Math.abs(ny-cy),1-Math.abs(ny-cy)),r=Math.hypot(dx,dy);
   const ring=Math.exp(-(((r-(.105+hash2(i,1,seed)*.025))/.028)**2))*.78;
   const core=Math.exp(-((r/.055)**2))*.22;value=Math.max(value,ring+core);
  });
  grid[y*LENIA_SIZE+x]=clamp(value,0,1);
 }
 return {seed,elapsed:0,accumulator:0,grid,next,steps:0};
}
export function leniaStep(s:LeniaState,dt=1,bass=0,mid=0,build=0):void{
 const n=LENIA_SIZE;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let sum=0,weight=0;
  for(const [ox,oy,w] of OFFSETS){const xx=(x+ox+n)%n,yy=(y+oy+n)%n;sum+=s.grid[yy*n+xx]*w;weight+=w;}
  const u=sum/weight,mu=.16+bass*.018-build*.008,sigma=.035+mid*.009+build*.004,growth=2*Math.exp(-(((u-mu)/sigma)**2))-1,index=y*n+x;
  s.next[index]=clamp(s.grid[index]+growth*.025*dt,0,1);
 }
 const previous=s.grid;s.grid=s.next;s.next=previous;s.steps++;
}
export function advanceLenia(s:LeniaState,dt:number,reduced=false,bass=0,mid=0,build=0):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;
 s.accumulator+=factor;let ticks=0;while(s.accumulator>=1&&ticks<3){leniaStep(s,1,bass,mid,build);s.accumulator-=1;ticks++;}
}
export function drawLeniaBestiary(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<LeniaState>(()=>createLeniaState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createLeniaState(rc.seedOffset));advanceLenia(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1),Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)));
 const portrait=rc.composition?.profile.layout==='portrait',cellSize=Math.min(w,h)/LENIA_SIZE,cellW=portrait?cellSize:w/LENIA_SIZE,cellH=portrait?cellSize:h/LENIA_SIZE,offsetX=mx+(w-cellW*LENIA_SIZE)*.5,offsetY=my+(h-cellH*LENIA_SIZE)*.5;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let y=0;y<LENIA_SIZE;y++)for(let x=0;x<LENIA_SIZE;x++){
  const v=slot.grid[y*LENIA_SIZE+x];if(v<.035)continue;
  const red=clamp(v*.85,0,1),alpha=.17+v*.76;
  ctx.globalAlpha=alpha;ctx.fillStyle=red>.57?pal.accent:pal.fg;
  ctx.fillRect(offsetX+x*cellW,offsetY+y*cellH,cellW+.35,cellH+.35);
 }
 ctx.globalAlpha=.75;ctx.strokeStyle=pal.fg;ctx.lineWidth=.7*rc.s;
 for(let y=0;y<LENIA_SIZE;y+=12){ctx.beginPath();ctx.moveTo(offsetX,offsetY+y*cellH);ctx.lineTo(offsetX+cellW*LENIA_SIZE,offsetY+y*cellH);ctx.stroke();}
 ctx.fillStyle=pal.fg;ctx.globalAlpha=.86;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('LENIA BESTIARY / CONTINUOUS CA',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`KERNEL R=5  /  STEP ${slot.steps.toString().padStart(5,'0')}  /  WRAPPED BOUNDARY`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
