import type { StyleRenderCtx } from './types';
import { hash2, project3D } from './types';
type Vec3=[number,number,number];
interface Tip {id:number;x:number;y:number;z:number;dx:number;dy:number;dz:number;age:number;branch:number;alive:boolean;}
interface Segment {a:Vec3;b:Vec3;depth:number;branch:number;}
export interface MyceliumState {seed:number;elapsed:number;accumulator:number;tips:Tip[];segments:Segment[];nextId:number;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function myceliumNutrient(x:number,y:number,z:number,t:number,seed:number):number{
 const a=Math.sin(x*4.2+z*3.1+t*.035+seed*.1),b=Math.cos(y*5.1-x*2.7-t*.027);
 const c=Math.sin(z*6.3+y*3.2+seed*.07),hot=Math.exp(-((x-.4)**2+(y+.25)**2+(z-.22)**2)*5);
 return a*.34+b*.28+c*.2+hot*.42;
}
function vectorField(x:number,y:number,z:number,t:number):Vec3{
 return [Math.sin(y*8+z*4+t*.12)+Math.cos(z*9-x*4),Math.sin(z*7+x*5)-Math.cos(x*8+y*3),Math.sin(x*6-y*5)+Math.cos(y*8+z*5)];
}
function normalize(v:Vec3):Vec3{const n=Math.max(.0001,Math.hypot(...v));return [v[0]/n,v[1]/n,v[2]/n];}
export function createMyceliumState(seed:number):MyceliumState{
 const tips:Tip[]=Array.from({length:5},(_,i)=>({id:i,x:(i-2)*.16,y:-.62,z:(hash2(i,1,seed)-.5)*.24,dx:(hash2(i,2,seed)-.5)*.5,dy:1,dz:(hash2(i,3,seed)-.5)*.5,age:0,branch:0,alive:true}));
 return {seed,elapsed:0,accumulator:0,tips,segments:[],nextId:5};
}
export function advanceMycelium(s:MyceliumState,dt:number,reduced=false,bass=0,mid=0,build=0):void{
 const factor=clamp(dt,0,8)*(reduced?.2:1);s.elapsed+=factor/60;s.accumulator+=factor/60;
 let steps=0;
 while(s.accumulator>=1/30&&steps<3){
  s.accumulator-=1/30;steps++;
  const newborn:Tip[]=[];
  for(const tip of s.tips){
   if(!tip.alive)continue;
   const field=vectorField(tip.x,tip.y,tip.z,s.elapsed),eps=.035;
   const gx=myceliumNutrient(tip.x+eps,tip.y,tip.z,s.elapsed,s.seed)-myceliumNutrient(tip.x-eps,tip.y,tip.z,s.elapsed,s.seed);
   const gy=myceliumNutrient(tip.x,tip.y+eps,tip.z,s.elapsed,s.seed)-myceliumNutrient(tip.x,tip.y-eps,tip.z,s.elapsed,s.seed);
   const gz=myceliumNutrient(tip.x,tip.y,tip.z+eps,s.elapsed,s.seed)-myceliumNutrient(tip.x,tip.y,tip.z-eps,s.elapsed,s.seed);
   const direction=normalize([tip.dx*.48+field[0]*(.18+bass*.12)+gx*(1.7+mid*.45),tip.dy*.48+field[1]*(.18+bass*.12)+gy*(1.7+mid*.45),tip.dz*.48+field[2]*(.18+bass*.12)+gz*(1.7+mid*.45)]);
   const length=.012,from:Vec3=[tip.x,tip.y,tip.z],to:Vec3=[tip.x+direction[0]*length,tip.y+direction[1]*length,tip.z+direction[2]*length];
   if(to.some(v=>Math.abs(v)>.88)){tip.alive=false;continue;}
   tip.x=to[0];tip.y=to[1];tip.z=to[2];tip.dx=direction[0];tip.dy=direction[1];tip.dz=direction[2];tip.age++;
   s.segments.push({a:from,b:to,depth:tip.age,branch:tip.branch});
   if(tip.age%19===0&&tip.branch<4&&s.tips.length+newborn.length<440&&hash2(tip.id,tip.age,s.seed)>.28-build*.12){
    const axis:Vec3=[direction[1],-direction[0],.3],sign=hash2(tip.id,tip.age+3,s.seed)>.5?1:-1;
    const turn=normalize([direction[0]+axis[0]*sign*.74,direction[1]+axis[1]*sign*.74,direction[2]+axis[2]*sign*.74]);
    newborn.push({id:s.nextId++,x:tip.x,y:tip.y,z:tip.z,dx:turn[0],dy:turn[1],dz:turn[2],age:0,branch:tip.branch+1,alive:true});
   }
   if(tip.age>170)tip.alive=false;
  }
  s.tips.push(...newborn);
  if(s.segments.length>3000)s.segments.splice(0,s.segments.length-3000);
  if(s.tips.length>440)s.tips=s.tips.filter(t=>t.alive).slice(-440);
 }
}
export function drawMyceliumVolume(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<MyceliumState>(()=>createMyceliumState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createMyceliumState(rc.seedOffset));
 advanceMycelium(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1),Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1),Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)));
 const portrait=rc.composition?.profile.layout==='portrait',rot=slot.elapsed*.055,c=Math.cos(rot),s=Math.sin(rot),scale=Math.min(w*(portrait?.7:.44),h*(portrait?.37:.39)),cx=mx+w*.5,cy=my+h*(portrait?.5:.52);
 const projected=slot.segments.map(seg=>{const p=(v:Vec3)=>project3D(v[0]*c-v[2]*s,v[1],v[0]*s+v[2]*c,.14,0,cx,cy,scale,3.4);return {a:p(seg.a),b:p(seg.b),depth:(seg.a[2]+seg.b[2])*.5,branch:seg.branch};}).sort((a,b)=>a.depth-b.depth);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(const seg of projected){const depth=clamp((seg.depth+1)*.5,0,1);ctx.globalAlpha=.18+depth*.48;ctx.strokeStyle=seg.branch===0?pal.fg:seg.branch>2?pal.accent:pal.fg;ctx.lineWidth=(.65+depth*1.25+seg.branch*.12)*rc.s;ctx.beginPath();ctx.moveTo(seg.a[0],seg.a[1]);ctx.lineTo(seg.b[0],seg.b[1]);ctx.stroke();}
 for(const tip of slot.tips){if(!tip.alive)continue;const p=project3D(tip.x*c-tip.z*s,tip.y,tip.x*s+tip.z*c,.14,0,cx,cy,scale,3.4);ctx.globalAlpha=.86;ctx.fillStyle=pal.accent;ctx.beginPath();ctx.arc(p[0],p[1],1.5*rc.s,0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('MYCELIUM VOLUME / AGENT GROWTH',mx+18*rc.s,my+24*rc.s);
 ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText(`${slot.segments.length.toLocaleString()} HYPHAE  /  ${slot.tips.filter(t=>t.alive).length} ACTIVE TIPS`,mx+18*rc.s,my+39*rc.s);ctx.textAlign='right';ctx.fillText('NUTRIENT CHEMOTAXIS / 3D FIELD',mx+w-18*rc.s,my+24*rc.s);ctx.restore();
}
