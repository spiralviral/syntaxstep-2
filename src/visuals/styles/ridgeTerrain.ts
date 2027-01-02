import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
type RidgeRow={values:Float32Array;red:boolean};type RidgeState={rows:RidgeRow[];offset:number;wasDrop:boolean;serial:number};
/** Tempo-scrolled mountain ink. A spawned ridge profile never mutates while visible. */
export function drawShanShuiRidgePlot(rc:StyleRenderCtx):void {
 const portrait=rc.composition?.profile.layout==='portrait',count=portrait?42:64,samples=80,state=rc.memory<RidgeState>(()=>({rows:[],offset:0,wasDrop:false,serial:0}));
 const makeRow=(red:boolean):RidgeRow=>{const id=state.serial++,values=new Float32Array(samples+1),peaks=2+Math.floor(hash2(id,1,rc.seedOffset)*4),bass=rc.motion.bass*.42;for(let i=0;i<=samples;i++){const x=i/samples;let height=0;for(let p=0;p<peaks;p++){const centre=.08+hash2(id,p+2,rc.seedOffset)*.84,width=.025+hash2(id,p+8,rc.seedOffset)*.11,amp=.08+hash2(id,p+14,rc.seedOffset)*.28+bass,d=(x-centre)/width;height+=amp*Math.exp(-d*d*1.7);}values[i]=Math.min(.72,height);}return{values,red};};
 if(!state.rows.length)for(let i=0;i<count;i++)state.rows.push(makeRow(false));const drop=rc.beat.isDrop&&!state.wasDrop;
 if(rc.isPlaying&&!rc.reducedMotion){if(rc.beat.newBeat){state.rows.shift();state.rows.push(makeRow(drop));state.offset=0;}else state.offset=rc.beat.phase;}
 if(drop&&state.rows.length)state.rows[state.rows.length-1].red=true;state.wasDrop=rc.beat.isDrop;
 const frame=rc.composition?.frame,mx=frame?.x??rc.mx,my=frame?.y??rc.my,w=frame?.width??rc.w,h=frame?.height??rc.h,gap=h*(portrait?.022:.018),base=my+h*(portrait?.19:.14),xs=mx+w*.035,span=w*.93,amp=gap*(portrait?6.2:7.8),ctx=rc.ctx;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();for(let r=0;r<state.rows.length;r++){const row=state.rows[r],y=base+(r-state.offset)*gap,path=new Path2D();path.moveTo(xs,y+gap*.45);for(let i=0;i<=samples;i++)path.lineTo(xs+i/samples*span,y-row.values[i]*amp);path.lineTo(xs+span,y+gap*.45);path.closePath();ctx.fillStyle=rc.pal.bg;ctx.fill(path);ctx.strokeStyle=row.red?rc.pal.accent:rc.pal.fg;ctx.lineWidth=Math.max(1,rc.s*(r>state.rows.length-5?1.8:1.05));ctx.stroke(path);}
 if(drop){const radius=Math.min(w,h)*(portrait?.045:.065);ctx.fillStyle=rc.pal.accent;ctx.beginPath();ctx.arc(mx+w*.5,my+h*(portrait?.11:.09),radius,0,Math.PI*2);ctx.fill();}ctx.restore();
}