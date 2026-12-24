import type { StyleRenderCtx } from './types';
import { C, PixelCtx, arrow, ditherRgb565, drawBackdrop, dot, label, line, panel, rect } from './lifeSimulationPixelPrimitives';
import { drawEvidencePanel, drawLifeSpecimen } from './lifeSimulationAnatomy';

export interface LifePixelSurface {
  canvas: HTMLCanvasElement | null;
  ctx: PixelCtx | null;
  width: number;
  height: number;
}

const STAGE_TITLES = [
  'CELLULAR ORIGINS',
  'MITOCHONDRIAL ENDOSYMBIOSIS',
  'MULTICELLULAR ORGANISATION',
  'THE CHORDATE BODY PLAN',
  'LOBE FIN TO TETRAPOD LIMB',
  'THE AMNIOTE DIVERGENCE',
  'MAMMAL / PRIMATE / HOMININ',
  'HOMO SAPIENS',
];
const STAGE_NOTES = [
  'MEMBRANE · CHROMOSOME · REPLICATION',
  'ARCHAEAL-RELATED HOST + BACTERIAL PARTNER',
  'ADHESION · POLARITY · CELL SPECIALISATION',
  'DORSAL NEURAL TUBE · NOTOCHORD · SOMITES',
  'HUMERUS · RADIUS / ULNA · DISTAL DIGITS',
  'AMNION · CHORION · SYNAPSID / SAUROPSID',
  'JAW · GRASPING HAND · BIPEDAL PELVIS',
  'A RECENT TIP IN A BRANCHING HISTORY',
];

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

function drawHeader(ctx: PixelCtx, width: number, stage: number, elapsed: number, energy: number): void {
  rect(ctx, 0, 0, width, 25, C.ink);
  label(ctx, 'LIFE / EVOLUTION FIELD GUIDE', 10, 5, 9, C.cream);
  label(ctx, '16-BIT BIOLOGICAL RECORD', width - 10, 6, 7, C.blue1, 'right');
  line(ctx, 8, 23, width - 8, 23, C.blue1);
  rect(ctx, 9, 27, width - 18, 2, C.navy2);
  rect(ctx, 9, 27, (width - 18) * clamp(elapsed / 55), 2, C.orange);
  const pulseW = 3 + Math.round(energy * 7);
  rect(ctx, 9 + (width - 18) * clamp(elapsed / 55) - pulseW / 2, 26, pulseW, 4, C.cream);
  label(ctx, String(stage + 1).padStart(2, '0') + ' / 08', 10, 33, 7, C.orange);
  label(ctx, STAGE_TITLES[stage], 47, 32, 8, C.mint);
}

function drawBranchStrip(ctx: PixelCtx, x: number, y: number, width: number, height: number, stage: number, elapsed: number): void {
  panel(ctx, x, y, width, height, 'BRANCHING LINEAGES');
  const left = x + 12, right = x + width - 12, baseY = y + Math.max(22, height * 0.56);
  line(ctx, left, baseY, right, baseY, C.teal2, 2);
  const span = (right - left) / 7;
  for (let i = 0; i < 8; i++) {
    const nodeX = left + span * i;
    const visible = smooth((elapsed - (i === 0 ? 0 : [0, 6, 12, 18, 24, 32, 40, 48][i])) / 2.5);
    if (visible <= 0) continue;
    const branchColor = i <= stage ? C.mint : C.blue1;
    const dir = i % 2 === 0 ? -1 : 1;
    const reach = Math.max(5, Math.min(12, height * 0.28));
    line(ctx, nodeX, baseY, nodeX + span * 0.26, baseY + dir * reach, branchColor, 1);
    line(ctx, nodeX + span * 0.26, baseY + dir * reach, nodeX + span * 0.52, baseY + dir * reach, branchColor, 1);
    dot(ctx, nodeX, baseY, i === stage ? C.orange : branchColor, i === stage ? 4 : 3);
    label(ctx, String(i + 1).padStart(2, '0'), nodeX, y + height - 11, 6, i === stage ? C.orange : C.blue1, 'center');
  }
  label(ctx, 'NOT TO SCALE', right - 2, y + 5, 6, C.blue1, 'right');
}

function drawFullPhylogeny(ctx: PixelCtx, x: number, y: number, width: number, height: number, elapsed: number): void {
  panel(ctx, x, y, width, height, 'ZOOM OUT / PHYLOGENETIC CONTEXT');
  const lx = x + 10, rx = x + width - 10, top = y + 27, bottom = y + height - 19;
  const mid = y + height * 0.55;
  const reveal = smooth((elapsed - 51) / 4);
  const points = [
    [lx, mid], [x + width * 0.17, mid], [x + width * 0.32, mid],
    [x + width * 0.47, mid], [x + width * 0.62, mid],
    [x + width * 0.76, mid], [x + width * 0.88, mid], [rx, mid],
  ];
  for (let i = 0; i < points.length - 1; i++) {
    const a = smooth((elapsed - (51 + i * 0.36)) / 0.8);
    if (a > 0) line(ctx, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], i === 6 ? C.orange : C.mint, 2);
  }
  const offshoots = [
    [1, -1], [1, 1], [2, -1], [2, 1], [3, -1], [3, 1],
    [4, -1], [4, 1], [5, -1], [5, 1], [6, -1], [6, 1],
  ];
  for (let i = 0; i < offshoots.length; i++) {
    const [at, direction] = offshoots[i];
    const a = smooth((elapsed - (51.1 + i * 0.22)) / 0.65) * reveal;
    if (a <= 0) continue;
    const [sx, sy] = points[at];
    const endX = sx + Math.max(10, width * 0.045);
    const endY = sy + direction * Math.min(height * 0.29, 36);
    line(ctx, sx, sy, endX, endY, C.blue1, 1);
    line(ctx, endX, endY, endX + 5, endY, C.blue1, 1);
  }
  // The eukaryotic branch joins an archaeal-related host lineage and a bacterial endosymbiont.
  const joinX = x + width * 0.32;
  line(ctx, joinX - 10, top + 3, joinX + 4, mid, C.orange, 2);
  label(ctx, 'BACTERIA', x + width * 0.12, top + 2, 6, C.blue1, 'center');
  label(ctx, 'ARCHAEA', x + width * 0.12, bottom - 8, 6, C.mint, 'center');
  label(ctx, 'EUKARYOTES', x + width * 0.38, top + 2, 6, C.cream, 'center');
  label(ctx, 'ANIMALS', x + width * 0.56, bottom - 8, 6, C.mint, 'center');
  label(ctx, 'TETRAPODS', x + width * 0.72, top + 2, 6, C.blue1, 'center');
  label(ctx, 'MAMMALS', x + width * 0.84, bottom - 8, 6, C.mint, 'center');
  label(ctx, 'H. SAPIENS', rx - 1, mid - 15, 6, C.orange, 'right');
  dot(ctx, rx, mid, C.orange, 5);
}

function drawFooter(ctx: PixelCtx, width: number, height: number, elapsed: number, energy: number, audioReactive: boolean): void {
  const y = height - 13;
  line(ctx, 9, y - 3, width - 9, y - 3, C.blue1);
  label(ctx, 'CELL → EUKARYOTE → ANIMAL → CHORDATE → TETRAPOD → MAMMAL → HUMAN', 10, y, 6, C.pale);
  const status = audioReactive ? 'AUDIO LINK / ACTIVE' : 'AUDIO LINK / IDLE';
  label(ctx, status, width - 10, y, 6, energy > 0.72 ? C.orange : C.blue1, 'right');
  label(ctx, '00:' + String(Math.floor(elapsed)).padStart(2, '0') + ' / 00:55', width - 10, 5, 7, C.cream, 'right');
}

function drawFinalHumanInset(ctx: PixelCtx, x: number, y: number, w: number, h: number): void {
  panel(ctx, x, y, w, h, 'TERMINAL BRANCH');
  const cx = x + w * 0.5, cy = y + h * 0.56;
  const head = Math.max(4, Math.min(9, h * 0.09));
  ctx.fillStyle = C.mint;
  ctx.beginPath();
  ctx.arc(cx, cy - h * 0.24, head, 0, Math.PI * 2);
  ctx.fill();
  rect(ctx, cx - 4, cy - h * 0.15, 8, h * 0.25, C.teal1);
  line(ctx, cx, cy - h * 0.16, cx, cy + h * 0.15, C.cream, 2);
  line(ctx, cx, cy - h * 0.08, cx - w * 0.12, cy + h * 0.03, C.pale, 2);
  line(ctx, cx, cy - h * 0.08, cx + w * 0.12, cy + h * 0.03, C.pale, 2);
  line(ctx, cx, cy + h * 0.14, cx - w * 0.07, cy + h * 0.36, C.orange, 2);
  line(ctx, cx, cy + h * 0.14, cx + w * 0.07, cy + h * 0.36, C.orange, 2);
  label(ctx, 'ONE LIVING TIP', cx, y + h - 12, 6, C.orange, 'center');
}

export function drawLifePixelFrame(
  rc: StyleRenderCtx,
  surface: LifePixelSurface,
  elapsed: number,
  stage: { index: number; progress: number; title: string; subtitle: string },
  cameraScale: number,
): void {
  const shortEdge = Math.max(1, Math.min(rc.w, rc.h));
  const pixelScale = 320 / shortEdge;
  const width = Math.max(160, Math.round(rc.w * pixelScale));
  const height = Math.max(160, Math.round(rc.h * pixelScale));
  if (!surface.canvas || !surface.ctx) {
    surface.canvas = document.createElement('canvas');
    surface.ctx = surface.canvas.getContext('2d', { alpha: false });
    if (!surface.ctx) return;
  }
  if (surface.width !== width || surface.height !== height) {
    surface.width = width;
    surface.height = height;
    surface.canvas.width = width;
    surface.canvas.height = height;
    surface.ctx = surface.canvas.getContext('2d', { alpha: false });
    if (!surface.ctx) return;
  }
  const ctx = surface.ctx;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  const energy = clamp(
    rc.frame.subEnergy * 0.28 + rc.frame.midEnergy * 0.19 +
    rc.frame.highEnergy * 0.12 + rc.frame.subPulse * 0.18 +
    rc.frame.clickPulse * 0.10 + rc.frame.rmsLevel * 0.13
  );
  const phase = elapsed * 1.1 + rc.phase * 0.12;
  drawBackdrop(ctx, width, height, phase);
  drawHeader(ctx, width, stage.index, elapsed, energy);

  const landscape = width > height * 0.92;
  const pullback = stage.index === 7 && elapsed >= 51;
  const headerHeight = 44;
  const footerHeight = 18;
  if (landscape) {
    const treeHeight = 42;
    const areaY = headerHeight;
    const areaH = height - headerHeight - footerHeight - treeHeight - 6;
    const margin = 8;
    const gap = 7;
    const evidenceW = Math.max(112, Math.round(width * 0.29));
    const specimenW = width - margin * 2 - gap - evidenceW;
    const specimenX = margin;
    const specimenY = areaY;
    if (pullback) {
      drawFullPhylogeny(ctx, specimenX, specimenY, specimenW, areaH, elapsed);
      drawFinalHumanInset(ctx, specimenX + specimenW + gap, specimenY, evidenceW, areaH);
    } else {
      panel(ctx, specimenX, specimenY, specimenW, areaH, 'SPECIMEN / ACTIVE TRANSITION');
      const size = Math.min(specimenW * 0.29, areaH * 0.41) * cameraScale;
      const cx = specimenX + specimenW * 0.51;
      const cy = specimenY + areaH * 0.45;
      drawLifeSpecimen(ctx, stage.index, cx, cy, size, stage.progress, phase, energy);
      // Beat energy animates specimen highlights, not evolutionary morphology.
      if (energy > 0.76) {
        line(ctx, specimenX + 10, specimenY + areaH - 18, specimenX + 22 + energy * 18, specimenY + areaH - 18, C.orange, 2);
        dot(ctx, cx + size * 0.7, cy - size * 0.42, C.cream, 3);
      }
      panel(ctx, specimenX + specimenW + gap, specimenY, evidenceW, areaH, 'ANATOMY DETAIL');
      label(ctx, stage.subtitle.toUpperCase(), specimenX + specimenW + gap + 7, specimenY + 22, 6, C.blue1);
      drawEvidencePanel(ctx, specimenX + specimenW + gap + 4, specimenY + 35, evidenceW - 8, areaH - 42, stage.index, stage.progress);
    }
    drawBranchStrip(ctx, margin, height - footerHeight - treeHeight, width - margin * 2, treeHeight, stage.index, elapsed);
  } else {
    const margin = 8;
    const specimenY = headerHeight;
    const treeHeight = Math.max(76, Math.round(height * 0.19));
    const evidenceHeight = Math.max(86, Math.round(height * 0.19));
    const gap = 5;
    const specimenH = height - specimenY - footerHeight - treeHeight - evidenceHeight - gap * 2;
    const specimenW = width - margin * 2;
    if (pullback) {
      drawFullPhylogeny(ctx, margin, specimenY, specimenW, specimenH + evidenceHeight + gap, elapsed);
    } else {
      panel(ctx, margin, specimenY, specimenW, specimenH, 'SPECIMEN / ACTIVE TRANSITION');
      const size = Math.min(specimenW * 0.37, specimenH * 0.38) * cameraScale;
      drawLifeSpecimen(ctx, stage.index, width * 0.5, specimenY + specimenH * 0.48, size, stage.progress, phase, energy);
      panel(ctx, margin, specimenY + specimenH + gap, specimenW, evidenceHeight, 'ANATOMY DETAIL');
      drawEvidencePanel(ctx, margin + 4, specimenY + specimenH + gap + 18, specimenW - 8, evidenceHeight - 22, stage.index, stage.progress);
    }
    if (!pullback) drawFinalHumanInset(ctx, margin, specimenY + specimenH + gap + evidenceHeight + gap, 70, 28);
    drawBranchStrip(ctx, margin + 76, specimenY + specimenH + gap + evidenceHeight + gap, specimenW - 76, treeHeight - 2, stage.index, elapsed);
  }
  drawFooter(ctx, width, height, elapsed, energy, rc.isPlaying);
  // Ordered Bayer conversion to RGB565 is the actual 16-bit colour pass.
  ditherRgb565(ctx, width, height);
  rc.ctx.save();
  rc.ctx.imageSmoothingEnabled = false;
  rc.ctx.drawImage(surface.canvas, rc.mx, rc.my, rc.w, rc.h);
  rc.ctx.restore();
}
