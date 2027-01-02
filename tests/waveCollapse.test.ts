import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  advanceWaveCollapse,
  createWaveCollapseState,
  getWaveCollapseState,
} from '../src/visuals/styles/waveCollapse';

const create = () => createWaveCollapseState(14, 10, 137);
const runToBuild = () => {
  const state = create();
  for (let frame = 0; frame < 200; frame++) {
    advanceWaveCollapse(state, {
      dtScale: 1, build: 0.7, isPlaying: true, isDrop: false, kick: false, snare: false,
    }, 300);
  }
  return state;
};

const first = runToBuild();
const second = runToBuild();
assert.deepEqual(Array.from(first.tiles), Array.from(second.tiles), 'same seed and audio controls must collapse in the same order');
assert.ok(first.solved >= 98 && first.solved <= 102, 'build should track the share of cells solved');

const completed = advanceWaveCollapse(first, {
  dtScale: 1, build: 0.7, isPlaying: true, isDrop: true, kick: false, snare: false,
}, 300);
assert.equal(completed.solved, completed.tiles.length, 'the drop edge must complete every remaining cell');

const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const opposite = [2, 3, 0, 1];
for (let index = 0; index < completed.tiles.length; index++) {
  const pattern = completed.tiles[index];
  const x = index % completed.cols, y = Math.floor(index / completed.cols);
  for (let direction = 0; direction < 4; direction++) {
    const nx = x + directions[direction][0], ny = y + directions[direction][1];
    if (nx < 0 || ny < 0 || nx >= completed.cols || ny >= completed.rows) continue;
    const neighbor = completed.tiles[ny * completed.cols + nx];
    assert.equal((pattern >> direction) & 1, (neighbor >> opposite[direction]) & 1, 'adjacent wire connectors must match');
  }
}

for (let hit = 0; hit < 24; hit++) {
  advanceWaveCollapse(completed, {
    dtScale: 1, build: 1, isPlaying: true, isDrop: true, kick: true, snare: false,
  }, 300);
}
assert.ok(completed.pulses.length > 0, 'kick events should launch pulses along solved routes');


const fiveMinute = createWaveCollapseState(30, 18, 316);
for (let frame = 0; frame < 300 * 60; frame++) {
  advanceWaveCollapse(fiveMinute, {
    dtScale: 1, build: 0, isPlaying: true, isDrop: false, kick: false, snare: false,
  }, 300);
}
assert.equal(fiveMinute.elapsedFrames, 300 * 60, 'the long-run clock must advance on dtScale');
assert.equal(fiveMinute.solved, fiveMinute.tiles.length, 'the 300-second circuit should finish without a reset');
assert.equal(fiveMinute.solvedIndices.length, fiveMinute.tiles.length, 'the fixed grid must stay bounded and avoid duplicate growth');

let cached: unknown;
const makeContext = (seedOffset: number) => ({
  w: 800, h: 450, seedOffset, dtScale: 1, isPlaying: true,
  beat: { bar: 0, build: 0.5, isDrop: false, kick: false, snare: false },
  memory: <T,>(init: () => T): T => {
    if (cached === undefined) cached = init();
    return cached as T;
  },
}) as unknown as StyleRenderCtx;
const liveA = getWaveCollapseState(makeContext(17), { cells: 90, durationSeconds: 300 });
const liveB = getWaveCollapseState(makeContext(29), { cells: 90, durationSeconds: 300 });
assert.equal(liveB, liveA, 'beat-driven seed shifts must not replace long-lived WFC state');
assert.equal(liveB.seed, 17, 'the project seed remains fixed for the solver lifetime');
assert.ok(liveB.solved > 0, 'the solver should keep progressing after beat-seed changes');

console.log('Wave-collapse tests passed: deterministic constraints, build progress, drop completion, wire pulses and stable long-lived memory.');
