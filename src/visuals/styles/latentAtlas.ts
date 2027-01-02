import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
export interface AtlasPoint { id:number; cluster:number; x:number; y:number; z:number; vx:number; vy:number; vz:number; }
export interface AtlasState { seed:number; elapsed:number; points:AtlasPoint[]; }
const CENTERS=[[-.55,-.28,-.12],[-.13,.42,.2],[.36,.18,-.18],[.57,-.38,.16],[-.42,.48,.12],[.16,-.55,-.22]] as const;
const smooth=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t);};
export function createLatentAtlasState(seed:number,count=720):AtlasState {
 const points=Array.from({length:Math.max(1,Math.min(1600,count))},(_,id)=>{
  const cluster=id%6,a=hash2(id,1,seed)*Math.PI*2,r=Math.sqrt(hash2(id,2,seed))*.15,c=CENTERS[cluster];
  return {id,cluster,x:c[0]+Math.cos(a)*r,y:c[1]+Math.sin(a)*r,z:c[2]+(hash2(id,3,seed)-.5)*.18,vx:0,vy:0,vz:0};
 });
 return {seed,elapsed:0,points};
}
export function latentTarget(p:AtlasPoint,mode:number,seed:number):[number,number,number] {
 const a=hash2(p.id,11,seed)*Math.PI*2,b=Math.acos(2*hash2(p.id,12,seed)-1);
 if(mode===0){const c=CENTERS[p.cluster],r=Math.sqrt(hash2(p.id,13,seed))*.17;return [c[0]+Math.cos(a)*r,c[1]+Math.sin(a)*r,c[2]+(hash2(p.id,14,seed)-.5)*.2];}
 if(mode===1){const r=.48+hash2(p.id,15,seed)*.07;return [Math.sin(b)*Math.cos(a)*r,Math.cos(b)*r,Math.sin(b)*Math.sin(a)*r];}
 const cols=27,row=Math.floor(p.id/cols),col=p.id%cols;
 return [(col/(cols-1)-.5)*1.08,(row/Math.ceil(1600/cols)-.5)*.94,Math.sin(col*.51+row*.37)*.035];
}
export function advanceLatentAtlas(s:AtlasState,dt:number,reduced=false,bass=0,mid=0,build=0):void {
 const factor=Math.max(0,Math.min(8,dt))*(reduced?.2:1)*(1+bass*.16);s.elapsed+=factor/60;
 const duration=13*(1+build*.28),cycle=s.elapsed/duration,from=Math.floor(cycle)%3,to=(from+1)%3,t=smooth((cycle%1-(.67+build*.12))/(.33-build*.12));
 for(const p of s.points){const a=latentTarget(p,from,s.seed),b=latentTarget(p,to,s.seed),target=a.map((v,i)=>v+(b[i]-v)*t);
  p.vx=(p.vx+(target[0]-p.x)*(.055+mid*.018)*factor)*Math.pow(.89,factor);p.vy=(p.vy+(target[1]-p.y)*(.055+mid*.018)*factor)*Math.pow(.89,factor);p.vz=(p.vz+(target[2]-p.z)*(.055+mid*.018)*factor)*Math.pow(.89,factor);
  p.x+=p.vx*factor;p.y+=p.vy*factor;p.z+=p.vz*factor;
 }
}
export function drawLatentAtlas(rc:StyleRenderCtx):void {
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<AtlasState>(()=>createLatentAtlasState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset){const n=createLatentAtlasState(rc.seedOffset);Object.assign(slot,n);}
 advanceLatentAtlas(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1),Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)));const portrait=rc.composition?.profile.layout==='portrait',scale=Math.min(w*(portrait?.47:.43),h*(portrait?.3:.34)),cx=mx+w*.49,cy=my+h*.51,r=slot.elapsed*.095,co=Math.cos(r),si=Math.sin(r);
 const project=(p:AtlasPoint):[number,number,number]=>{const x=p.x*co-p.z*si,z=p.x*si+p.z*co,k=2.8/Math.max(1.6,2.8+z);return [cx+x*scale*k,cy-p.y*scale*k,z];};
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();
 const bg=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*.62);bg.addColorStop(0,pal.fg+'12');bg.addColorStop(1,pal.bg);ctx.fillStyle=bg;ctx.fillRect(mx,my,w,h);
 ctx.strokeStyle=pal.accent;ctx.globalAlpha=.19;ctx.lineWidth=.7*rc.s;
 for(let i=0;i<slot.points.length;i+=17){const p=slot.points[i],c=CENTERS[p.cluster],a=project(p),b=project({...p,x:c[0],y:c[1],z:c[2]});ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
 const sorted=slot.points.map(p=>({p,q:project(p)})).sort((a,b)=>a.q[2]-b.q[2]);
 for(const {p,q} of sorted){ctx.globalAlpha=.22+Math.max(0,Math.min(.62,(q[2]+.7)*.46));ctx.fillStyle=p.cluster===2||p.cluster===5?pal.accent:pal.fg;ctx.beginPath();ctx.arc(q[0],q[1],(.9+Math.max(0,(q[2]+.6)*.7))*rc.s,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.85;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('LATENT ATLAS / EMBEDDING FIELD',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`MORPH STATE 0${Math.floor(slot.elapsed/13)%3+1} / ${slot.points.length} VECTORS`,mx+18*rc.s,my+39*rc.s);ctx.textAlign='right';ctx.fillText(['CLUSTER SPACE','SPHERICAL EMBEDDING','LATTICE PROJECTION'][Math.floor(slot.elapsed/13)%3],mx+w-18*rc.s,my+24*rc.s);
 ctx.restore();
}
