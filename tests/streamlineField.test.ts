import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  createStreamlinePaths,
  getCachedStreamlinePaths,
  type StreamlineField,
} from '../src/visuals/styles/streamlineField';

const options = { count: 48, maxSteps: 90, stepSize: 0.004, aspect: 16 / 9 };
const field: StreamlineField = (x, y, epoch, family) => family === 0
  ? [1, Math.sin(x * Math.PI * 8 + epoch * 0.2) * 0.2]
  : [Math.sin(y * Math.PI * 8 - epoch * 0.2) * 0.2, 1];

const first = createStreamlinePaths(options, 73, 0, field);
const repeated = createStreamlinePaths(options, 73, 0, field);
assert.deepEqual(first, repeated, 'same seed and epoch must reproduce identical line geometry');
assert.ok(first.length > 20, 'the field should produce a useful set of streamlines');
for (const line of first) {
  assert.ok(line.points.length >= 5, 'each accepted line has enough samples');
  for (const point of line.points) {
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
    assert.ok(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1);
  }
}

let stored: unknown;
const makeContext = (phraseIndex: number, bar: number, isDrop: boolean, build: number) => ({
  memory: <T,>(init: () => T): T => {
    if (stored === undefined) stored = init();
    return stored as T;
  },
  seedOffset: 73,
  choreography: { phraseIndex },
  beat: { bar, isDrop, build },
}) as unknown as StyleRenderCtx;

const cachedA = getCachedStreamlinePaths(makeContext(0, 0, false, 0), options, field);
const cachedB = getCachedStreamlinePaths(makeContext(0, 1, false, 0), options, field);
assert.deepEqual(cachedA, cachedB, 'line geometry must remain cached inside a phrase');
const buildContext = makeContext(0, 2, false, 1);
const built = getCachedStreamlinePaths(buildContext, options, field);
assert.ok(built.length > cachedA.length, 'build should reveal tighter cached streamline spacing');
const nextPhrase = getCachedStreamlinePaths(makeContext(1, 4, false, 0), options, field);
assert.notDeepEqual(nextPhrase, cachedA, 'phrase boundaries should regenerate line placement');
const afterDrop = getCachedStreamlinePaths(makeContext(1, 5, true, 0), options, field);
assert.notDeepEqual(afterDrop, nextPhrase, 'a drop edge should recut the field');
console.log('Streamline field tests passed: deterministic RK2 geometry, phrase caching, build density and drop recut.');
