import type { StyleRenderCtx } from './types';
import { hash2 } from './types';

type RidgeRow = { values: Float32Array; red: boolean };
type RidgeState = { rows: RidgeRow[]; offset: number; wasDrop: boolean; serial: number };

/** Tempo-scrolled ink terrain. Existing ridge profiles are immutable once spawned. */
export function drawShanShuiRidgePlot(rc: StyleRenderCtx): void {
  const portrait = rc.composition?.profile.layout === 'portrait';
  const rowCount = portrait ? 42 : 64;
  const samples = 80;
  const state = rc.memory<RidgeState>(() => ({ rows: [], offset: 0, wasDrop: false, serial: 0 }));
  const makeRow = (red: boolean): RidgeRow => {
    const serial = state.serial++;
    const values = new Float32Array(samples + 1);
    const peaks = 2 + Math.floor(hash2(serial, 1, rc.seedOffset) * 4);
    const bassLift = rc.motion.bass * 0.42;
    for (let i = 0; i <= samples; i++) {
      const x = i / samples;
      let height = 0;
      for (let p = 0; p < peaks; p++) {
        const centre = 0.08 + hash2(serial, p + 2, rc.seedOffset) * 0.84;
        const width = 0.025 + hash2(serial, p + 8, rc.seedOffset) * 0.11;
        const amp = 0.08 + hash2(serial, p + 14, rc.seedOffset) * 0.28 + bassLift;
        const d = (x - centre) / width;
        height += amp * Math.exp(-d * d * 1.7);
      }
      values[i] = Math.min(0.72, height);
    }
    return { values, red };
  };
  if (!state.rows.length) for (let i = 0; i < rowCount; i++) state.rows.push(makeRow(false));
  const drop = rc.beat.isDrop && !state.wasDrop;
  if (rc.isPlaying && !rc.reducedMotion) {
    if (rc.beat.newBeat) {
      state.rows.shift();
      state.rows.push(makeRow(drop));
      state.offset = 0;
    } else {
      state.offset = rc.beat.phase;
    }
  }
  if (drop && state.rows.length) state.rows[state.rows.length - 1].red = true;
  state.wasDrop = rc.beat.isDrop;
  const frame = rc.composition?.frame;
  const mx = frame?.x ?? rc.mx, my = frame?.y ?? rc.my;
  const w = frame?.width ?? rc.w, h = frame?.height ?? rc.h;
  const rowGap = h * (portrait ? 0.022 : 0.018);
  const baseY = my + h * (portrait ? 0.19 : 0.14);
  const xStart = mx + w * 0.035, xSpan = w * 0.93;
  const ampScale = rowGap * (portrait ? 6.2 : 7.8);
  const ctx = rc.ctx;
  ctx.save();
  ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  for (let r = 0; r < state.rows.length; r++) {
    const row = state.rows[r];
    const y = baseY + (r - state.offset) * rowGap;
    const path = new Path2D();
    path.moveTo(xStart, y + rowGap * 0.45);
    for (let i = 0; i <= samples; i++) {
      const x = xStart + (i / samples) * xSpan;
      path.lineTo(x, y - row.values[i] * ampScale);
    }
    path.lineTo(xStart + xSpan, y + rowGap * 0.45);
    path.closePath();
    ctx.fillStyle = rc.pal.bg;
    ctx.fill(path);
    ctx.strokeStyle = row.red ? rc.pal.accent : rc.pal.fg;
    ctx.lineWidth = Math.max(1, rc.s * (r > state.rows.length - 5 ? 1.8 : 1.05));
    ctx.stroke(path);
  }
  if (drop) {
    const sunR = Math.min(w, h) * (portrait ? 0.045 : 0.065);
    ctx.fillStyle = rc.pal.accent;
    ctx.beginPath();
    ctx.arc(mx + w * 0.5, my + h * (portrait ? 0.11 : 0.09), sunR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
