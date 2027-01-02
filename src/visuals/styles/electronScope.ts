import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
interface Grain {x:number;y:number;depth:number;size:number;}
export interface ElectronState {seed:number;elapsed:number;grains:Grain[];}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function electronSurfaceField(x:number,y:number,time:number,seed:number):number {
 const t=time*.16,broad=Math.sin(x*8.1+Math.sin(y*4.2+t)*.9)*Math.cos(y*7.3-t*.8);
 const fine=Math.sin(x*23+y*14+Math.sin(y*16+t)*.6),cell=Math.cos(Math.hypot(x-.46,y-.53)*29-t*1.7);
 return broad*.43+fine*.19+cell*.22+(hash2(Math.floor(x*420),Math.floor(y*420),seed)-.5)*.34;
}
export function createElectronScopeState(seed:number,count=5200):ElectronState {
 return {seed,elapsed:0,grains:Array.from({length:Math.max(400,Math.min(9000,count))},(_,i)=>({x:hash2(i,1,seed),y:hash2(i,2,seed),depth:hash2(i,3,seed),size:.35+hash2(i,5,seed)*.85}))};
}
export function advanceElectronScope(s:ElectronState,dt:number,reduced=false,high=0):void{s.elapsed+=Math.max(0,Math.min(8,dt))/60*(reduced?.2:1)*(1+high*.42);}
export function drawElectronScope(rc:StyleRenderCtx):void {
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<ElectronState>(()=>createElectronScopeState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createElectronScopeState(rc.seedOffset));advanceElectronScope(slot,rc.dtScale,rc.reducedMotion,Math.min(1,rc.motion.high*.65+rc.frame.highEnergy*.25+(rc.choreography?.transientDensity??0)*.1));
 const portrait=rc.composition?.profile.layout==='portrait',u=Math.max(.55,Math.min(1.2,rc.s)),scan=slot.elapsed*(.115+rc.motion.high*.055)%1,x0=mx+w*(portrait?.08:.055),y0=my+h*(portrait?.1:.13),fw=w*(portrait?.84:.89),fh=h*(portrait?.76:.73);
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 const vignette=ctx.createRadialGradient(mx+w*.5,my+h*.48,Math.min(w,h)*.06,mx+w*.5,my+h*.48,Math.max(w,h)*.72);vignette.addColorStop(0,pal.fg+'12');vignette.addColorStop(1,pal.bg);ctx.fillStyle=vignette;ctx.fillRect(mx,my,w,h);
 ctx.globalAlpha=.09;ctx.strokeStyle=pal.fg;for(let i=0;i<12;i++){const x=x0+fw*i/11;ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x,y0+fh);ctx.stroke();}
 for(const p of slot.grains){const v=electronSurfaceField(p.x,p.y,slot.elapsed,slot.seed),d=Math.abs(p.y-scan),refresh=Math.exp(-d*d*1900),intensity=clamp(.34+v*.29+p.depth*.18+refresh*.55,.04,1);
  ctx.globalAlpha=.19+intensity*.68;ctx.fillStyle=refresh>.45?pal.accent:pal.fg;ctx.beginPath();ctx.arc(x0+p.x*fw,y0+p.y*fh,p.size*u*(.6+intensity*.65),0,Math.PI*2);ctx.fill();}
 ctx.globalAlpha=.18;ctx.strokeStyle=pal.fg;ctx.lineWidth=.65*u;
 for(let row=0;row<34;row++){const y=y0+fh*row/33;ctx.beginPath();for(let col=0;col<=110;col++){const x=col/110,py=y-electronSurfaceField(x,row/33,slot.elapsed,slot.seed)*fh*.022;if(col===0)ctx.moveTo(x0+x*fw,py);else ctx.lineTo(x0+x*fw,py);}ctx.stroke();}
 const sy=y0+scan*fh;ctx.globalAlpha=.08;ctx.fillStyle=pal.accent;ctx.fillRect(x0,sy-9*u,fw,18*u);ctx.globalAlpha=.95;ctx.strokeStyle=pal.accent;ctx.lineWidth=1.15*u;ctx.beginPath();ctx.moveTo(x0,sy);ctx.lineTo(x0+fw,sy);ctx.stroke();
 const sx=x0+fw*.73,barY=y0+fh+21*u,barW=fw*.14;ctx.strokeStyle=pal.fg;ctx.globalAlpha=.75;ctx.beginPath();ctx.moveTo(sx,barY);ctx.lineTo(sx+barW,barY);ctx.moveTo(sx,barY-4*u);ctx.lineTo(sx,barY+4*u);ctx.moveTo(sx+barW,barY-4*u);ctx.lineTo(sx+barW,barY+4*u);ctx.stroke();
 ctx.fillStyle=pal.fg;ctx.globalAlpha=.86;ctx.font=`600 ${10*u}px monospace`;ctx.fillText('ELECTRON SCOPE / SURFACE SCAN',mx+18*u,my+23*u);ctx.globalAlpha=.47;ctx.font=`${8*u}px monospace`;ctx.fillText(`MAG 24000X / GRAIN ${slot.grains.length} / REFRESH ${Math.round(scan*100)}%`,mx+18*u,my+38*u);ctx.textAlign='right';ctx.fillText('SECTOR 04-B',mx+w-18*u,my+23*u);ctx.textAlign='left';ctx.fillText('500 NM',sx+barW+8*u,barY+3*u);ctx.restore();
}
