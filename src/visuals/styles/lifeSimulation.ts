import type { StyleRenderCtx } from './types';

export const LIFE_SIMULATION_DURATION_SEC = 55;

export const LIFE_SIMULATION_STAGES = [
  { start: 0, end: 6, title: 'THE FIRST CELLS', subtitle: 'ANCESTRAL CELLULAR POPULATIONS DIVERSIFY' },
  { start: 6, end: 12, title: 'THE MITOCHONDRIAL EVENT', subtitle: 'ARCHAEAL-RELATED HOST + BACTERIAL ENDOSYMBIONT' },
  { start: 12, end: 18, title: 'CELLS THAT STAY TOGETHER', subtitle: 'MULTICELLULARITY ARISES INDEPENDENTLY IN DIFFERENT LINEAGES' },
  { start: 18, end: 24, title: 'THE ANIMAL AXIS', subtitle: 'BILATERAL SYMMETRY, BODY AXIS, DORSAL NERVE CORD' },
  { start: 24, end: 32, title: 'FROM FIN TO LIMB', subtitle: 'LOBE-FINNED VERTEBRATES GIVE RISE TO TETRAPODS' },
  { start: 32, end: 40, title: 'THE AMNIOTE SPLIT', subtitle: 'SAUROPSID LINEAGES / SYNAPSID LINEAGES' },
  { start: 40, end: 48, title: 'CANOPY TO GROUND', subtitle: 'EARLY MAMMALS → PRIMATES → THE HOMININ BRANCH' },
  { start: 48, end: 55, title: 'ONE HUMAN BRANCH', subtitle: 'HOMO SAPIENS · ONE TIP ON A MUCH LARGER TREE' },
] as const;

export function getLifeSimulationStage(timeSec: number) {
  const t = Number.isFinite(timeSec) ? Math.max(0, Math.min(LIFE_SIMULATION_DURATION_SEC, timeSec)) : 0;
  const found = LIFE_SIMULATION_STAGES.findIndex((stage) => t < stage.end);
  const index = found < 0 ? LIFE_SIMULATION_STAGES.length - 1 : found;
  const stage = LIFE_SIMULATION_STAGES[index];
  return {
    index,
    start: stage.start,
    end: stage.end,
    progress: Math.max(0, Math.min(1, (t - stage.start) / (stage.end - stage.start))),
    title: stage.title,
    subtitle: stage.subtitle,
  };
}

interface LifeMemory { elapsedSec: number; }

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

function stroke(ctx: CanvasRenderingContext2D, color: string, width: number, alpha = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}
function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width: number, alpha = 1) {
  ctx.save(); stroke(ctx, color, width, alpha);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
}
function curve(ctx: CanvasRenderingContext2D, x1: number, y1: number, c1x: number, c1y: number, c2x: number, c2y: number, x2: number, y2: number, color: string, width: number, alpha = 1) {
  ctx.save(); stroke(ctx, color, width, alpha);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x2, y2); ctx.stroke(); ctx.restore();
}
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.font = '600 ' + Math.max(8, size) + 'px Arial, sans-serif';
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y); ctx.restore();
}

function cell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, white: string, red: string, energy: number, angle = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.shadowColor = red; ctx.shadowBlur = 8 + energy * 14;
  ctx.strokeStyle = white; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0; ctx.strokeStyle = red; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.88, ry * 0.82, 0, 0.2, Math.PI * 1.9); ctx.stroke();
  ctx.strokeStyle = white; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const a = i / 32 * Math.PI * 2;
    const px = Math.cos(a * 2.1) * rx * 0.34 + Math.sin(a * 3.2) * rx * 0.09;
    const py = Math.sin(a * 1.65) * ry * 0.34;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (let i = 0; i < 7; i++) dot(ctx, Math.cos(i * Math.PI / 3.5) * rx * 0.65, Math.sin(i * Math.PI / 3.5) * ry * 0.6, 1.5, red, 0.9);
  ctx.restore();
}
function mitochondrion(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, red: string, white: string, energy: number, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(-0.16);
  ctx.shadowColor = red; ctx.shadowBlur = 8 + energy * 12; ctx.strokeStyle = red; ctx.lineWidth = 2.3;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0; ctx.strokeStyle = white; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const t = i / 64; const px = (t - 0.5) * rx * 1.55;
    const py = Math.sin(t * Math.PI * 7) * ry * 0.48 + Math.sin(t * Math.PI * 13) * ry * 0.12;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke(); ctx.restore();
}

function sceneOrigin(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string, e: number) {
  const split = smooth((p - 0.18) / 0.76);
  const ax = x - u * 0.12; cell(ctx, ax, y, u * 0.12, u * 0.068, w, r, e, -0.1);
  const fx = x + u * 0.07;
  curve(ctx, ax + u * 0.1, y, fx - u * 0.04, y - u * 0.03, fx, y - u * 0.12, fx + u * 0.09, y - u * 0.16, r, 2.2, split);
  curve(ctx, ax + u * 0.1, y, fx - u * 0.04, y + u * 0.03, fx, y + u * 0.12, fx + u * 0.09, y + u * 0.16, w, 1.6, split * 0.5);
  dot(ctx, fx, y, u * 0.008, r, split);
  cell(ctx, fx + u * 0.13, y - u * 0.18, u * 0.08, u * 0.042, w, r, e, 0.18);
  cell(ctx, fx + u * 0.13, y + u * 0.18, u * 0.08, u * 0.042, w, r, e * 0.4, -0.2);
  line(ctx, fx + u * 0.2, y - u * 0.18, x + u * 0.39, y - u * 0.28, w, 1.1, 0.2 + split * 0.13);
  line(ctx, fx + u * 0.2, y + u * 0.18, x + u * 0.39, y + u * 0.28, w, 1.1, 0.1);
  text(ctx, 'ARCHAEA', x + u * 0.4, y - u * 0.29, u * 0.02, r, 'left', split);
  text(ctx, 'BACTERIA', x + u * 0.4, y + u * 0.29, u * 0.02, w, 'left', split * 0.38);
  text(ctx, 'ANCESTRAL CELL', ax, y + u * 0.13, u * 0.016, w, 'center', 0.65);
}

function sceneSymbiosis(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string, e: number) {
  const hostX = x - u * 0.02; const enter = smooth(p / 0.68);
  const bx = mix(x + u * 0.36, x + u * 0.015, enter); const by = mix(y - u * 0.1, y + u * 0.02, enter);
  ctx.save(); ctx.shadowColor = r; ctx.shadowBlur = 10 + e * 14; ctx.strokeStyle = w; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(hostX, y, u * 0.25, u * 0.19, -0.1, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0; ctx.strokeStyle = r; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.ellipse(hostX, y, u * 0.232, u * 0.176, -0.1, 0.2, Math.PI * 1.9); ctx.stroke();
  ctx.strokeStyle = w; ctx.beginPath(); ctx.ellipse(hostX - u * 0.04, y + u * 0.02, u * 0.08, u * 0.06, 0.2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.strokeStyle = r; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(bx, by, u * 0.07, u * 0.032, -0.25, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = w; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx - u * 0.04, by); ctx.bezierCurveTo(bx, by - u * 0.025, bx + u * 0.02, by + u * 0.02, bx + u * 0.05, by); ctx.stroke(); ctx.restore();
  const settled = smooth((p - 0.22) / 0.55);
  if (settled > 0.01) {
    mitochondrion(ctx, hostX + u * 0.07, y - u * 0.05, u * 0.07, u * 0.032, r, w, e, settled);
    mitochondrion(ctx, hostX - u * 0.11, y + u * 0.08, u * 0.05, u * 0.024, r, w, e, settled * 0.72);
  }
  curve(ctx, bx - u * 0.04, by, bx - u * 0.11, by - u * 0.12, hostX + u * 0.2, y - u * 0.18, hostX + u * 0.17, y - u * 0.08, r, 1.7, 1 - settled * 0.4);
  text(ctx, 'ARCHAEAL-RELATED HOST', hostX, y + u * 0.25, u * 0.018, w, 'center', 0.76);
  text(ctx, 'BACTERIAL ENDOSYMBIONT', x + u * 0.34, y + u * 0.02, u * 0.015, r, 'center', 1 - settled * 0.5);
  text(ctx, 'MITOCHONDRION', hostX + u * 0.07, y - u * 0.15, u * 0.015, r, 'center', settled);
  line(ctx, x - u * 0.39, y + u * 0.28, x - u * 0.28, y + u * 0.17, w, 1, 0.13);
  text(ctx, 'OTHER BACTERIAL LINEAGES', x - u * 0.38, y + u * 0.33, u * 0.013, w, 'center', 0.13);
}

function sceneColony(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string, e: number) {
  const rad = u * 0.18; const lock = smooth(p * 1.2);
  ctx.save(); ctx.strokeStyle = r; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse(x, y, rad * 1.62, rad * 1.34, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  const cells: Array<[number, number, number]> = [];
  for (let row = -2; row <= 2; row++) for (let col = -2; col <= 2; col++) {
    const d = Math.hypot(row, col); if (d > 2.25) continue;
    const px = x + col * rad * 0.53; const py = y + row * rad * 0.43; cells.push([px, py, d]);
    ctx.save(); ctx.strokeStyle = d < 1 ? r : w; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.arc(px, py, rad * 0.22, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = w; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(px, py, rad * 0.16, 0.3, 5.7); ctx.stroke(); ctx.restore();
    dot(ctx, px, py, rad * 0.035, r, 0.4 + lock * 0.5 + e * 0.1);
  }
  for (let i = 0; i < cells.length - 1; i++) {
    const [ax, ay] = cells[i]; const [bx, by] = cells[i + 1];
    if (Math.hypot(ax - bx, ay - by) < rad * 0.7) line(ctx, ax, ay, bx, by, r, 0.7, 0.08 + lock * 0.18);
  }
  text(ctx, 'SHARED MEMBRANE / CELL ADHESION', x, y + u * 0.25, u * 0.018, w, 'center', lock);
  text(ctx, 'OTHER EUKARYOTIC PATHS', x + u * 0.35, y - u * 0.25, u * 0.014, w, 'center', 0.15);
}

function sceneAxis(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string, e: number) {
  const stretch = smooth(p); const bodyH = mix(u * 0.06, u * 0.1, stretch);
  const left = x - u * 0.34; const right = x + u * 0.34;
  ctx.save(); ctx.strokeStyle = w; ctx.lineWidth = 2.2; ctx.beginPath();
  ctx.moveTo(left + u * 0.1, y); ctx.bezierCurveTo(left + u * 0.17, y - bodyH, right - u * 0.14, y - bodyH * 0.8, right, y);
  ctx.bezierCurveTo(right - u * 0.14, y + bodyH * 0.8, left + u * 0.17, y + bodyH, left + u * 0.1, y); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(left + u * 0.16, y - bodyH * 0.56);
  ctx.bezierCurveTo(x - u * 0.12, y - bodyH * 0.84, x + u * 0.16, y - bodyH * 0.72, right - u * 0.05, y - bodyH * 0.42); ctx.stroke(); ctx.restore();
  ctx.strokeStyle = w; ctx.lineWidth = 1.1;
  for (let i = 0; i < 11; i++) {
    const px = left + u * 0.18 + i * u * 0.045; ctx.beginPath(); ctx.moveTo(px, y - bodyH * 0.4);
    ctx.quadraticCurveTo(px - u * 0.015, y, px, y + bodyH * 0.4); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(left + u * 0.07, y, u * 0.07, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(left + u * 0.1, y - u * 0.02, u * 0.011, 0, Math.PI * 2); ctx.stroke();
  for (const side of [-1, 1]) {
    curve(ctx, x - u * 0.13, y + side * bodyH * 0.4, x - u * 0.19, y + side * bodyH * 0.7, x - u * 0.14, y + side * u * 0.12, x - u * 0.1, y + side * u * 0.14, w, 1.3, 0.72);
    curve(ctx, x + u * 0.11, y + side * bodyH * 0.4, x + u * 0.18, y + side * bodyH * 0.7, x + u * 0.14, y + side * u * 0.12, x + u * 0.1, y + side * u * 0.14, w, 1.3, 0.72);
  }
  text(ctx, 'DORSAL NERVE CORD', x + u * 0.05, y - bodyH - u * 0.07, u * 0.018, r, 'center', 0.78 + e * 0.18);
  text(ctx, 'SPONGE', x - u * 0.37, y - u * 0.3, u * 0.016, w, 'center', 0.14);
  text(ctx, 'CNIDARIAN', x + u * 0.36, y + u * 0.3, u * 0.016, w, 'center', 0.14);
}

function sceneFinLimb(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string, e: number) {
  const land = smooth(p); const rx = u * 0.26; const ry = u * 0.1;
  ctx.save(); ctx.strokeStyle = w; ctx.lineWidth = 2.4; ctx.beginPath();
  ctx.moveTo(x - rx, y); ctx.quadraticCurveTo(x - u * 0.13, y - ry * 1.5, x + u * 0.14, y - ry * 0.8);
  ctx.lineTo(x + rx, y); ctx.quadraticCurveTo(x + u * 0.14, y + ry * 0.9, x - u * 0.13, y + ry * 1.1);
  ctx.quadraticCurveTo(x - rx * 0.9, y + ry * 0.65, x - rx, y); ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.moveTo(x + rx * 0.85, y); ctx.lineTo(x + u * 0.38, y - u * 0.12);
  ctx.lineTo(x + u * 0.36, y); ctx.lineTo(x + u * 0.38, y + u * 0.12); ctx.closePath(); ctx.strokeStyle = w; ctx.lineWidth = 1.8; ctx.stroke();
  for (const lx of [x - u * 0.12, x + u * 0.12]) {
    ctx.save(); ctx.strokeStyle = w; ctx.lineWidth = 1.25; ctx.globalAlpha *= 1 - land * 0.88;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(lx + u * 0.04, y + ry * 0.5); ctx.lineTo(lx - u * (0.05 + i * 0.012), y + u * (0.1 + i * 0.012)); ctx.stroke(); } ctx.restore();
    const len = u * (0.04 + land * 0.17); const spread = u * (0.03 + land * 0.04);
    ctx.save(); ctx.strokeStyle = r; ctx.lineWidth = 2.1; ctx.globalAlpha *= 0.2 + land * 0.8;
    ctx.beginPath(); ctx.moveTo(lx, y + ry * 0.5); ctx.lineTo(lx - spread * 0.25, y + ry * 0.5 + len * 0.62);
    ctx.lineTo(lx - spread, y + ry * 0.5 + len); ctx.moveTo(lx - spread * 0.25, y + ry * 0.5 + len * 0.62);
    ctx.lineTo(lx + spread * 0.7, y + ry * 0.5 + len * 0.96); ctx.stroke();
    for (let toe = 0; toe < 4; toe++) line(ctx, lx - spread * 0.25, y + ry * 0.5 + len * 0.62, lx - spread + toe * spread * 0.56, y + ry * 0.5 + len * 1.04, w, 1.1, land);
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(x - rx + u * 0.025, y - u * 0.01, u * 0.027, 0, Math.PI * 2); ctx.strokeStyle = w; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, 'RAY-FINNED LINE', x - u * 0.35, y + u * 0.3, u * 0.015, w, 'center', 0.13 * (1 - land));
  text(ctx, 'LOBE-FIN → TETRAPOD LIMB', x + u * 0.22, y + u * 0.3, u * 0.015, r, 'center', 0.35 + land * 0.65);
  text(ctx, 'LAMPREY LINE', x - u * 0.35, y - u * 0.31, u * 0.014, w, 'center', 0.12);
  text(ctx, 'JAWED VERTEBRATE', x, y - u * 0.22, u * 0.017, w, 'center', 0.62 + e * 0.18);
}

function mammalSkull(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, w: string, r: string, alpha: number) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = w; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, u * 0.1, u * 0.078, -0.12, -Math.PI * 0.88, Math.PI * 0.6);
  ctx.quadraticCurveTo(x + u * 0.12, y + u * 0.06, x + u * 0.19, y + u * 0.035);
  ctx.lineTo(x + u * 0.15, y + u * 0.085); ctx.lineTo(x + u * 0.02, y + u * 0.09); ctx.quadraticCurveTo(x - u * 0.09, y + u * 0.06, x - u * 0.1, y); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x + u * 0.04, y + u * 0.01, u * 0.035, u * 0.026, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + u * 0.16, y + u * 0.035, u * 0.022, 0.1, Math.PI * 1.7); ctx.stroke();
  for (let i = 0; i < 4; i++) line(ctx, x + u * (0.05 + i * 0.028), y + u * 0.073, x + u * (0.05 + i * 0.028), y + u * 0.091, w, 1);
  ctx.restore();
}
function sceneAmniote(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string) {
  const split = smooth((p - 0.18) / 0.72);
  ctx.save(); ctx.strokeStyle = w; ctx.lineWidth = 2.1; ctx.beginPath(); ctx.ellipse(x - u * 0.02, y, u * 0.16, u * 0.22, 0.16, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x - u * 0.02, y, u * 0.135, u * 0.19, 0.16, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = w; ctx.beginPath(); ctx.ellipse(x, y + u * 0.025, u * 0.075, u * 0.11, -0.35, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  curve(ctx, x + u * 0.1, y - u * 0.11, x + u * 0.23, y - u * 0.25, x + u * 0.29, y - u * 0.27, x + u * 0.37, y - u * 0.28, w, 1.4, split * 0.45);
  curve(ctx, x + u * 0.1, y + u * 0.11, x + u * 0.23, y + u * 0.25, x + u * 0.29, y + u * 0.27, x + u * 0.37, y + u * 0.28, r, 2, split);
  ctx.save(); ctx.globalAlpha *= 0.14 * split; ctx.strokeStyle = w; ctx.lineWidth = 1.5; ctx.beginPath();
  ctx.moveTo(x + u * 0.36, y - u * 0.28); ctx.lineTo(x + u * 0.43, y - u * 0.36); ctx.lineTo(x + u * 0.48, y - u * 0.28); ctx.lineTo(x + u * 0.53, y - u * 0.36); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x + u * 0.46, y - u * 0.39, u * 0.06, u * 0.028, 0.1, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  mammalSkull(ctx, x + u * 0.37, y + u * 0.25, u * 0.72, w, r, split);
  for (let i = 0; i < 10; i++) line(ctx, x + u * (0.32 + i * 0.018), y + u * (0.2 + 0.035 * Math.sin(i * 1.4)), x + u * (0.332 + i * 0.018), y + u * (0.17 + 0.035 * Math.sin(i * 1.4) - p * 0.025), r, 1.1, split * (0.25 + p * 0.6));
  text(ctx, 'SAUROPSID LINE', x + u * 0.43, y - u * 0.45, u * 0.016, w, 'center', 0.13 * split);
  text(ctx, 'SYNAPSID LINE', x + u * 0.41, y + u * 0.37, u * 0.018, r, 'center', split);
  text(ctx, 'AMNIOTIC EGG', x - u * 0.02, y + u * 0.29, u * 0.016, w, 'center', 0.8);
}

function mammal(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, alpha: number, w: string, r: string) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = w; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, u * 0.09, u * 0.052, -0.15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + u * 0.085, y - u * 0.025, u * 0.034, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + u * 0.075, y - u * 0.07, u * 0.02, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x - u * 0.07, y + u * 0.02); ctx.quadraticCurveTo(x - u * 0.17, y + u * 0.08, x - u * 0.19, y + u * 0.01); ctx.stroke();
  for (const lx of [-0.04, 0.055]) { ctx.beginPath(); ctx.moveTo(x + u * lx, y + u * 0.025); ctx.lineTo(x + u * lx - u * 0.02, y + u * 0.095); ctx.lineTo(x + u * lx + u * 0.015, y + u * 0.095); ctx.stroke(); }
  ctx.restore();
}
function human(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, scale: number, w: string, r: string, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.scale(scale, scale); ctx.strokeStyle = w; ctx.lineWidth = 2.7;
  ctx.beginPath(); ctx.arc(0, -u * 0.24, u * 0.066, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-u * 0.025, -u * 0.17); ctx.quadraticCurveTo(-u * 0.09, -u * 0.04, -u * 0.07, u * 0.08);
  ctx.lineTo(-u * 0.045, u * 0.22); ctx.lineTo(-u * 0.085, u * 0.39);
  ctx.moveTo(u * 0.025, -u * 0.17); ctx.quadraticCurveTo(u * 0.095, -u * 0.04, u * 0.07, u * 0.08);
  ctx.lineTo(u * 0.045, u * 0.22); ctx.lineTo(u * 0.09, u * 0.39);
  ctx.moveTo(-u * 0.07, u * 0.08); ctx.lineTo(-u * 0.16, u * 0.23); ctx.lineTo(-u * 0.18, u * 0.36);
  ctx.moveTo(u * 0.07, u * 0.08); ctx.lineTo(u * 0.16, u * 0.23); ctx.lineTo(u * 0.18, u * 0.36); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -u * 0.24, u * 0.047, -1.1, 1.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -u * 0.16); ctx.lineTo(0, u * 0.1); ctx.stroke(); ctx.restore();
}
function primate(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string) {
  const upright = smooth(p);
  curve(ctx, x - u * 0.28, y - u * 0.14, x - u * 0.08, y - u * 0.18, x + u * 0.08, y - u * 0.12, x + u * 0.31, y - u * 0.2, w, 3, 0.8);
  ctx.save(); ctx.translate(x, y); ctx.rotate(mix(-0.62, 0, upright)); ctx.strokeStyle = w; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 0, u * 0.065, u * 0.13, -0.12, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(u * 0.03, -u * 0.16, u * 0.055, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(u * 0.04, -u * 0.16, u * 0.018, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = w; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-u * 0.025, -u * 0.07); ctx.quadraticCurveTo(-u * 0.09, -u * 0.18, -u * 0.15, -u * 0.25); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const fx = -u * 0.15 + (i - 1.5) * u * 0.012;
    curve(ctx, fx, -u * 0.25, fx - u * 0.02, -u * 0.29, fx + u * 0.008, -u * 0.32, fx + u * 0.024, -u * 0.31, r, 1.25, 0.75);
  }
  ctx.beginPath(); ctx.moveTo(u * 0.02, -u * 0.02); ctx.lineTo(u * 0.1, u * 0.1); ctx.lineTo(u * 0.12, u * 0.23);
  ctx.moveTo(u * 0.02, -u * 0.02); ctx.lineTo(-u * 0.04, u * 0.1); ctx.lineTo(-u * 0.06, u * 0.23); ctx.stroke(); ctx.restore();
}
function sceneCanopy(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string) {
  const humanOn = smooth((p - 0.56) / 0.4);
  mammal(ctx, x - u * 0.3, y + u * 0.08, u, 1 - smooth((p - 0.2) / 0.4) * 0.7, w, r);
  primate(ctx, x + u * 0.01, y + u * 0.12, u, p, w, r);
  human(ctx, x + u * 0.34, y + u * 0.02, u * 0.75, 0.7, w, r, humanOn);
  curve(ctx, x - u * 0.26, y + u * 0.08, x - u * 0.06, y - u * 0.22, x + u * 0.12, y - u * 0.22, x + u * 0.3, y - u * 0.2, r, 1.3, 0.3);
  text(ctx, 'EARLY MAMMAL', x - u * 0.3, y + u * 0.22, u * 0.015, w, 'center', 0.7);
  text(ctx, 'GRASPING HAND', x, y - u * 0.31, u * 0.015, r, 'center', 0.8);
  text(ctx, 'HOMININ', x + u * 0.36, y + u * 0.27, u * 0.015, w, 'center', humanOn);
  human(ctx, x + u * 0.42, y - u * 0.05, u * 0.58, 0.66, w, r, 0.11 * (1 - smooth(p)));
}

function finalTree(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, w: string, r: string, p: number) {
  const tx = x - u * 0.15; const ty = y + u * 0.11;
  curve(ctx, x - u * 0.48, y + u * 0.28, x - u * 0.3, y + u * 0.26, tx - u * 0.12, ty + u * 0.13, tx, ty, w, 1.6, 0.58);
  const branches = [
    [-0.02, 0.1, -0.1, -0.04, -0.21, -0.08], [-0.03, 0.06, 0.03, -0.1, 0.1, -0.16],
    [-0.11, 0.13, -0.2, 0.03, -0.31, 0.06], [0.02, 0.01, 0.13, -0.12, 0.22, -0.2],
    [0.04, -0.01, 0.18, 0.02, 0.28, -0.02], [0.13, -0.11, 0.22, -0.21, 0.34, -0.29],
    [0.19, -0.16, 0.3, -0.09, 0.4, -0.12], [0.27, -0.23, 0.36, -0.34, 0.47, -0.31],
    [0.25, -0.2, 0.36, -0.14, 0.47, -0.18], [-0.18, 0.03, -0.28, -0.03, -0.4, -0.11],
    [-0.14, 0.11, -0.25, 0.2, -0.35, 0.23], [0.1, -0.06, 0.19, 0.1, 0.29, 0.12],
  ];
  for (const b of branches) {
    const bx = tx + b[0] * u; const by = ty + b[1] * u;
    curve(ctx, bx, by, bx + b[2] * u, by + b[3] * u, bx + b[4] * u * 0.7, by + b[5] * u * 0.7, bx + b[4] * u, by + b[5] * u, w, 1.1, 0.12);
  }
  curve(ctx, tx, ty, tx + u * 0.1, ty - u * 0.08, x + u * 0.12, y - u * 0.12, x + u * 0.3, y - u * 0.21, r, 2.5, 0.6 + p * 0.4);
  curve(ctx, x + u * 0.3, y - u * 0.21, x + u * 0.38, y - u * 0.24, x + u * 0.42, y - u * 0.24, x + u * 0.47, y - u * 0.25, r, 2.5, 0.95);
  dot(ctx, x + u * 0.47, y - u * 0.25, u * 0.013, r, 1);
  text(ctx, 'MANY LINEAGES / ONE HIGHLIGHTED PATH', x - u * 0.1, y + u * 0.34, u * 0.015, w, 'center', 0.45);
}
function sceneHuman(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, p: number, w: string, r: string) {
  const zoom = mix(1.12, 0.78, smooth(p));
  ctx.save(); ctx.translate(x, y); ctx.scale(zoom, zoom); ctx.translate(-x, -y);
  finalTree(ctx, x, y, u, w, r, p);
  // Skull profile resolves into the upright human figure as the camera pulls back.
  const skullAlpha = 1 - smooth((p - 0.12) / 0.42);
  ctx.save(); ctx.globalAlpha *= skullAlpha; ctx.strokeStyle = w; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x - u * 0.2, y - u * 0.11);
  ctx.bezierCurveTo(x - u * 0.29, y - u * 0.23, x - u * 0.19, y - u * 0.38, x - u * 0.05, y - u * 0.35);
  ctx.bezierCurveTo(x + u * 0.06, y - u * 0.32, x + u * 0.08, y - u * 0.17, x + u * 0.02, y - u * 0.09);
  ctx.lineTo(x + u * 0.09, y - u * 0.03); ctx.lineTo(x + u * 0.06, y + u * 0.06);
  ctx.lineTo(x - u * 0.08, y + u * 0.1); ctx.lineTo(x - u * 0.2, y + u * 0.03); ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = r; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x - u * 0.08, y - u * 0.13, u * 0.05, u * 0.045, 0.2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  human(ctx, x + u * 0.28, y - u * 0.01, u * 0.82, 0.82, w, r, smooth((p - 0.18) / 0.48));
  ctx.restore();
  text(ctx, 'HOMO SAPIENS', x + u * 0.34, y + u * 0.31, u * 0.034, r, 'center', smooth((p - 0.28) / 0.45));
}

function renderTimeline(ctx: CanvasRenderingContext2D, rc: StyleRenderCtx, elapsed: number, u: number, w: string, r: string) {
  const y = rc.my + rc.h - u * 0.04; const x0 = rc.mx + u * 0.025; const x1 = rc.mx + rc.w - u * 0.025;
  const stageIndex = getLifeSimulationStage(elapsed).index;
  line(ctx, x0, y, x1, y, w, 1, 0.22);
  line(ctx, x0, y, mix(x0, x1, clamp(elapsed / LIFE_SIMULATION_DURATION_SEC)), y, r, 2.6, 0.95);
  LIFE_SIMULATION_STAGES.forEach((stage, i) => {
    const px = mix(x0, x1, stage.start / LIFE_SIMULATION_DURATION_SEC);
    dot(ctx, px, y, i === stageIndex ? u * 0.012 : u * 0.006, i === stageIndex ? r : w, i <= stageIndex ? 0.95 : 0.3);
  });
  text(ctx, '0:00', x0, y - u * 0.03, u * 0.014, w, 'left', 0.45);
  text(ctx, '0:55', x1, y - u * 0.03, u * 0.014, w, 'right', 0.45);
}

export function drawLifeSimulation(rc: StyleRenderCtx): void {
  const state = rc.memory<LifeMemory>(() => ({ elapsedSec: 0 }));
  if (rc.previewTimeSec !== undefined) state.elapsedSec = clamp(rc.previewTimeSec, 0, LIFE_SIMULATION_DURATION_SEC);
  else if (rc.isPlaying && rc.dtScale > 0) state.elapsedSec = Math.min(LIFE_SIMULATION_DURATION_SEC, state.elapsedSec + rc.dtScale / 60);

  const elapsed = state.elapsedSec; const stage = getLifeSimulationStage(elapsed); const stageDef = LIFE_SIMULATION_STAGES[stage.index];
  const ctx = rc.ctx; const u = Math.min(rc.w, rc.h); const x = rc.mx + rc.w * 0.5; const y = rc.my + rc.h * 0.49;
  const w = rc.pal.fgHigh; const r = rc.pal.accent;
  const energy = clamp(rc.frame.subEnergy * 0.26 + rc.frame.midEnergy * 0.17 + rc.frame.highEnergy * 0.12 +
    rc.frame.subPulse * 0.2 + rc.frame.clickPulse * 0.13 + rc.frame.rmsLevel * 0.12);
  const pulse = rc.reducedMotion ? energy * 0.28 : energy;
  const kick = rc.beat.kick ? 1 : 0; const snare = rc.beat.snare ? 1 : 0;
  const breathe = Math.sin(elapsed * 1.7) * 0.008;

  // Sparse biological-plate dust; fixed positions keep the export deterministic.
  for (let i = 0; i < 34; i++) {
    const px = rc.mx + (0.08 + ((i * 37) % 83) / 100) * rc.w;
    const py = rc.my + (0.12 + ((i * 19) % 70) / 100) * rc.h;
    dot(ctx, px + Math.sin(elapsed * 0.18 + i) * pulse * u * 0.006, py, Math.max(0.8, u * 0.0022), i % 7 === 0 ? r : w, 0.08 + pulse * 0.05);
  }

  // The 8 scenes blend across their joins rather than cutting abruptly.
  const blend = stage.index < 7 ? smooth((stage.progress - 0.88) / 0.12) : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(1 + breathe + kick * 0.008, 1 + breathe + kick * 0.008); ctx.translate(-x, -y);
  const scenes = [sceneOrigin, sceneSymbiosis, sceneColony, sceneAxis, sceneFinLimb, sceneAmniote, sceneCanopy, sceneHuman] as const;
  if (blend > 0.001) {
    ctx.save(); ctx.globalAlpha *= 1 - blend; scenes[stage.index](ctx, x, y, u, stage.progress, w, r, pulse); ctx.restore();
    ctx.save(); ctx.globalAlpha *= blend; scenes[stage.index + 1](ctx, x, y, u, 0, w, r, pulse); ctx.restore();
  } else scenes[stage.index](ctx, x, y, u, stage.progress, w, r, pulse);
  ctx.restore();

  // Bass expands the active lineage; snare/high-frequency transients draw short signal marks.
  if (kick || rc.frame.subPulse > 0.72) {
    ctx.save(); ctx.strokeStyle = r; ctx.lineWidth = 1.2 + pulse * 1.5; ctx.globalAlpha = 0.12 + pulse * 0.22;
    ctx.beginPath(); ctx.ellipse(x, y, u * (0.22 + pulse * 0.035), u * 0.1, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  if (snare || rc.frame.clickPulse > 0.78) for (let i = 0; i < 5; i++) {
    const px = x - u * 0.3 + i * u * 0.15;
    line(ctx, px, y - u * 0.28, px, y - u * (0.32 + rc.frame.highEnergy * 0.04), r, 1.1, 0.18 + pulse * 0.15);
  }

  const top = rc.my + u * 0.045;
  text(ctx, 'LIFE SIMULATION', rc.mx + u * 0.025, top, u * 0.025, w, 'left', 0.96);
  text(ctx, 'A BRANCHING HISTORY · NOT A LADDER', rc.mx + u * 0.025, top + u * 0.04, u * 0.013, w, 'left', 0.46);
  text(ctx, stageDef.title, rc.mx + rc.w - u * 0.025, top, u * 0.021, r, 'right', 1);
  text(ctx, stageDef.subtitle, x, rc.my + rc.h - u * 0.095, u * 0.014, w, 'center', 0.64);
  const seconds = Math.floor(elapsed);
  text(ctx, String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0'),
    rc.mx + rc.w - u * 0.025, top + u * 0.04, u * 0.016, w, 'right', 0.6);
  renderTimeline(ctx, rc, elapsed, u, w, r);
}
