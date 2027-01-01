import { hash2 } from './types';
import type { StyleRenderCtx } from './types';

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const OPPOSITE = [2, 3, 0, 1] as const;
const ALL = 0xffff;
const popcount = (value: number): number => {
  let bits = value, count = 0;
  while (bits) { bits &= bits - 1; count++; }
  return count;
};
const bit = (pattern: number, direction: number): number => (pattern >> direction) & 1;
const COMPAT = Array.from({ length: 4 }, (_, direction) =>
  Array.from({ length: 16 }, (_, pattern) => {
    let mask = 0;
    for (let other = 0; other < 16; other++) {
      if (bit(pattern, direction) === bit(other, OPPOSITE[direction])) mask |= 1 << other;
    }
    return mask;
  }),
);

export interface WaveCollapseOptions {
  cells: number;
  durationSeconds: number;
}
export interface WavePulse {
  cell: number;
  entry: number;
  exit: number;
  progress: number;
  age: number;
  seed: number;
  steps: number;
}
export interface WaveCollapseState {
  cols: number;
  rows: number;
  seed: number;
  domains: Uint16Array;
  tiles: Int8Array;
  solvedIndices: number[];
  frontier: number[];
  frontierFlags: Uint8Array;
  solved: number;
  elapsedFrames: number;
  wasDrop: boolean;
  pulseCount: number;
  pulses: WavePulse[];
}
export interface WaveCollapseControls {
  dtScale: number;
  build: number;
  isPlaying: boolean;
  isDrop: boolean;
  kick: boolean;
  snare: boolean;
}

export function createWaveCollapseState(cols: number, rows: number, seed: number): WaveCollapseState {
  const count = cols * rows;
  return {
    cols, rows, seed,
    domains: new Uint16Array(count).fill(ALL),
    tiles: new Int8Array(count).fill(-1),
    solvedIndices: [],
    frontier: [Math.floor(rows / 2) * cols + Math.floor(cols / 2)],
    frontierFlags: new Uint8Array(count),
    solved: 0,
    elapsedFrames: 0,
    wasDrop: false,
    pulseCount: 0,
    pulses: [],
  };
}

const neighborAt = (index: number, direction: number, cols: number, rows: number): number => {
  const x = index % cols, y = Math.floor(index / cols);
  const nx = x + DIRS[direction][0], ny = y + DIRS[direction][1];
  return nx < 0 || ny < 0 || nx >= cols || ny >= rows ? -1 : ny * cols + nx;
};

const supportedDomain = (state: WaveCollapseState, index: number): number => {
  let domain = state.domains[index] || ALL;
  for (let direction = 0; direction < 4; direction++) {
    const neighbor = neighborAt(index, direction, state.cols, state.rows);
    if (neighbor < 0) continue;
    const neighborTile = state.tiles[neighbor];
    if (neighborTile >= 0) {
      domain &= COMPAT[direction][neighborTile];
      continue;
    }
    const neighborDomain = state.domains[neighbor] || ALL;
    let supported = 0;
    for (let pattern = 0; pattern < 16; pattern++) {
      if ((domain & (1 << pattern)) && (COMPAT[direction][pattern] & neighborDomain)) supported |= 1 << pattern;
    }
    domain &= supported;
  }
  return domain || state.domains[index] || ALL;
};

const chooseCell = (state: WaveCollapseState): { index: number; domain: number } | null => {
  if (state.frontier.length === 0) {
    const remaining = state.tiles.findIndex((tile) => tile < 0);
    if (remaining < 0) return null;
    state.frontier.push(remaining);
    state.frontierFlags[remaining] = 1;
  }
  let bestEntropy = 17, bestPriority = Infinity, best = -1, bestDomain = 0;
  for (const index of state.frontier) {
    const domain = supportedDomain(state, index);
    const entropy = popcount(domain);
    const priority = hash2(index, state.solved, state.seed);
    if (entropy < bestEntropy || (entropy === bestEntropy && priority < bestPriority)) {
      best = index; bestEntropy = entropy; bestPriority = priority; bestDomain = domain;
      if (entropy === 1) break;
    }
  }
  return best < 0 ? null : { index: best, domain: bestDomain };
};

const choosePattern = (domain: number, state: WaveCollapseState, index: number): number => {
  const choices: number[] = [];
  for (let pattern = 0; pattern < 16; pattern++) if (domain & (1 << pattern)) choices.push(pattern);
  return choices[Math.min(choices.length - 1, Math.floor(hash2(index, state.solved + 1, state.seed) * choices.length))] ?? 0;
};

const collapseOne = (state: WaveCollapseState): boolean => {
  const choice = chooseCell(state);
  if (!choice) return false;
  const pattern = choosePattern(choice.domain, state, choice.index);
  state.tiles[choice.index] = pattern;
  state.domains[choice.index] = 1 << pattern;
  const frontierIndex = state.frontier.indexOf(choice.index);
  if (frontierIndex >= 0) state.frontier.splice(frontierIndex, 1);
  state.frontierFlags[choice.index] = 0;
  state.solvedIndices.push(choice.index);
  state.solved++;
  for (let direction = 0; direction < 4; direction++) {
    const neighbor = neighborAt(choice.index, direction, state.cols, state.rows);
    if (neighbor < 0 || state.tiles[neighbor] >= 0) continue;
    state.domains[neighbor] &= COMPAT[direction][pattern];
    if (state.domains[neighbor] === 0) state.domains[neighbor] = COMPAT[direction][pattern] || ALL;
    if (state.frontierFlags[neighbor] === 0) {
      state.frontierFlags[neighbor] = 1;
      state.frontier.push(neighbor);
    }
  }
  return true;
};

const addPulse = (state: WaveCollapseState): void => {
  if (!state.solvedIndices.length) return;
  const index = Math.floor(hash2(state.pulseCount++, state.solved, state.seed) * state.solvedIndices.length);
  const cell = state.solvedIndices[index];
  const pattern = state.tiles[cell];
  const exits = [0, 1, 2, 3].filter((direction) => bit(pattern, direction) === 1);
  if (!exits.length) return;
  const exit = exits[Math.floor(hash2(cell, state.pulseCount, state.seed) * exits.length)];
  state.pulses.push({ cell, entry: 4, exit, progress: 0, age: 0, seed: state.pulseCount, steps: 0 });
  if (state.pulses.length > 16) state.pulses.shift();
};

const advancePulses = (state: WaveCollapseState, dtScale: number): void => {
  state.pulses = state.pulses.filter((pulse) => {
    pulse.progress += dtScale * 0.075;
    pulse.age += dtScale;
    if (pulse.age > 900 || pulse.steps > 24) return false;
    if (pulse.progress < 1) return true;
    const next = neighborAt(pulse.cell, pulse.exit, state.cols, state.rows);
    if (next < 0 || state.tiles[next] < 0) return false;
    const entry = OPPOSITE[pulse.exit];
    const exits = [0, 1, 2, 3].filter((direction) =>
      direction !== entry && bit(state.tiles[next], direction) === 1,
    );
    if (!exits.length) return false;
    pulse.cell = next;
    pulse.entry = entry;
    pulse.exit = exits[Math.floor(hash2(pulse.seed, pulse.steps, state.seed) * exits.length)];
    pulse.progress -= 1;
    pulse.steps++;
    return true;
  });
};

/** Seeded entropy selection with local edge propagation; no frame-time randomness. */
export function advanceWaveCollapse(
  state: WaveCollapseState,
  controls: WaveCollapseControls,
  durationSeconds: number,
): WaveCollapseState {
  const dt = Math.max(0, Math.min(8, controls.dtScale));
  if (controls.isPlaying) state.elapsedFrames += dt;
  const dropEdge = controls.isDrop && !state.wasDrop;
  const durationFrames = Math.max(1, durationSeconds * 60);
  const progress = Math.max(
    Math.max(0, Math.min(1, controls.build)),
    Math.min(1, state.elapsedFrames / durationFrames),
  );
  const target = dropEdge ? state.tiles.length : Math.ceil(state.tiles.length * progress);
  const budget = dropEdge ? state.tiles.length : dt > 0 ? Math.max(1, Math.min(8, Math.ceil(dt * 4))) : 0;
  let steps = 0;
  while (state.solved < target && steps < budget) {
    if (!collapseOne(state)) break;
    steps++;
  }
  if (controls.kick || controls.snare) addPulse(state);
  advancePulses(state, dt);
  state.wasDrop = controls.isDrop;
  return state;
}

export function getWaveCollapseState(rc: StyleRenderCtx, options: WaveCollapseOptions): WaveCollapseState {
  const aspect = Math.max(0.35, Math.min(3.2, rc.w / Math.max(1, rc.h)));
  const portrait = rc.composition?.profile.layout === 'portrait';
  const cols = Math.max(6, Math.round(Math.sqrt(options.cells * aspect) * (portrait ? 0.92 : 1)));
  const rows = Math.max(6, Math.ceil(options.cells / cols));
  const state = rc.memory(() => createWaveCollapseState(cols, rows, rc.seedOffset));
  // Engine seed changes on beat events; rc.memory already resets for a real patch-seed change.
  // Do not mistake beatSeedShift for a new project seed or the five-minute solver would restart.
  if (state.cols !== cols || state.rows !== rows) {
    return Object.assign(state, createWaveCollapseState(cols, rows, rc.seedOffset));
  }
  return advanceWaveCollapse(state, {
    dtScale: rc.dtScale,
    build: rc.beat.build,
    isPlaying: rc.isPlaying,
    isDrop: rc.beat.isDrop,
    kick: rc.beat.kick,
    snare: rc.beat.snare,
  }, options.durationSeconds);
}

export function drawWaveCollapseRoutes(rc: StyleRenderCtx, state: WaveCollapseState, strokeScale = 1): void {
  const { ctx, mx, my, w, h, pal, s } = rc;
  const cw = w / state.cols, ch = h / state.rows;
  const half = Math.min(cw, ch) * 0.46;
  const white = new Path2D(), red = new Path2D(), vias = new Path2D();
  for (const index of state.solvedIndices) {
    const pattern = state.tiles[index];
    const x = mx + (index % state.cols + 0.5) * cw;
    const y = my + (Math.floor(index / state.cols) + 0.5) * ch;
    const path = hash2(index, 7, state.seed) > 0.78 ? red : white;
    let degree = 0;
    for (let direction = 0; direction < 4; direction++) {
      if (!bit(pattern, direction)) continue;
      degree++;
      const dx = DIRS[direction][0], dy = DIRS[direction][1];
      path.moveTo(x, y);
      path.lineTo(x + dx * half, y + dy * half);
    }
    if (degree === 1) vias.arc(x, y, Math.max(1.2, half * 0.2), 0, Math.PI * 2);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = pal.fg; ctx.lineWidth = Math.max(1, (1.1 + rc.motion.bass * 1.6) * s * strokeScale); ctx.stroke(white);
  ctx.strokeStyle = pal.accent; ctx.lineWidth = Math.max(1.3, (1.3 + rc.motion.bass * 1.8) * s * strokeScale); ctx.stroke(red);
  ctx.strokeStyle = pal.accent; ctx.lineWidth = Math.max(1, s); ctx.stroke(vias);
  for (const pulse of state.pulses) {
    const col = pulse.cell % state.cols, row = Math.floor(pulse.cell / state.cols);
    const cx = mx + (col + 0.5) * cw, cy = my + (row + 0.5) * ch;
    const entry = pulse.entry === 4 ? [0, 0] : DIRS[pulse.entry];
    const exit = DIRS[pulse.exit];
    const ax = cx + entry[0] * half, ay = cy + entry[1] * half;
    const bx = cx + exit[0] * half, by = cy + exit[1] * half;
    const px = ax + (bx - ax) * pulse.progress, py = ay + (by - ay) * pulse.progress;
    ctx.fillStyle = pal.accent;
    ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, 2.8 * s), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
