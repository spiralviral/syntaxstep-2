import type { StyleRenderCtx } from './types';
interface SchlierenState {seed:number;elapsed:number;surface:HTMLCanvasElement|null;surfaceCtx:CanvasRenderingContext2D|null;}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function paletteRgb(color:string):[number,number,number]{const m=/^#?([\da-f]{6})$/i.exec(color);if(!m)return [0,0,0];const n=Number.parseInt(m[1],16);return [(n>>16)&255,(n>>8)&255,n&255];}
export function schlierenPotential(x:number,y:number,t:number,seed:number):number {
 const q=t*.22+seed*.13,a=Math.sin(x*5.1+Math.sin(y*3.7+q)*1.24),b=Math.cos(y*6.8-Math.sin(x*4.4-q*.7)*1.15);
 return a*.42+b*.34+Math.sin((x+y)*11.2+q*.63+Math.cos(x*7-y*3)*.48)*.14+Math.cos(Math.hypot(x-.48,y-.52)*15-q*.5)*.1;
}
export function schlierenIntensity(x:number,y:number,t:number,seed:number):number {
 const e=.006,dx=schlierenPotential(x+e,y,t,seed)-schlierenPotential(x-e,y,t,seed),dy=schlierenPotential(x,y+e,t,seed)-schlierenPotential(x,y-e,t,seed);
 return clamp(.46+(dx*.78-dy*.42)*2.1+Math.hypot(dx,dy)*.75,0,1);
}
function createState(seed:number):SchlierenState {
 let surface:HTMLCanvasElement|null=null,surfaceCtx:CanvasRenderingContext2D|null=null;
 if(typeof document!=='undefined'){surface=document.createElement('canvas');surface.width=224;surface.height=224;surfaceCtx=surface.getContext('2d');}
 return {seed,elapsed:0,surface,surfaceCtx};
}
export function drawSchlieren(rc:StyleRenderCtx):void {
 const {ctx,mx,my,w,h,pal}=rc,slot=rc.memory<SchlierenState>(()=>createState(rc.seedOffset));
 if(slot.seed!==rc.seedOffset)Object.assign(slot,createState(rc.seedOffset));slot.elapsed+=Math.max(0,Math.min(8,rc.dtScale))/60*(rc.reducedMotion?.2:1)*(1+Math.max(0,Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1))*.24);
 if(slot.surfaceCtx&&slot.surface){const image=slot.surfaceCtx.createImageData(224,224),d=image.data,bg=paletteRgb(pal.bg),fg=paletteRgb(pal.fg),accent=paletteRgb(pal.accent);
  for(let y=0;y<224;y++)for(let x=0;x<224;x++){const v=schlierenIntensity(x/223,y/223,slot.elapsed,slot.seed),grain=(Math.sin(x*12.9898+y*78.233+slot.elapsed*7.1)*.5+.5)*.016,intensity=clamp(.12+v*.82+grain,0,1),i=(y*224+x)*4,red=v>.84+Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0))*.04,base=red?accent:fg;d[i]=Math.round(bg[0]+(base[0]-bg[0])*intensity);d[i+1]=Math.round(bg[1]+(base[1]-bg[1])*intensity);d[i+2]=Math.round(bg[2]+(base[2]-bg[2])*intensity);d[i+3]=255;}
  slot.surfaceCtx.putImageData(image,0,0);ctx.save();ctx.imageSmoothingEnabled=true;ctx.drawImage(slot.surface,mx,my,w,h);ctx.restore();
 }else{ctx.save();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);for(let row=0;row<84;row++){ctx.beginPath();for(let col=0;col<=80;col++){const x=col/80,v=schlierenIntensity(x,row/83,slot.elapsed,slot.seed),y=my+h*row/83+(v-.5)*h*.035;if(col===0)ctx.moveTo(mx+x*w,y);else ctx.lineTo(mx+x*w,y);}ctx.strokeStyle=pal.fg;ctx.globalAlpha=.14;ctx.stroke();}ctx.restore();}
 const portrait=rc.composition?.profile.layout==='portrait';
 ctx.save();ctx.strokeStyle=pal.fg;ctx.globalAlpha=.32;ctx.lineWidth=.8*rc.s;
 for(let line=0;line<(portrait?24:18);line++){ctx.beginPath();for(let step=0;step<=60;step++){const y=step/60,nx=.08+line*.049,px=mx+w*nx+schlierenPotential(nx,y,slot.elapsed,slot.seed)*w*.026,py=my+y*h;if(step===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.stroke();}
 ctx.fillStyle=pal.fg;ctx.globalAlpha=.8;ctx.font=`600 ${10*rc.s}px monospace`;ctx.fillText('SCHLIEREN / DENSITY GRADIENT',mx+17*rc.s,my+23*rc.s);ctx.globalAlpha=.48;ctx.font=`${8*rc.s}px monospace`;ctx.fillText('SIDE-LIT REFRACTIVE FIELD / T = '+slot.elapsed.toFixed(2),mx+17*rc.s,my+38*rc.s);ctx.textAlign='right';ctx.fillText('OPTICAL FLOW / NO PARTICLE SPRITES',mx+w-17*rc.s,my+23*rc.s);ctx.restore();
}
