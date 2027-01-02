import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { diffuseGrid, getDitherConfig, orderedThreshold } from '../src/visuals/styles/ditherPrint';

for (const pattern of [0, 1] as const) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const value = orderedThreshold(x, y, pattern, 117);
    assert.ok(value > 0 && value < 1, 'ordered thresholds must stay inside the unit interval');
    assert.equal(value, orderedThreshold(x, y, pattern, 117), 'screen thresholds must be deterministic');
  }
}
const source = new Float32Array([
  0.1, 0.8, 0.3, 0.9,
  0.6, 0.4, 0.7, 0.2,
  0.9, 0.2, 0.8, 0.1,
]);
for (const method of ['atkinson', 'floyd'] as const) {
  const first = diffuseGrid(source, 4, 3, method);
  const second = diffuseGrid(source, 4, 3, method);
  assert.deepEqual(first, second, method + ' diffusion must be deterministic');
  assert.equal(first.length, source.length);
  assert.ok(Array.from(first).every((value) => value === 0 || value === 1));
}

let stored: unknown;
let build = 0, bass = 0.2, drop = false;
const makeContext = () => ({
  s: 2, seedOffset: 17,
  beat: { build, isDrop: drop },
  motion: { bass },
  memory: <T,>(init: () => T): T => {
    if (stored === undefined) stored = init();
    return stored as T;
  },
}) as unknown as StyleRenderCtx;
const initial = getDitherConfig(makeContext(), 18, 3);
build = 1; bass = 1;
const built = getDitherConfig(makeContext(), 18, 3);
assert.ok(built.step < initial.step, 'build should raise screen frequency');
assert.ok(built.dotScale > initial.dotScale, 'bass should enlarge screen dots');
drop = true;
const switched = getDitherConfig(makeContext(), 18, 3);
assert.equal(switched.pattern, 1, 'the first drop edge should swap the screen pattern');
const held = getDitherConfig(makeContext(), 18, 3);
assert.equal(held.pattern, 1, 'a sustained drop must not toggle the pattern repeatedly');
drop = false; getDitherConfig(makeContext(), 18, 3);
drop = true;
assert.equal(getDitherConfig(makeContext(), 18, 3).pattern, 0, 'the next drop should swap back');
console.log('Dither print tests passed: ordered screens, deterministic diffusion, build frequency, bass dot size and drop swaps.');
