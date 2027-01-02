import type { StyleRenderCtx } from './types';
type Body={row:number;angle:number;velocity:number;fallen:boolean};
type PhysicsState={bodies:Body[];accumulator:number;wasDrop:boolean;dropAge:number;target:number};
/** Fixed-60Hz domino chain with a 300-body cap and four-bar reassembly. */
export function drawDominoPhysics(rc:StyleRenderCtx):void {
 const portrait=rc.composition?.profile.layout==='portrait',state=rc.memory<PhysicsState>(()=>({bodies:[],accumulator:0,wasDrop:false,dropAge:0,target:100})),cols=portrait?10:20;state.target=Math.max(state.target,Math.min(300,100+Math.round(rc.beat.build*150)));const desired=state.target;
 while(state.bodies.length<desired){const row=Math.floor(state.bodies.length/cols);state.bodies.push({row,angle:0,velocity:0,fallen:false});}
 if(rc.isPlaying&&!rc.reducedMotion){if(rc.beat.isDrop&&!state.wasDrop){state.dropAge=0;for(let row=0;row<(portrait?15:8);row++){const first=state.bodies.find(b=>b.row===row);if(first)first.velocity=.19+rc.motion.bass*.11;}}
  const spectralDrive=Math.min(1,rc.motion.bass*.26+rc.motion.low*.2+rc.motion.mid*.16+rc.motion.flux*.2+rc.motion.transient*.18);
  if(spectralDrive>.42){const index=Math.min(state.bodies.length-1,Math.floor((rc.motion.centroid*.55+rc.motion.stereo*.45)*state.bodies.length));const trigger=state.bodies[index];if(trigger&&!trigger.fallen&&trigger.angle<.2){trigger.velocity=Math.max(trigger.velocity,.12+spectralDrive*.12);trigger.fallen=true;}}
  state.accumulator+=Math.max(0,Math.min(8,rc.dtScale));while(state.accumulator>=1){state.accumulator--;state.dropAge+=rc.patch.bpm/3600;
   for(let i=0;i<state.bodies.length;i++){const body=state.bodies[i],next=state.bodies[i+1];if(next&&next.row===body.row&&body.angle>.28&&!next.fallen){next.velocity=Math.max(next.velocity,.17+rc.motion.low*.08);next.fallen=true;}body.velocity+=(body.fallen ? 0.004 : 0)-body.angle*.018;body.velocity*=.985;body.angle=Math.max(0,Math.min(1.32,body.angle+body.velocity));}
   const phrase=rc.beat.beatsPerBar*4;if(state.dropAge>phrase){const recovery=Math.min(1,(state.dropAge-phrase)/phrase);for(const body of state.bodies){body.angle*=1-recovery*.025;body.velocity*=1-recovery*.035;if(body.angle<.035){body.angle=0;body.velocity=0;body.fallen=false;}}if(state.bodies.every(b=>b.angle===0))state.dropAge=0;}
  }}state.wasDrop=rc.beat.isDrop;
 const{ctx,mx,my,w,h,pal,s}=rc;ctx.save();ctx.fillStyle=pal.bg;ctx.fillRect(mx,my,w,h);const rows=Math.ceil(state.bodies.length/cols),cw=w/cols,ch=h/(rows+1),bw=Math.max(2,cw*.22),bh=ch*.72;
 for(let i=0;i<state.bodies.length;i++){const b=state.bodies[i],x=mx+(i%cols+.5)*cw,y=my+(b.row+.86)*ch;ctx.save();ctx.translate(x,y);ctx.rotate(b.angle*(i%cols%2===0?1:-1));ctx.fillStyle=b.angle>.12&&b.angle<1.15?pal.accent:pal.fg;ctx.fillRect(-bw*.5,-bh,bw,bh);ctx.strokeStyle=pal.bg;ctx.lineWidth=Math.max(.6,s*.7);ctx.strokeRect(-bw*.5,-bh,bw,bh);ctx.restore();}ctx.restore();
}