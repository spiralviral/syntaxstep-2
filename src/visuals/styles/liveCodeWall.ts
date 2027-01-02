import type { StyleRenderCtx } from './types';
import type { ChannelId } from '../../types';
import { getArrangement } from '../../audio/arrangement';
const CHANNELS:ChannelId[]=['sub','click','tone','noise','grain','byte','perc','lead','arp','sfx'];
/** Phone-readable live arrangement monitor: actual sequencer cells plus detected audio bands. */
export function drawLiveSequencerWall(rc:StyleRenderCtx):void {
 const frame=rc.composition?.frame,mx=frame?.x??rc.mx,my=frame?.y??rc.my,w=frame?.width??rc.w,h=frame?.height??rc.h,portrait=rc.composition?.profile.layout==='portrait',ctx=rc.ctx;
 const fs=Math.max(8,Math.min(portrait?12:15,w/(portrait?34:48)))*rc.s,left=mx+fs*.7,top=my+fs*.8,stepCount=rc.patch.stepCount,labelW=fs*4.8,gridW=w-labelW-fs,cellW=gridW/stepCount,rowH=Math.max(fs*1.65,Math.min((h-fs*7)/CHANNELS.length,fs*2.5)),header=fs*4.1;
 ctx.save();ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();ctx.fillStyle=rc.pal.bg;ctx.fillRect(mx,my,w,h);ctx.textBaseline='top';ctx.textAlign='left';ctx.font=`600 ${fs}px "IBM Plex Mono", monospace`;
 ctx.fillStyle=rc.pal.accent;ctx.fillText(`SYNTAX / ${rc.patch.bpm.toFixed(1)} BPM`,left,top);ctx.fillStyle=rc.pal.fg;ctx.fillText(`BAR ${String(rc.beat.bar+1).padStart(3,'0')} STEP ${String(Math.max(0,rc.currentStep)+1).padStart(2,'0')}`,left,top+fs*1.35);
 const sections=getArrangement(rc.patch);let barsLeft=rc.beat.bar,sectionName='LOOP';for(const section of sections){if(barsLeft<section.bars){sectionName=section.name;break;}barsLeft-=section.bars;}
 const imported=/import|upload|external/i.test(rc.patch.sourceLabel),status=imported?`BEAT ${rc.beat.beatInBar+1} PHASE ${Math.round(rc.beat.phase*100)}% DROP ${rc.beat.isDrop?'LIVE':'—'} SUB ${rc.frame.subEnergy.toFixed(2)} MID ${rc.frame.midEnergy.toFixed(2)} HI ${rc.frame.highEnergy.toFixed(2)}`:`SECTION ${sectionName} BUILD ${Math.round(rc.beat.build*100)}% DROP ${rc.beat.isDrop?'LIVE':'—'}`;ctx.fillText(status,left,top+fs*2.7);const gridTop=top+header;
 for(let r=0;r<CHANNELS.length;r++){const channel=CHANNELS[r],pattern=rc.patch.patterns[channel]??[],y=gridTop+r*rowH;ctx.fillStyle=r%2===0?rc.pal.fg:rc.pal.accent;ctx.fillText(channel.toUpperCase().slice(0,5),left,y+rowH*.18);
  for(let step=0;step<stepCount;step++){const cell=pattern[step],x=left+labelW+step*cellW,current=step===((rc.currentStep%stepCount)+stepCount)%stepCount;if(cell?.active){ctx.fillStyle=cell.velocity>.78?rc.pal.accent:rc.pal.fg;const bh=Math.max(2,rowH*(.2+cell.velocity*.68));ctx.fillRect(x+cellW*.12,y+rowH-bh,Math.max(1,cellW*.76),bh);}if(current){ctx.strokeStyle=rc.pal.accent;ctx.lineWidth=Math.max(1,rc.s);ctx.strokeRect(x+.5,y+.5,Math.max(1,cellW-1),rowH-1);}else if(step%4===0){ctx.fillStyle=rc.pal.fg;ctx.fillRect(x,y+rowH-1,Math.max(1,rc.s),1);}}
 }
 const by=gridTop+CHANNELS.length*rowH+fs*.5,bw=w*.22;[['SUB',rc.frame.subEnergy],['MID',rc.frame.midEnergy],['HI',rc.frame.highEnergy]].forEach(([name,value],i)=>{const x=left+i*bw;ctx.fillStyle=rc.pal.fg;ctx.fillText(String(name),x,by);ctx.fillStyle=rc.pal.accent;ctx.fillRect(x,by+fs*1.25,bw*Math.max(0,Math.min(1,Number(value))),Math.max(2,fs*.3));});ctx.restore();
}