import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
type Figure={seed:number;variant:number;drift:number};
/** Seeded geoglyph grammar plotted through the phrase, completed on the drop. */
export function drawNazcaPlotter(rc:StyleRenderCtx):void {
 const phrase=Math.floor(rc.beat.bar/4),state=rc.memory(()=>({phrase:-1,figure:{seed:0,variant:0,drift:0} as Figure,wasDrop:false}));
 if(state.phrase!==phrase){state.phrase=phrase;state.figure={seed:rc.seedOffset+phrase*97,variant:Math.floor(hash2(phrase,1,rc.seedOffset)*3),drift:0};}
 const dropped=rc.beat.isDrop&&!state.wasDrop;if(dropped)state.figure.drift+=(hash2(phrase,9,state.figure.seed)-.5)*.08;if(rc.isPlaying&&!rc.reducedMotion){state.figure.drift+=rc.dtScale*(rc.motion.movement*.00012+rc.motion.mid*.003+rc.motion.high*.004+rc.motion.flux*.002);}state.wasDrop=rc.beat.isDrop;
 const portrait=rc.composition?.profile.layout==='portrait',frame=rc.composition?.frame,cx=frame?.focalX??rc.mx+rc.w*.5,cy=frame?.focalY??rc.my+rc.h*.5,scale=Math.min(frame?.width??rc.w,frame?.height??rc.h)*(portrait?.31:.38)*rc.vectorScale*(.94+rc.motion.bass*.04+rc.motion.mid*.05+rc.motion.high*.03),seed=state.figure.seed,variant=state.figure.variant;
 const progress=((rc.beat.bar%4)+rc.beat.phase)/4,reveal=rc.beat.isDrop?1:Math.max(progress,rc.beat.build),count=Math.max(2,Math.floor(420*Math.min(1,reveal))),ctx=rc.ctx,rotate=state.figure.drift;
 const point=(x:number,y:number):[number,number]=>[cx+(x*Math.cos(rotate)-y*Math.sin(rotate))*scale,cy+(x*Math.sin(rotate)+y*Math.cos(rotate))*scale];
 const stroke=(kind:number,colour:string,width:number)=>{ctx.beginPath();for(let i=0;i<=count;i++){const u=i/420;let x=0,y=0;if(kind===0){const a=u*Math.PI*(9+variant*2)+hash2(seed,2,1)*.3,r=u*(.56+hash2(seed,3,1)*.12);x=Math.cos(a)*r;y=Math.sin(a)*r;}else if(kind===1||kind===2){const side=kind===1?-1:1,a=u*Math.PI*(2.5+variant)+hash2(seed,kind,7)*.2,r=.22+u*.48;x=side*r;y=Math.sin(a)*(.12+u*.2)+(u-.5)*.18;}else{const a=u*Math.PI*2,r=.1+.46*Math.sin(u*Math.PI);x=Math.cos(a*(2+variant))*r;y=Math.sin(a*(2+variant))*r*(portrait?1.35:.72);}const[px,py]=point(x,y);if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.strokeStyle=colour;ctx.lineWidth=width;ctx.stroke();};
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';stroke(0,rc.pal.fgHigh,Math.max(1.2,rc.s*1.8));stroke(1,rc.pal.fg,Math.max(1,rc.s*1.25));stroke(2,rc.pal.fg,Math.max(1,rc.s*1.25));stroke(3,rc.pal.accent,Math.max(.9,rc.s*1.1));ctx.restore();
}