import type { StyleRenderCtx } from './types';
import { hash2 } from './types';

type Body = { x: number; y: number; row: number; angle: number; velocity: number; fallen: boolean };
type PhysicsState = { bodies: Body[]; accumulator: number; wasDrop: boolean; dropAge: number; lastBar: number; count: number };

/** Fixed-60Hz domino chain with bounded bodies and phrase-length recovery. */
export function drawDominoPhysics(rc: StyleRenderCtx): void {
  const portrait = rc.composition?.profile.layout === 'portrait';
  const state = rc.memory<PhysicsState>(() => ({
    bodies: [], accumulator: 0, wasDrop: false, dropAge: 0, lastBar: rc.beat.bar, count: 0
  }));
  const maxBodies = 300;
  const desired = Math.min(maxBodies, 100 + Math.round(rc.beat.build * 150));
  while (state.bodies.length < desired) {
    const i = state.bodies.length;
    const cols = portrait ? 10 : 20;
    const row = Math.floor(i / cols), col = i % cols;
    state.bodies.push({
      x: col, y: row, row, angle: 0, velocity: 0, fallen: false
    });
  }
  if (state.bodies.length > desired) state.bodies.length = desired;
  if (rc.isPlaying && !rc.reducedMotion) {
    if (rc.beat.isDrop && !state.wasDrop) {
      state.dropAge = 0;
      for (let row = 0; row < (portrait ? 15 : 8); row++) {
        const first = state.bodies.find((body) => body.row === row);
        if (first) first.velocity = 0.19 + rc.motion.bass * 0.11;
      }
    }
    if (rc.beat.bar !== state.lastBar) {
      if (rc.beat.bar % 4 === 0 && state.dropAge > 0) state.dropAge = Math.max(state.dropAge, 1);
      state.lastBar = rc.beat.bar;
    }
    state.accumulator += Math.max(0, Math.min(8, rc.dtScale));
    while (state.accumulator >= 1) {
      state.accumulator -= 1;
      state.dropAge += 1;
      for (let i = 0; i < state.bodies.length; i++) {
        const body = state.bodies[i];
        const next = state.bodies[i + 1];
        if (next && next.row === body.row && body.angle > 0.28 && !next.fallen) {
          next.velocity = Math.max(next.velocity, 0.17 + rc.motion.low * 0.08);
          next.fallen = true;
        }
        body.velocity += (body.fallen ? 0.004 : 0) - body.angle * 0.018;
        body.velocity *= 0.985;
        body.angle = Math.max(0, Math.min(1.32, body.angle + body.velocity));
      }
      if (state.dropAge > rc.beat.beatsPerBar * 16) {
        const recovery = Math.min(1, (state.dropAge - rc.beat.beatsPerBar * 16) / (rc.beat.beatsPerBar * 16));
        for (const body of state.bodies) {
          body.angle *= 1 - recovery * 0.025;
          body.velocity *= 1 - recovery * 0.035;
          if (body.angle < 0.035) { body.angle = 0; body.velocity = 0; body.fallen = false; }
        }
        if (state.bodies.every((body) => body.angle === 0)) state.dropAge = 0;
      }
    }
  }
  state.wasDrop = rc.beat.isDrop;
  const { ctx, mx, my, w, h, pal, s } = rc;
  ctx.save();
  ctx.fillStyle = pal.bg;
  ctx.fillRect(mx, my, w, h);
  const cols = portrait ? 10 : 20;
  const rows = Math.ceil(state.bodies.length / cols);
  const cellW = w / cols, cellH = h / (rows + 1);
  const bw = Math.max(2, cellW * 0.22), bh = cellH * 0.72;
  for (let i = 0; i < state.bodies.length; i++) {
    const body = state.bodies[i];
    const x = mx + (i % cols + 0.5) * cellW;
    const y = my + (body.row + 0.86) * cellH;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(body.angle * (i % cols % 2 === 0 ? 1 : -1));
    ctx.fillStyle = body.angle > 0.12 && body.angle < 1.15 ? pal.accent : pal.fg;
    ctx.fillRect(-bw * 0.5, -bh, bw, bh);
    ctx.strokeStyle = pal.bg;
    ctx.lineWidth = Math.max(0.6, s * 0.7);
    ctx.strokeRect(-bw * 0.5, -bh, bw, bh);
    ctx.restore();
  }
  ctx.restore();
}
