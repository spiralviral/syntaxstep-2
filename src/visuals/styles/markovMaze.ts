import type { StyleRenderCtx } from './types';
import { hash2 } from './types';
type MazeState={cols:number;rows:number;seen:Uint8Array;stack:number[];edges:Array<[number,number]>;steps:number;rule:number;wasDrop:boolean;buildAcc:number};
/** Seeded rewrite-rule maze: one rewrite per beat, bounded tail decay. */
export function drawMarkovMaze(rc:StyleRenderCtx):void {
 const portrait=rc.composition?.profile.layout==='portrait',cols=portrait?34:52,rows=portrait?66:34;
 const state=rc.memory<MazeState>(()=>{const seen=new Uint8Array(cols*rows),start=Math.floor(rows/2)*cols+Math.floor(cols/2);seen[start]=1;return{cols,rows,seen,stack:[start],edges:[],steps:0,rule:0,wasDrop:false,buildAcc:0};});
 if(state.cols!==cols||state.rows!==rows){state.cols=cols;state.rows=rows;state.seen=new Uint8Array(cols*rows);const start=Math.floor(rows/2)*cols+Math.floor(cols/2);state.seen[start]=1;state.stack=[start];state.edges=[];state.steps=0;}
 const step=()=>{const current=state.stack[state.stack.length-1];if(current===undefined){const start=Math.floor(hash2(state.steps,state.rule,rc.seedOffset)*state.seen.length);let candidate=-1;for(let k=0;k<state.seen.length;k++){const index=(start+k)%state.seen.length;if(!state.seen[index]){candidate=index;break;}}if(candidate>=0){state.seen[candidate]=1;state.stack.push(candidate);}return;}
  const x=current%cols,dirs=state.rule%2===0?[x>0?current-1:-1,x<cols-1?current+1:-1,current-cols,current+cols]:[current+cols,x<cols-1?current+1:-1,current-cols,x>0?current-1:-1],open=dirs.filter(n=>n>=0&&n<state.seen.length&&!state.seen[n]);
  if(open.length){const next=open[Math.floor(hash2(state.steps,current,rc.seedOffset+state.rule*101)*open.length)];state.seen[next]=1;state.stack.push(next);state.edges.push([current,next]);}else state.stack.pop();
  state.steps++;while(state.edges.length>state.seen.length*.55){const[a]=state.edges.shift()!;state.seen[a]=0;state.stack=state.stack.filter(n=>n!==a);}
 };
 if(rc.isPlaying&&!rc.reducedMotion){if(rc.beat.isDrop&&!state.wasDrop)state.rule=(state.rule+1)%4;if(rc.beat.newBeat)step();if(rc.beat.kick)for(let i=0;i<3;i++)step();const spectralDrive=Math.min(1,rc.motion.low*.3+rc.motion.mid*.3+rc.motion.flux*.2+rc.motion.transient*.2);state.buildAcc+=Math.max(rc.beat.build,spectralDrive*.85)*rc.dtScale*.2;while(state.buildAcc>=1){state.buildAcc--;step();}}
 state.wasDrop=rc.beat.isDrop;
 const{ctx,mx,my,w,h,pal,s}=rc,cell=Math.min(w/(cols+2),h/(rows+2)),ox=mx+(w-cols*cell)*.5,oy=my+(h-rows*cell)*.5;
 ctx.save();ctx.lineCap='square';ctx.lineWidth=Math.max(1,cell*.12,s*.8);
 for(let i=0;i<state.edges.length;i++){const[a,b]=state.edges[i],ax=ox+(a%cols+.5)*cell,ay=oy+(Math.floor(a/cols)+.5)*cell,bx=ox+(b%cols+.5)*cell,by=oy+(Math.floor(b/cols)+.5)*cell;ctx.strokeStyle=i>state.edges.length-24?pal.accent:pal.fg;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();}ctx.restore();
}