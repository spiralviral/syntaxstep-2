import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { getRoughInk } from '../src/visuals/styles/roughInk';

let stored: unknown;
let bar = 12;
let snare = false;
const rc = () => ({
  seedOffset: 419,
  beat: { bar, snare },
  motion: { transient: 0.2 },
  memory: <T,>(init: () => T): T => {
    if (stored === undefined) stored = init();
    return stored as T;
  },
}) as unknown as StyleRenderCtx;

const first = getRoughInk(rc(), 237);
const repeated = getRoughInk(rc(), 237);
assert.equal(first.seed, repeated.seed, 'shape seed must remain fixed within a bar');
assert.equal(first.roughness, repeated.roughness, 'roughness must remain stable without new transient energy');
snare = true;
const snareHit = getRoughInk(rc(), 237);
assert.ok(snareHit.roughness > first.roughness, 'snare hits should increase stroke roughness');
snare = false;
bar++;
const nextBar = getRoughInk(rc(), 237);
assert.notEqual(nextBar.seed, first.seed, 'each new bar should deterministically re-ink the shape');
assert.equal(getRoughInk(rc(), 238).seed === nextBar.seed, false, 'different preset families need distinct shape seeds');
console.log('Rough ink tests passed: fixed per-bar seeds, snare roughness and deterministic re-inking.');
