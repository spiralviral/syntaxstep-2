import type { StyleRenderCtx } from './types';
import { hash2 } from './types';

type MazeState = {
  cols: number; rows: number; seen: Uint8Array; stack: number[];
  edges: Array<[number, number]>; steps: number; rule: number;
  wasDrop: boolean; buildAcc: number;
};

/** Seeded rewrite-rule maze: one DFS rewrite per beat, with bounded tail decay. */
export function drawMarkovMaze(rc: StyleRenderCtx): void {
  const portrait = rc.composition?.profile.layout === 'portrait';
  const cols = portrait ? 34 : 52;
  const rows = portrait ? 66 : 34;
  const state = rc.memory<MazeState>(() => {
    const seen = new Uint8Array(cols * rows);
    const start = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
    seen[start] = 1;
    return { cols, rows, seen, stack: [start], edges: [], steps: 0, rule: 0, wasDrop: false, buildAcc: 0 };
  });
  if (state.cols !== cols || state.rows !== rows) {
    state.cols = cols; state.rows = rows; state.seen = new Uint8Array(cols * rows);
    const start = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
    state.seen[start] = 1; state.stack = [start]; state.edges = []; state.steps = 0;
  }
  const step = (): void => {
    const current = state.stack[state.stack.length - 1];
    if (current === undefined) {
      const tail = state.edges.length ? state.edges[state.edges.length - 1][1] : Math.floor(rows / 2) * cols + Math.floor(cols / 2);
      state.stack.push(tail);
      return;
    }
    const x = current % cols;
    const dirs = state.rule % 2 === 0
      ? [x > 0 ? current - 1 : -1, x < cols - 1 ? current + 1 : -1, current - cols, current + cols]
      : [current + cols, x < cols - 1 ? current + 1 : -1, current - cols, x > 0 ? current - 1 : -1];
    const open = dirs.filter((next) => next >= 0 && next < state.seen.length && !state.seen[next]);
    if (open.length) {
      const pick = Math.floor(hash2(state.steps, current, rc.seedOffset + state.rule * 101) * open.length);
      const next = open[pick];
      state.seen[next] = 1;
      state.stack.push(next);
      state.edges.push([current, next]);
    } else {
      state.stack.pop();
    }
    state.steps++;
    const cap = Math.floor(state.seen.length * 0.55);
    while (state.edges.length > cap) {
      const [a] = state.edges.shift()!;
      state.seen[a] = 0;
      state.stack = state.stack.filter((cell) => cell !== a);
    }
  };
  if (rc.isPlaying && !rc.reducedMotion) {
    if (rc.beat.isDrop && !state.wasDrop) state.rule = (state.rule + 1) % 4;
    if (rc.beat.newBeat) step();
    if (rc.beat.kick) for (let i = 0; i < 3; i++) step();
    state.buildAcc += rc.beat.build * rc.dtScale * 0.08;
    while (state.buildAcc >= 1) { state.buildAcc -= 1; step(); }
  }
  state.wasDrop = rc.beat.isDrop;
  const { ctx, mx, my, w, h, pal, s } = rc;
  const cell = Math.min(w / (cols + 2), h / (rows + 2));
  const ox = mx + (w - cols * cell) * 0.5, oy = my + (h - rows * cell) * 0.5;
  ctx.save();
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, cell * 0.12, s * 0.8);
  ctx.lineCap = 'square';
  for (let i = 0; i < state.edges.length; i++) {
    const [a, b] = state.edges[i];
    const ax = ox + (a % cols + 0.5) * cell, ay = oy + (Math.floor(a / cols) + 0.5) * cell;
    const bx = ox + (b % cols + 0.5) * cell, by = oy + (Math.floor(b / cols) + 0.5) * cell;
    ctx.strokeStyle = i > state.edges.length - 24 ? pal.accent : pal.fg;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  ctx.restore();
}
