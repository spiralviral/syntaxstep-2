import type { StyleRenderCtx } from './types';
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function interferenceField(x:number,y:number,t:number):number{
 const a=Math.sin(x*24*Math.cos(t*.08)+y*5*Math.sin(t*.13));
 const b=Math.sin(x*22*Math.cos(t*.08+.13)-y*7*Math.sin(t*.11)+.7);
 const c=Math.sin((x+y)*8+t*.17);
 return a*b*.5+c*.12;
}
export function advanceInterference(s:{elapsed:number},dt:number,reduced=false):void{s.elapsed+=clamp(dt,0,8)/60*(reduced?.2:1);}
export function drawInterferenceLaboratory(rc:StyleRenderCtx):void{
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<{elapsed:number}>(()=>({elapsed:0}));advanceInterference(slot,rc.dtScale,rc.reducedMotion);
 const scale=Math.min(w,h),unit=rc.s;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);
 for(let family=0;family<3;family++){
  for(let line=0;line<58;line++){
   const offset=line/57,phase=family*2.094,alpha=.18+Math.abs(Math.sin(phase+offset*4+slot.elapsed*.11))*.23;
   ctx.beginPath();
   for(let step=0;step<=120;step++){
    const t=step/120,x=family===0?t:family===1?offset:t,y=family===0?offset:family===1?t:1-t;
    const wave=interferenceField(x,y,slot.elapsed+phase),shift=wave*scale*.028;
    const px=mx+x*w+(family===2?shift:0),py=my+y*h+(family===0?shift:family===1?-shift:0);
    if(step===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
   }
   ctx.globalAlpha=alpha;ctx.strokeStyle=family===1?pal.accent:pal.fg;ctx.lineWidth=(line%9===0?1.15:.55)*unit;ctx.stroke();
  }
 }
 ctx.globalAlpha=.86;ctx.fillStyle=pal.fg;ctx.font=`600 ${10*unit}px monospace`;ctx.fillText('INTERFERENCE LABORATORY / MOIRE FIELD',mx+18*unit,my+24*unit);
 ctx.globalAlpha=.48;ctx.font=`${8*unit}px monospace`;ctx.fillText('3 LINE FAMILIES / PHASE OVERLAP / BEAT ENVELOPES',mx+18*unit,my+39*unit);ctx.restore();
}
