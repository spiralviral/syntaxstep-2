import type { StyleRenderCtx } from './types';

export interface BlobHunterPoint {
  x: number;
  y: number;
}

export interface BlobHunterTrack {
  id: number;
  offset: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  lastLockedX: number;
  lastLockedY: number;
  phase: number;
  confidence: number;
  locked: boolean;
  transitions: number;
  lostFrames: number;
  trail: BlobHunterPoint[];
}

export interface BlobHunterState {
  seed: number;
  elapsed: number;
  scan: number;
  tracks: BlobHunterTrack[];
}

const TAU = Math.PI * 2;
const BASES: ReadonlyArray<readonly [number, number]> = [
  [0.17, 0.24], [0.43, 0.20], [0.72, 0.27],
  [0.27, 0.69], [0.57, 0.72], [0.84, 0.66], [0.48, 0.47],
];

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

const hash = (value: number): number => {
  const n = Math.sin(value * 127.1 + 311.7) * 43758.5453123;
  return n - Math.floor(n);
};

export function createBlobHunterState(seed: number): BlobHunterState {
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const tracks = BASES.map(([baseX, baseY], index): BlobHunterTrack => {
    const offset = hash(safeSeed * 0.017 + index * 19.71) * TAU;
    return {
      id: 101 + index,
      offset,
      baseX,
      baseY,
      x: baseX,
      y: baseY,
      lastLockedX: baseX,
      lastLockedY: baseY,
      phase: offset,
      confidence: 0.88,
      locked: true,
      transitions: 0,
      lostFrames: 0,
      trail: [],
    };
  });
  return { seed: safeSeed, elapsed: 0, scan: 0, tracks };
}

/** Autonomous multi-frequency motion and synthetic occlusion; no audio input is used. */
export function advanceBlobHunterState(state: BlobHunterState, dtScale: number, bass=0, mid=0, high=0, build=0): void {
  const dt = clamp(dtScale, 0, 8) / 60;
  if (dt <= 0) return;
  state.elapsed += dt;
  state.scan = (state.scan + dt * (0.115 + high * 0.16)) % 1;

  for (let index = 0; index < state.tracks.length; index++) {
    const track = state.tracks[index];
    const t = state.elapsed;
    const a = t * (0.19 + index * 0.013) + track.offset;
    const b = t * (0.31 + index * 0.009) + track.offset * 1.73;
    const c = t * (0.11 + index * 0.006) - track.offset * 0.63;
    const targetX = track.baseX + Math.sin(a) * (0.065 + bass * 0.035) + Math.sin(b * 0.71) * 0.024;
    const targetY = track.baseY + Math.cos(b) * (0.052 + mid * 0.028) + Math.sin(c * 1.31) * 0.027;
    const ease = 1 - Math.pow(0.88, dtScale);
    track.x += (targetX - track.x) * ease;
    track.y += (targetY - track.y) * ease;
    track.phase = a + Math.sin(c) * 0.34;

    const occlusionWave = Math.sin(t * (0.59 + index * 0.041 + high * 0.18) + track.offset * 1.7);
    const occlusion = clamp((occlusionWave - 0.75) / 0.25, 0, 1);
    track.confidence = clamp(
      0.84 + build * 0.09 + Math.sin(t * 0.23 + track.offset) * 0.065 - occlusion * (0.88 + mid * 0.08),
      0.035,
      0.99,
    );

    const nextLocked = track.locked
      ? track.confidence >= 0.39
      : track.confidence >= 0.61;
    if (nextLocked !== track.locked) {
      track.locked = nextLocked;
      track.transitions++;
      if (nextLocked) track.lostFrames = 0;
    }

    if (track.locked) {
      track.lastLockedX = track.x;
      track.lastLockedY = track.y;
      track.lostFrames = 0;
    } else {
      track.lostFrames += dtScale;
    }

    const last = track.trail[track.trail.length - 1];
    if (!last || Math.hypot(track.x - last.x, track.y - last.y) > 0.0015) {
      track.trail.push({ x: track.x, y: track.y });
      if (track.trail.length > 22) track.trail.shift();
    }
  }
}

function strokeLine(
  ctx: CanvasRenderingContext2D,
  points: ReadonlyArray<BlobHunterPoint>,
): void {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index++) {
    ctx.lineTo(points[index].x, points[index].y);
  }
  ctx.stroke();
}

function drawCornerBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  unit: number,
): void {
  const corner = Math.min(width, height) * 0.22;
  ctx.beginPath();
  ctx.moveTo(x, y + corner); ctx.lineTo(x, y); ctx.lineTo(x + corner, y);
  ctx.moveTo(x + width - corner, y); ctx.lineTo(x + width, y); ctx.lineTo(x + width, y + corner);
  ctx.moveTo(x + width, y + height - corner); ctx.lineTo(x + width, y + height); ctx.lineTo(x + width - corner, y + height);
  ctx.moveTo(x + corner, y + height); ctx.lineTo(x, y + height); ctx.lineTo(x, y + height - corner);
  ctx.lineWidth = 1.25 * unit;
  ctx.stroke();
}

function drawCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  track: BlobHunterTrack,
  unit: number,
  foreground: string,
  accent: string,
): void {
  const count = 84;
  ctx.save();
  ctx.globalAlpha = track.locked ? 0.78 : 0.29;
  ctx.fillStyle = foreground;
  ctx.beginPath();
  for (let index = 0; index < count; index++) {
    const angle = index * 2.399963 + track.phase * 0.13;
    const radial = Math.sqrt((index + 0.5) / count);
    const irregular = 0.78 + hash(index * 7.3 + track.id * 11.1) * 0.36;
    const ripple = 1 + 0.12 * Math.sin(angle * 3 + track.phase)
      + 0.075 * Math.cos(angle * 5 - track.phase * 0.7);
    const x = cx + Math.cos(angle) * radius * radial * irregular * ripple;
    const y = cy + Math.sin(angle) * radius * radial * irregular * ripple * 0.78;
    const dot = (index % 13 === 0 ? 2.1 : 1.05) * unit;
    ctx.moveTo(x + dot, y);
    ctx.arc(x, y, dot, 0, TAU);
  }
  ctx.fill();

  for (let ring = 0; ring < 3; ring++) {
    const ringRadius = radius * (0.34 + ring * 0.29);
    ctx.beginPath();
    for (let step = 0; step <= 96; step++) {
      const angle = (step / 96) * TAU;
      const wave = 1 + 0.095 * Math.sin(angle * (3 + ring) + track.phase)
        + 0.055 * Math.cos(angle * (7 - ring) - track.phase * 0.6);
      const x = cx + Math.cos(angle) * ringRadius * wave;
      const y = cy + Math.sin(angle) * ringRadius * wave * 0.78;
      if (step === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.globalAlpha = (track.locked ? 0.20 : 0.11) + ring * 0.045;
    ctx.strokeStyle = ring === 2 ? accent : foreground;
    ctx.lineWidth = (ring === 2 ? 1.25 : 0.75) * unit;
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  unit: number,
  foreground: string,
): void {
  ctx.save();
  ctx.strokeStyle = foreground;
  ctx.globalAlpha = 0.105;
  ctx.lineWidth = 0.65 * unit;
  ctx.beginPath();
  for (let column = 0; column <= 12; column++) {
    const px = x + (width * column) / 12;
    ctx.moveTo(px, y); ctx.lineTo(px, y + height);
  }
  for (let row = 0; row <= 10; row++) {
    const py = y + (height * row) / 10;
    ctx.moveTo(x, py); ctx.lineTo(x + width, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawRegistry(
  ctx: CanvasRenderingContext2D,
  state: BlobHunterState,
  x: number,
  y: number,
  width: number,
  unit: number,
  foreground: string,
  accent: string,
): void {
  const rowHeight = 37 * unit;
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.fillStyle = foreground;
  ctx.font = `600 ${10 * unit}px monospace`;
  ctx.fillText('TRACK REGISTRY', x, y);
  ctx.globalAlpha = 0.48;
  ctx.font = `${8 * unit}px monospace`;
  ctx.fillText('ID / LOCK / CONFIDENCE', x, y + 13 * unit);
  state.tracks.forEach((track, index) => {
    const rowY = y + 36 * unit + index * rowHeight;
    ctx.globalAlpha = track.locked ? 0.9 : 0.54;
    ctx.fillStyle = track.locked ? accent : foreground;
    ctx.font = `600 ${9 * unit}px monospace`;
    ctx.fillText(`#${track.id}`, x, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(track.locked ? 'LOCK' : 'SEARCH', x + width, rowY);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = foreground;
    ctx.font = `${8 * unit}px monospace`;
    ctx.fillText(`X ${track.lastLockedX.toFixed(3)}  Y ${track.lastLockedY.toFixed(3)}`, x, rowY + 12 * unit);
    ctx.fillText(`CONF ${Math.round(track.confidence * 100).toString().padStart(2, '0')}%`, x, rowY + 24 * unit);
    ctx.globalAlpha = 0.18;
    ctx.fillRect(x, rowY + 28 * unit, width, 2 * unit);
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = track.locked ? accent : foreground;
    ctx.fillRect(x, rowY + 28 * unit, width * track.confidence, 2 * unit);
  });
  ctx.restore();
}

export function drawBlobHunter(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, pal } = rc;
  const unit = Math.max(0.52, Math.min(1.2, rc.s));
  const slot = rc.memory<{ seed: number; state: BlobHunterState }>(() => ({
    seed: rc.seedOffset,
    state: createBlobHunterState(rc.seedOffset),
  }));
  if (slot.seed !== rc.seedOffset) {
    slot.seed = rc.seedOffset;
    slot.state = createBlobHunterState(rc.seedOffset);
  }
  advanceBlobHunterState(slot.state, rc.reducedMotion ? rc.dtScale * 0.22 : rc.dtScale, Math.min(1,rc.motion.bass*.65+rc.frame.subEnergy*.25+(rc.choreography?.low??0)*.1), Math.min(1,rc.motion.mid*.65+rc.frame.midEnergy*.25+(rc.choreography?.mid??0)*.1), Math.min(1,rc.motion.high*.65+rc.frame.highEnergy*.25+(rc.choreography?.high??0)*.1), Math.min(1,rc.beat.build+(rc.choreography?.kind==='build'?(rc.choreography?.intensity??0)*.1:0)));
  const state = slot.state;

  const portrait = rc.composition?.profile.layout === 'portrait';
  const panelWidth = portrait ? w - 34 * unit : Math.min(w * 0.31, 208 * unit);
  const gap = 22 * unit;
  const fieldX = mx + 17 * unit;
  const fieldY = my + 55 * unit;
  const fieldWidth = Math.max(40 * unit, portrait ? w - 34 * unit : w - panelWidth - gap - 38 * unit);
  const fieldHeight = Math.max(40 * unit, portrait ? h * 0.62 : h - 94 * unit);
  const panelX = portrait ? fieldX : fieldX + fieldWidth + gap;
  const panelY = portrait ? my + h * 0.75 : my + 76 * unit;

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();

  ctx.fillStyle = pal.fg;
  ctx.globalAlpha = 0.92;
  ctx.font = `600 ${11 * unit}px monospace`;
  ctx.fillText('BH / SPATIAL TRACKER', mx + 17 * unit, my + 21 * unit);
  ctx.globalAlpha = 0.46;
  ctx.font = `${8 * unit}px monospace`;
  ctx.fillText('MULTI-OBJECT CLUSTER ANALYSIS', mx + 17 * unit, my + 35 * unit);
  ctx.textAlign = 'right';
  ctx.fillText(`FIELD 01   /   ${state.tracks.length.toString().padStart(2, '0')} TARGETS`, mx + w - 17 * unit, my + 24 * unit);
  ctx.textAlign = 'left';

  drawGrid(ctx, fieldX, fieldY, fieldWidth, fieldHeight, unit, pal.fg);
  ctx.save();
  ctx.strokeStyle = pal.fg;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1 * unit;
  ctx.setLineDash([3 * unit, 5 * unit]);
  const scanY = fieldY + state.scan * fieldHeight;
  ctx.beginPath();
  ctx.moveTo(fieldX, scanY);
  ctx.lineTo(fieldX + fieldWidth, scanY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  state.tracks.forEach((track, index) => {
    const cx = fieldX + track.x * fieldWidth;
    const cy = fieldY + track.y * fieldHeight;
    const lastX = fieldX + track.lastLockedX * fieldWidth;
    const lastY = fieldY + track.lastLockedY * fieldHeight;
    const radius = (14 + (index % 3) * 3.5) * unit;
    drawCluster(ctx, track.locked ? cx : lastX, track.locked ? cy : lastY,
      radius, track, unit, pal.fg, pal.accent);

    if (track.trail.length > 2) {
      const trailPoints = track.trail.map(point => ({
        x: fieldX + point.x * fieldWidth,
        y: fieldY + point.y * fieldHeight,
      }));
      ctx.save();
      ctx.strokeStyle = pal.fg;
      ctx.globalAlpha = 0.23;
      ctx.lineWidth = 0.8 * unit;
      strokeLine(ctx, trailPoints);
      ctx.restore();
    }

    const boxX = (track.locked ? cx : lastX) - radius * 1.35;
    const boxY = (track.locked ? cy : lastY) - radius * 1.12;
    const boxW = radius * 2.7;
    const boxH = radius * 2.24;
    ctx.save();
    ctx.strokeStyle = track.locked ? pal.accent : pal.fg;
    ctx.globalAlpha = track.locked ? 0.94 : 0.48;
    ctx.setLineDash(track.locked ? [] : [3 * unit, 4 * unit]);
    drawCornerBox(ctx, boxX, boxY, boxW, boxH, unit);
    ctx.setLineDash([]);
    ctx.lineWidth = 0.8 * unit;
    ctx.beginPath();
    ctx.moveTo(track.locked ? cx : lastX, (track.locked ? cy : lastY) - 5 * unit);
    ctx.lineTo(track.locked ? cx : lastX, (track.locked ? cy : lastY) + 5 * unit);
    ctx.moveTo((track.locked ? cx : lastX) - 5 * unit, track.locked ? cy : lastY);
    ctx.lineTo((track.locked ? cx : lastX) + 5 * unit, track.locked ? cy : lastY);
    ctx.stroke();
    ctx.restore();

    const registryY = panelY + 36 * unit + index * 37 * unit;
    const startX = boxX + boxW;
    const startY = track.locked ? cy : lastY;
    ctx.save();
    ctx.strokeStyle = track.locked ? pal.accent : pal.fg;
    ctx.globalAlpha = track.locked ? 0.42 : 0.22;
    ctx.lineWidth = 0.8 * unit;
    if (track.locked) {
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(panelX - 7 * unit, startY);
      ctx.lineTo(panelX - 7 * unit, registryY);
      ctx.lineTo(panelX, registryY);
      ctx.stroke();
    } else {
      // The connector visibly breaks on loss instead of pretending the target is still acquired.
      ctx.setLineDash([2 * unit, 5 * unit]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(startX + 7 * unit, startY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(panelX - 19 * unit, registryY);
      ctx.lineTo(panelX, registryY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(startX + 11 * unit, startY - 3 * unit);
      ctx.lineTo(startX + 17 * unit, startY + 3 * unit);
      ctx.moveTo(startX + 17 * unit, startY - 3 * unit);
      ctx.lineTo(startX + 11 * unit, startY + 3 * unit);
      ctx.stroke();
    }
    ctx.restore();
  });

  ctx.save();
  ctx.strokeStyle = pal.fg;
  ctx.globalAlpha = 0.28;
  ctx.strokeRect(panelX - 10 * unit, my + 55 * unit, panelWidth + 9 * unit, h - 94 * unit);
  ctx.restore();
  drawRegistry(ctx, state, panelX, panelY, panelWidth, unit, pal.fg, pal.accent);

  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = pal.fg;
  ctx.font = `${8 * unit}px monospace`;
  ctx.fillText('LOCK = CONFIRMED POSITION', fieldX, my + h - 17 * unit);
  ctx.textAlign = 'right';
  ctx.fillText('AUTONOMOUS MOTION / NO AUDIO REQUIRED', mx + w - 17 * unit, my + h - 17 * unit);
  ctx.restore();
  ctx.restore();
}
