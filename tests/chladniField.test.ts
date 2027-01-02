import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  chladniShock,
  createChladniState,
  getChladniState,
} from '../src/visuals/styles/chladniField';

const initialA = createChladniState(180, 364, 1, 0.1, 0.2, 'plate');
const initialB = createChladniState(180, 364, 1, 0.1, 0.2, 'plate');
assert.deepEqual(initialA.grains, initialB.grains, 'same seed must reproduce identical grains');
assert.equal(createChladniState(1200, 1, 0, 0.4, 0.6, 'plate').grains.length, 900, 'particle count must stay capped');

let stored: unknown;
let bar = 1, newBar = false, isDrop = false, beatInBar = 0, phase = 0;
let low = 0.1, mid = 0.2;
const makeContext = () => ({
  w: 1920, h: 1080, mx: 0, my: 0, seedOffset: 364, isPlaying: true, dtScale: 1,
  beat: { bar, newBar, isDrop, beatInBar, phase, beatsPerBar: 4 },
  motion: { low, mid, bass: low },
  memory: <T,>(init: () => T): T => {
    if (stored === undefined) stored = init();
    return stored as T;
  },
}) as unknown as StyleRenderCtx;

const state = getChladniState(makeContext(), { particles: 180, variant: 'plate' });
const modes = [state.modeL, state.modeM, state.modeN];
low = 0.9; mid = 0.8;
const sameBar = getChladniState(makeContext(), { particles: 180, variant: 'plate' });
assert.deepEqual([sameBar.modeL, sameBar.modeM, sameBar.modeN], modes, 'wave numbers must remain fixed between bar lines');
bar = 2; newBar = true;
const nextBar = getChladniState(makeContext(), { particles: 180, variant: 'plate' });
assert.notDeepEqual([nextBar.modeL, nextBar.modeM, nextBar.modeN], modes, 'bass and mids should select new modes on a bar line');
const beforeDrop = nextBar.grains.map((grain) => [grain.vx, grain.vy]);
isDrop = true; newBar = false;
const dropped = getChladniState(makeContext(), { particles: 180, variant: 'plate' });
assert.ok(chladniShock(makeContext(), dropped) > 0.9, 'drop shock should begin at full strength');
assert.ok(dropped.grains.some((grain, index) => grain.vx !== beforeDrop[index][0] || grain.vy !== beforeDrop[index][1]), 'drop should kick grains outward');
bar = 3; isDrop = false; beatInBar = 0; phase = 0; newBar = true;
const settled = getChladniState(makeContext(), { particles: 180, variant: 'plate' });
assert.equal(chladniShock(makeContext(), settled), 0, 'drop shock should decay over one bar');
console.log('Chladni tests passed: deterministic grains, bar-locked modes, drop impulse, one-bar resettling and particle cap.');
