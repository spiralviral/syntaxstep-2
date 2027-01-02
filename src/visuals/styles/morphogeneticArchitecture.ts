import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type V=[number,number,number];
interface Tip {id:number;pos:V;dir:V;depth:number;phase:number;}
interface Segment {a:V;b:V;depth:number;phase:number;}
export interface MorphogeneticState {seed:number;elapsed:number;clock:number;tips:Tip[];segments:Segment[];nextId:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function normalize(v:V):V{const n=Math.max(.0001,Math.hypot(...v));return [v[0]/n,v[1]/n,v[2]/n];}
export function createMorphogeneticState(seed:number):MorphogeneticState{
 return {seed,elapsed:0,clock:0,tips:[{id:0,pos:[0,-.46,0],dir:[0,1,0],depth:0,phase:hash2(0,1,seed)}],segments:[],nextId:1};
}
export function morphogeneticStep(s:MorphogeneticState):void{
 const next:Tip[]=[];
 for(const tip of s.tips){const [x,y,z]=tip.pos,phase=s.elapsed+tip.phase,branch=tip.depth<6?2:1;
  for(let i=0;i<branch;i++){const sign=i===0?1:-1,angle=(hash2(tip.id,s.nextId+i,s.seed)-.5)*.65+sign*.48,dir=normalize([tip.dir[0]*.72+Math.sin(phase+angle)*.28,tip.dir[1]*.78+.25,tip.dir[2]*.72+Math.cos(phase+angle)*.28]),length=.055*Math.pow(.84,tip.depth),end:V=[x+dir[0]*length,y+dir[1]*length,z+dir[2]*length];
   if(end.some(v=>Math.abs(v)>.92))continue;s.segments.push({a:[x,y,z],b:end,depth:tip.depth,phase:tip.phase});next.push({id:s.nextId++,pos:end,dir,depth:tip.depth+1,phase:hash2(s.nextId,2,s.seed)*Math.PI*2});
  }
 }
 s.tips=next.slice(0,180);if(s.segments.length>1100)s.segments=s.segments.slice(-1100);
}
export function advanceMorphogenetic(s:MorphogeneticState,dt:number,reduced=false):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.clock+=factor;if(s.clock>=12&&s.segments.length<1000){morphogeneticStep(s);s.clock=0;}
}
export function drawMorphogeneticArchitecture(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MorphogeneticState>(()=>createMorphogeneticState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createMorphogeneticState(rc.seedOffset));advanceMorphogenetic(slot,rc.dtScale,rc.reducedMotion);
 const scale=Math.min(w*.43,h*.38),cx=mx+w*.5,cy=my+h*.54,rot=slot.elapsed*.035;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const projected=slot.segments.map(seg=>({seg,a:project3D(seg.a[0],seg.a[1],seg.a[2],.13,rot,cx,cy,scale,3.5),b:project3D(seg.b[0],seg.b[1],seg.b[2],.13,rot,cx,cy,scale,3.5)})).sort((a,b)=>a.a[2]-b.a[2]);
 for(const {seg,a,b} of projected){ctx.globalAlpha=.2+Math.min(.55,seg.depth*.065);ctx.strokeStyle=seg.depth>3?pal.accent:pal.fg;ctx.lineWidth=(1.7-seg.depth*.11)*rc.s;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
 for(const tip of slot.tips){const p=project3D(tip.pos[0],tip.pos[1],tip.pos[2],.13,rot,cx,cy,scale,3.5);ctx.globalAlpha=.9;ctx.fillStyle=pal.accent;ctx.beginPath();ctx.arc(p[0],p[1],1.8*rc.s,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MORPHOGENETIC ARCHITECTURE / L-SYSTEM',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.segments.length} STRUCTURAL SEGMENTS / ${slot.tips.length} GROWTH TIPS / SHAPE GRAMMAR`,mx+18*rc.s,my+39*rc.s);ctx.restore();
}
