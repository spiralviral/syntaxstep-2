import type { StyleRenderCtx } from './types';
import { ARCS } from './arcs';
import { drawLifeSpecimen } from './lifeSimulationAnatomy';

export const LIFE_SIMULATION_DURATION_SEC = 55;

export const LIFE_SIMULATION_STAGES = [
  { start: 0, end: 6, title: 'CELLULAR ORIGINS', subtitle: 'MEMBRANES · REPLICATION · DIVERGING LINEAGES' },
  { start: 6, end: 12, title: 'THE EUKARYOTIC CELL', subtitle: 'ARCHAEAL-RELATED HOST + BACTERIAL ENDOSYMBIONT' },
  { start: 12, end: 18, title: 'MULTICELLULARITY', subtitle: 'ADHESION · POLARITY · DIFFERENTIATED TISSUE' },
  { start: 18, end: 24, title: 'THE ANIMAL BODY PLAN', subtitle: 'BILATERAL AXIS · NOTOCHORD · DORSAL NERVE CORD' },
  { start: 24, end: 32, title: 'FIN TO LIMB', subtitle: 'LOBE-FINNED VERTEBRATES · TETRAPOD SKELETON' },
  { start: 32, end: 40, title: 'THE AMNIOTE SPLIT', subtitle: 'SAUROPSID LINEAGES · SYNAPSID LINEAGES' },
  { start: 40, end: 48, title: 'MAMMAL TO HOMININ', subtitle: 'EARLY MAMMALS · PRIMATES · BIPEDAL ANCESTORS' },
  { start: 48, end: 55, title: 'HOMO SAPIENS', subtitle: 'ONE RECENT TIP IN A WIDE BRANCHING TREE' },
] as const;

const NODE_X = [0.72, 1.62, 2.58, 3.55, 4.55, 5.55, 6.52, 7.48];
const NODE_Y = [2.20, 2.05, 2.23, 2.00, 2.24, 2.06, 2.18, 2.02];
const TAU = Math.PI * 2;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const easeOut = (v: number) => 1 - Math.pow(1 - clamp(v), 3);

export function getLifeSimulationStage(timeSec: number) {
  const t = Number.isFinite(timeSec) ? clamp(timeSec, 0, LIFE_SIMULATION_DURATION_SEC) : 0;
  const found = LIFE_SIMULATION_STAGES.findIndex((stage) => t < stage.end);
  const index = found < 0 ? LIFE_SIMULATION_STAGES.length - 1 : found;
  const stage = LIFE_SIMULATION_STAGES[index];
  return { index, start: stage.start, end: stage.end, progress: clamp((t - stage.start) / (stage.end - stage.start)), title: stage.title, subtitle: stage.subtitle };
}

export function getLifeSimulationCamera(timeSec: number) {
  const t = Number.isFinite(timeSec) ? clamp(timeSec, 0, LIFE_SIMULATION_DURATION_SEC) : 0;
  const stage = getLifeSimulationStage(t);
  const next = Math.min(stage.index + 1, NODE_X.length - 1);
  const progress = stage.index === 7 ? smooth((t - 48) / 7) : stage.progress;
  const x = mix(NODE_X[stage.index], NODE_X[next], progress);
  // The view begins at specimen scale and gradually widens into a complete phylogeny.
  const scale = mix(0.74, 0.132, Math.pow(t / LIFE_SIMULATION_DURATION_SEC, 0.92));
  return { x: mix(x, 4.12, smooth((t - 43) / 12)), y: 2.12, scale };
}

type G = CanvasRenderingContext2D;
interface LifeMemory { elapsedSec: number; presetMemory: Record<string, unknown>; }


const PRESET_GROWTH_LAYERS = new Map(ARCS.map(([id, , , render]) => [id, render]));
function drawPresetGrowthLayer(rc: StyleRenderCtx, state: LifeMemory, id: string, alpha: number) {
  const render = PRESET_GROWTH_LAYERS.get(id);
  if (!render || alpha <= 0) return;
  const memory = <T,>(init: () => T): T => {
    if (!(id in state.presetMemory)) state.presetMemory[id] = init();
    return state.presetMemory[id] as T;
  };
  rc.ctx.save();
  rc.ctx.globalAlpha *= alpha;
  render({ ...rc, memory });
  rc.ctx.restore();
}

function stroke(ctx: G, color: string, width: number, alpha = 1) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha *= alpha;
}
function segment(ctx: G, x1: number, y1: number, x2: number, y2: number, color: string, width: number, alpha = 1) {
  ctx.save(); stroke(ctx, color, width, alpha); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
}
function curve(ctx: G, x1: number, y1: number, c1x: number, c1y: number, c2x: number, c2y: number, x2: number, y2: number, color: string, width: number, alpha = 1) {
  ctx.save(); stroke(ctx, color, width, alpha); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x2, y2); ctx.stroke(); ctx.restore();
}
function point(ctx: G, x: number, y: number, radius: number, color: string, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0.001, radius), 0, TAU); ctx.fill(); ctx.restore();
}
function caption(ctx: G, value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.font = '600 ' + Math.max(7, size) + 'px "Courier New", monospace';
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y); ctx.restore();
}
function organicPath(ctx: G, x: number, y: number, rx: number, ry: number, color: string, width: number, phase = 0, alpha = 1, irregularity = 0.035) {
  ctx.save(); stroke(ctx, color, width, alpha); ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * TAU;
    const ripple = 1 + Math.sin(a * 3 + phase) * irregularity + Math.sin(a * 7 - phase * 0.7) * irregularity * 0.34;
    const px = x + Math.cos(a) * rx * ripple;
    const py = y + Math.sin(a) * ry * (1 + Math.sin(a * 4 + phase) * irregularity * 0.7);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke(); ctx.restore();
}
function organicFill(ctx: G, x: number, y: number, rx: number, ry: number, color: string, phase = 0) {
  ctx.save(); ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * TAU, ripple = 1 + Math.sin(a * 3 + phase) * 0.035 + Math.sin(a * 7 - phase) * 0.014;
    const px = x + Math.cos(a) * rx * ripple, py = y + Math.sin(a) * ry * (1 + Math.sin(a * 4 + phase) * 0.025);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function contourGrowth(ctx: G, x: number, y: number, radius: number, w: string, r: string, phase: number, energy: number, alpha = 1) {
  for (let i = 0; i < 4; i++) organicPath(ctx, x, y, radius * (1 + i * 0.17 + energy * 0.025), radius * (0.62 + i * 0.11), i === 0 ? r : w, 0.0045, phase + i * 0.35, alpha * (0.38 - i * 0.065), 0.018);
}
function drawFlagellum(ctx: G, x: number, y: number, length: number, w: string, phase: number, alpha = 1) {
  curve(ctx, x, y, x + length * 0.3, y - length * 0.35, x + length * 0.62, y + length * 0.42, x + length, y + Math.sin(phase) * length * 0.13, w, 0.006, alpha);
  curve(ctx, x + length * 0.48, y, x + length * 0.58, y - length * 0.1, x + length * 0.72, y - length * 0.02, x + length * 0.9, y + Math.sin(phase + 1) * length * 0.08, w, 0.003, alpha * 0.5);
}

function drawMitochondrion(ctx: G, x: number, y: number, size: number, w: string, r: string, alpha: number, phase: number) {
  organicPath(ctx, x, y, size * 0.5, size * 0.22, r, 0.012, phase, alpha, 0.04);
  organicPath(ctx, x, y, size * 0.42, size * 0.15, w, 0.0045, phase + 0.3, alpha * 0.8, 0.025);
  for (let i = 0; i < 3; i++) {
    const yy = y + (i - 1) * size * 0.065;
    curve(ctx, x - size * 0.34, yy, x - size * 0.17, yy - size * 0.06, x + size * 0.15, yy + size * 0.06, x + size * 0.35, yy, w, 0.004, alpha * 0.8);
  }
}

function drawSideBranch(ctx: G, x: number, y: number, dx: number, dy: number, w: string, alpha: number, width: number) {
  curve(ctx, x, y, x + dx * 0.24, y + dy * 0.08, x + dx * 0.68, y + dy * 0.94, x + dx, y + dy, w, width, alpha);
  point(ctx, x + dx, y + dy, width * 1.8, w, alpha);
}
function drawPhylogeny(ctx: G, elapsed: number, w: string, r: string, scale: number) {
  const reveal = (from: number) => smooth((elapsed - from) / 4.2);
  const branch = (x1: number, y1: number, c1x: number, c1y: number, c2x: number, c2y: number, x2: number, y2: number, from: number, alpha = 1) => {
    const a = reveal(from) * alpha;
    if (a <= 0) return;
    curve(ctx, x1, y1, c1x, c1y, c2x, c2y, x2, y2, w, 0.009, a);
    point(ctx, x2, y2, 0.018, w, a * 0.8);
  };
  // A deliberately branching tree: bacterial and archaeal lineages persist beside the highlighted path.
  branch(0.34,2.18,0.42,2.18,0.55,2.2,0.72,2.2,0,1);
  branch(0.72,2.2,0.94,1.9,1.0,1.08,1.34,0.88,1,0.7);
  branch(0.72,2.2,0.92,2.56,1.03,3.2,1.34,3.48,1,0.72);
  branch(0.72,2.2,1.02,2.14,1.3,2.05,1.62,2.05,0,1);
  branch(1.62,2.05,1.82,1.72,2.02,1.35,2.25,1.1,7,0.62);
  branch(1.62,2.05,1.9,2.27,2.08,2.72,2.38,2.98,7,0.65);
  branch(1.62,2.05,1.95,2.0,2.25,2.02,2.58,2.23,6,1);
  branch(2.58,2.23,2.82,1.92,3.0,1.54,3.25,1.3,13,0.65);
  branch(2.58,2.23,2.88,2.48,3.05,2.82,3.28,3.05,13,0.64);
  branch(2.58,2.23,2.9,2.14,3.2,2.04,3.55,2.0,12,1);
  branch(3.55,2.0,3.82,1.74,4.0,1.44,4.25,1.24,19,0.65);
  branch(3.55,2.0,3.82,2.32,4.0,2.65,4.28,2.86,19,0.65);
  branch(3.55,2.0,3.85,2.08,4.2,2.17,4.55,2.24,18,1);
  branch(4.55,2.24,4.82,1.98,5.03,1.65,5.25,1.42,26,0.66);
  branch(4.55,2.24,4.82,2.51,5.03,2.86,5.28,3.08,26,0.66);
  branch(4.55,2.24,4.88,2.16,5.2,2.08,5.55,2.06,24,1);
  branch(5.55,2.06,5.84,1.78,6.0,1.48,6.23,1.3,34,0.7);
  branch(5.55,2.06,5.86,2.34,6.05,2.65,6.3,2.84,34,0.7);
  branch(5.55,2.06,5.86,2.08,6.17,2.14,6.52,2.18,32,1);
  branch(6.52,2.18,6.78,1.86,7.0,1.53,7.24,1.33,41,0.62);
  branch(6.52,2.18,6.82,2.38,7.07,2.66,7.32,2.86,41,0.62);
  branch(6.52,2.18,6.84,2.12,7.16,2.04,7.48,2.02,40,1);
  // Fine sub-branches make the bush read as accumulated diversity, not a decorative arrow.
  const minor = [
    [1.0,1.08,-0.16,-0.42],[1.05,3.18,-0.13,0.42],[2.04,1.35,0.12,-0.42],[2.08,2.72,0.16,0.4],
    [3.0,1.54,0.15,-0.34],[3.05,2.82,0.16,0.38],[4.0,1.44,-0.12,-0.34],[4.0,2.65,-0.14,0.36],
    [5.03,1.65,0.16,-0.3],[5.03,2.86,0.15,0.34],[6.0,1.48,-0.1,-0.3],[6.05,2.65,-0.12,0.32],
  ];
  minor.forEach(([x,y,dx,dy],i) => drawSideBranch(ctx,x,y,dx,dy,w,reveal(5+i*2)*0.45,0.0045));
  // Highlighted route from ancestral cell to the human lineage.
  for (let i = 0; i < NODE_X.length - 1; i++) {
    const a = reveal(LIFE_SIMULATION_STAGES[i].start);
    if (a <= 0) continue;
    const x1 = NODE_X[i], x2 = NODE_X[i+1], y1 = NODE_Y[i], y2 = NODE_Y[i+1];
    curve(ctx,x1,y1,x1+(x2-x1)*0.34,y1+(y2-y1)*0.08,x1+(x2-x1)*0.68,y2-(y2-y1)*0.08,x2,y2,r,0.016,a);
  }
  for (let i = 0; i < NODE_X.length; i++) {
    const a = reveal(LIFE_SIMULATION_STAGES[i].start);
    if (a > 0) {
      point(ctx,NODE_X[i],NODE_Y[i],0.035,r,a);
      organicPath(ctx,NODE_X[i],NODE_Y[i],0.07,0.07,r,0.004,0,a*0.65,0.02);
    }
  }
  void scale;
}

function drawMilestone(ctx: G, i: number, x: number, y: number, w: string, r: string, alpha: number) {
  // Small specimen marks preserve earlier forms as the camera retreats.
  const sz = 0.105;
  organicPath(ctx,x,y,sz,sz*0.65,i===7?r:w,0.006,0,alpha,0.05);
  if (i===0) curve(ctx,x-sz*0.55,y,x-sz*0.1,y-sz*0.42,x+sz*0.18,y+sz*0.35,x+sz*0.48,y-sz*0.08,r,0.004,alpha);
  if (i===1) drawMitochondrion(ctx,x,y,sz*1.15,w,r,alpha,0);
  if (i===2) for(let j=-1;j<=1;j++) point(ctx,x+j*sz*0.22,y,sz*0.13,w,alpha);
  if (i===3 || i===4) curve(ctx,x-sz*0.6,y,x-sz*0.1,y-sz*0.18,x+sz*0.24,y-sz*0.1,x+sz*0.65,y,r,0.005,alpha);
  if (i===5) organicPath(ctx,x,y,sz*0.7,sz*0.9,w,0.004,0,alpha,0.02);
  if (i===6 || i===7) {
    point(ctx,x,y-sz*0.38,sz*0.2,i===7?r:w,alpha);
    segment(ctx,x,y-sz*0.18,x,y+sz*0.55,w,0.006,alpha);
    segment(ctx,x,y+sz*0.12,x-sz*0.35,y+sz*0.52,w,0.005,alpha);
    segment(ctx,x,y+sz*0.12,x+sz*0.35,y+sz*0.52,w,0.005,alpha);
  }
}

function drawWorldGrid(ctx: G, scale: number, w: string, r: string, energy: number) {
  ctx.save(); ctx.globalAlpha *= 0.12;
  for (let x=0.25;x<8.2;x+=0.25) {
    const major=Math.abs((x*4)%4)<0.001;
    segment(ctx,x,0.35,x,4.0,major?w:r,major?0.0035:0.0018,major?0.65:0.28);
  }
  for (let y=0.5;y<4.1;y+=0.25) segment(ctx,0.25,y,8.15,y,w,0.0017,0.3);
  ctx.restore();
  for(let i=0;i<33;i++) {
    const x=0.3+(i*47%760)/100, y=0.45+(i*29%330)/100;
    point(ctx,x,y,0.006,i%7===0?r:w,0.13+energy*0.06);
  }
  void scale;
}
const STAGE_READOUT = [
  ['ANATOMY', 'Membrane-bound cells', 'PROCESS', 'Replication + variation', 'DIVERGING CELLULAR LINES'],
  ['ANATOMY', 'Host + bacterial partner', 'PROCESS', 'Mitochondrial endosymbiosis', 'TWO DOMAINS / ONE CELL'],
  ['ANATOMY', 'Adhesion + polarity', 'PROCESS', 'Specialised cell roles', 'MULTICELLULAR LINEAGES'],
  ['ANATOMY', 'Body axis + notochord', 'PROCESS', 'Dorsal neural tube', 'CHORDATE ANATOMY'],
  ['ANATOMY', 'Paired fin endoskeleton', 'PROCESS', 'Joints + distal digits', 'TETRAPOD LIMBS'],
  ['ANATOMY', 'Amniotic membranes', 'PROCESS', 'Temporal skull openings', 'TWO AMNIOTE LINEAGES'],
  ['ANATOMY', 'Mammalian body plan', 'PROCESS', 'Grasping + bipedal traits', 'HOMININ BRANCH'],
  ['ANATOMY', 'Pelvis + arched foot', 'PROCESS', 'Expanded braincase', 'HOMO SAPIENS'],
] as const;

function drawHud(ctx: G, rc: StyleRenderCtx, elapsed: number, stage: ReturnType<typeof getLifeSimulationStage>, w: string, r: string, energy: number) {
  const {mx,my,w:width,h} = rc, u=Math.min(width,h), x0=mx+u*0.035, x1=mx+width-u*0.035;
  const top=my+u*0.04, bottom=my+h-u*0.045;
  ctx.save();
  // Reticle corners and calibrated registration marks.
  const arm=u*0.035;
  for(const sx of [x0,x1]) for(const sy of [top+u*0.045,bottom-u*0.015]) {
    const dx=sx===x0?1:-1, dy=sy<my+h/2?1:-1;
    segment(ctx,sx,sy,sx+dx*arm,sy,w,Math.max(1,u*0.0015),0.75);
    segment(ctx,sx,sy,sx,sy+dy*arm,w,Math.max(1,u*0.0015),0.75);
  }
  caption(ctx,'BIOLOGICAL SYSTEMS / EVOLUTIONARY RECORD',x0,top,u*0.019,w,'left',0.95);
  caption(ctx,'FIELD 01     DEEP TIME     NOT TO SCALE',x1,top,u*0.014,w,'right',0.56);
  segment(ctx,x0,top+u*0.06,x1,top+u*0.06,w,Math.max(1,u*0.001),0.28);
  caption(ctx,String(stage.index+1).padStart(2,'0')+' / 08',x0,bottom-u*0.075,u*0.019,r,'left',0.95);
  caption(ctx,stage.title,x0+u*0.1,bottom-u*0.075,u*0.018,w,'left',0.92);
  caption(ctx,stage.subtitle,x0,bottom-u*0.035,u*0.012,w,'left',0.58);
  const tx=x0, ty=bottom+u*0.005, tw=width-u*0.07;
  segment(ctx,tx,ty,tx+tw,ty,w,Math.max(1,u*0.0012),0.36);
  for(let i=0;i<LIFE_SIMULATION_STAGES.length;i++){
    const px=tx+tw*(LIFE_SIMULATION_STAGES[i].start/LIFE_SIMULATION_DURATION_SEC);
    segment(ctx,px,ty-u*0.006,px,ty+u*0.006,i<=stage.index?r:w,Math.max(1,u*0.0015),i<=stage.index?0.9:0.4);
  }
  segment(ctx,tx,ty,tx+tw*clamp(elapsed/LIFE_SIMULATION_DURATION_SEC),ty,r,Math.max(1.5,u*0.0022),0.95);
  point(ctx,tx+tw*clamp(elapsed/LIFE_SIMULATION_DURATION_SEC),ty,u*0.006,r,1);
  const secs=Math.floor(elapsed);
  caption(ctx,'00:'+String(secs).padStart(2,'0')+' / 00:55',x1,bottom-u*0.075,u*0.014,w,'right',0.7);
  // Audio signal is a small instrument trace, never a decorative burst.
  const waveY=top+u*0.1, waveX=x1-u*0.65, waveW=u*0.65;
  segment(ctx,waveX,waveY,waveX+waveW,waveY,w,Math.max(1,u*0.001),0.24);
  for(let i=0;i<48;i++){
    const v=rc.frame.spectrum[Math.min(255,Math.floor(i/48*210))]/255;
    const hh=u*(0.002+v*0.018*(0.45+energy));
    segment(ctx,waveX+i/48*waveW,waveY-hh,waveX+i/48*waveW,waveY+hh,i%8===0?r:w,Math.max(1,u*0.0012),0.45+v*0.35);
  }
  caption(ctx,'A BRANCHING HISTORY  /  NOT A LADDER',x1,bottom-u*0.035,u*0.011,w,'right',0.42);

  // A compact field readout explains what the active specimen is adding to the story.
  const panelW=u*0.285, panelH=u*0.315, panelX=x1-panelW, panelY=top+u*0.16;
  ctx.save();
  ctx.globalAlpha *= 0.88;
  ctx.fillStyle=rc.pal.bg;
  ctx.fillRect(panelX,panelY,panelW,panelH);
  ctx.strokeStyle=w; ctx.lineWidth=Math.max(1,u*0.0012); ctx.strokeRect(panelX,panelY,panelW,panelH);
  segment(ctx,panelX,panelY,panelX+panelW,panelY,r,Math.max(1.2,u*0.0024),0.95);
  caption(ctx,'ANATOMICAL READOUT',panelX+u*0.016,panelY+u*0.027,u*0.012,r,'left',0.95);
  caption(ctx,'NODE '+String(stage.index+1).padStart(2,'0'),panelX+panelW-u*0.015,panelY+u*0.027,u*0.010,w,'right',0.66);
  const rows=STAGE_READOUT[stage.index];
  caption(ctx,rows[0],panelX+u*0.016,panelY+u*0.075,u*0.0095,w,'left',0.48);
  caption(ctx,rows[1],panelX+u*0.016,panelY+u*0.115,u*0.012,w,'left',0.92);
  segment(ctx,panelX+u*0.016,panelY+u*0.15,panelX+panelW-u*0.016,panelY+u*0.15,w,Math.max(1,u*0.0008),0.24);
  caption(ctx,rows[2],panelX+u*0.016,panelY+u*0.184,u*0.0095,w,'left',0.48);
  caption(ctx,rows[3],panelX+u*0.016,panelY+u*0.224,u*0.012,w,'left',0.92);
  segment(ctx,panelX+u*0.016,panelY+u*0.26,panelX+panelW-u*0.016,panelY+u*0.26,w,Math.max(1,u*0.0008),0.24);
  caption(ctx,rows[4],panelX+u*0.016,panelY+u*0.292,u*0.0095,r,'left',0.72);
  ctx.restore();
  ctx.restore();
}

export function drawLifeSimulation(rc: StyleRenderCtx): void {
  const state = rc.memory<LifeMemory>(() => ({ elapsedSec: 0, presetMemory: {} }));
  if (rc.previewTimeSec !== undefined) state.elapsedSec = clamp(rc.previewTimeSec,0,LIFE_SIMULATION_DURATION_SEC);
  else if (rc.isPlaying && rc.dtScale>0) state.elapsedSec=Math.min(LIFE_SIMULATION_DURATION_SEC,state.elapsedSec+rc.dtScale/60);

  const elapsed=state.elapsedSec, stage=getLifeSimulationStage(elapsed), camera=getLifeSimulationCamera(elapsed);
  const {ctx,mx,my,w,h,frame,beat}=rc, u=Math.min(w,h), inkColor=rc.pal.fgHigh, red=rc.pal.accent;
  const energy=clamp(frame.subEnergy*0.24+frame.midEnergy*0.18+frame.highEnergy*0.13+frame.subPulse*0.2+frame.clickPulse*0.12+frame.rmsLevel*0.13);
  const phase=elapsed*0.9, scale=u*camera.scale;
  ctx.save();
  ctx.fillStyle=rc.pal.bg; ctx.fillRect(mx,my,w,h);
  // Reuse three existing growth presets as a restrained substrate. Their
  // independent memories let them accumulate deterministically with the beat.
  if (elapsed >= 0) drawPresetGrowthLayer(rc,state,'differential_growth',0.075);
  if (elapsed >= 12) drawPresetGrowthLayer(rc,state,'frost_bloom',0.085);
  if (elapsed >= 32) drawPresetGrowthLayer(rc,state,'leaf_venation',0.09);
  // Fine calibrated grid and accumulated branches form one continuous scientific plate.
  ctx.translate(mx+w*0.5,my+h*0.51);
  ctx.scale(scale,scale);
  ctx.translate(-camera.x,-camera.y);
  drawWorldGrid(ctx,scale,inkColor,red,energy);
  drawPhylogeny(ctx,elapsed,inkColor,red,scale);
  // Previous anatomical nodes remain as fossil-like records along the highlighted route.
  for(let i=0;i<=stage.index;i++) drawMilestone(ctx,i,NODE_X[i],NODE_Y[i],inkColor,red,i===stage.index?0.95:0.62);
  const px=mix(NODE_X[stage.index],NODE_X[Math.min(7,stage.index+1)],stage.progress);
  const py=mix(NODE_Y[stage.index],NODE_Y[Math.min(7,stage.index+1)],stage.progress);
  // The specimen is the only large moving subject; each stage transforms in place.
  drawLifeSpecimen(ctx,stage.index,px,py,inkColor,red,stage.progress,energy,phase);
  // Kicks travel through the active lineage as a restrained expanding survey pulse.
  if(beat.kick || frame.subPulse>0.82){
    const radius=0.12+(1-clamp(frame.subPulse))*0.08;
    organicPath(ctx,px,py,radius,radius*0.68,red,0.005,phase,0.45+energy*0.25,0.02);
  }
  ctx.restore();
  drawHud(ctx,rc,elapsed,stage,inkColor,red,energy);
}
