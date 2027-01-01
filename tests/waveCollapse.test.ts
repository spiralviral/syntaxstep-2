import assert from 'node:assert/strict';
import {
  advanceWaveCollapse,
  createWaveCollapseState,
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
console.log('Wave-collapse tests passed: deterministic constraints, build progress, drop completion and wire pulses.');
