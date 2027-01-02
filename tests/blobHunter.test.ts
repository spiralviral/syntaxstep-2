import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  advanceBlobHunterState,
  createBlobHunterState,
  drawBlobHunter,
} from '../src/visuals/styles/blobHunter';

const first = createBlobHunterState(42);
const replay = createBlobHunterState(42);
assert.deepEqual(first, replay, 'Seeded tracker state must be deterministic.');
assert.equal(first.tracks.length, 7);
assert.deepEqual(first.tracks.map(track => track.id), [101, 102, 103, 104, 105, 106, 107]);

for (let frame = 0; frame < 2400; frame++) {
  advanceBlobHunterState(first, 1);
  advanceBlobHunterState(replay, 1);
}
assert.deepEqual(first, replay, 'Autonomous tracker evolution must be deterministic.');
assert.ok(first.elapsed > 39 && first.elapsed < 41);
const bassDriven=createBlobHunterState(42),neutral=createBlobHunterState(42);advanceBlobHunterState(bassDriven,60,1,0,0,0);advanceBlobHunterState(neutral,60,0,0,0,0);assert.notDeepEqual(bassDriven.tracks.map(t=>t.x),neutral.tracks.map(t=>t.x),'Bass must widen spatial tracking orbits.');
const highDriven=createBlobHunterState(42);advanceBlobHunterState(highDriven,60,0,0,1,0);assert.notEqual(highDriven.scan,neutral.scan,'Highs must independently accelerate the scan field.');
assert.ok(first.tracks.some(track => track.transitions >= 2), 'At least one target must lose and reacquire lock.');
assert.ok(first.tracks.some(track => !track.locked), 'Some targets should be in a search state during the simulation.');
for (const track of first.tracks) {
  assert.ok(Number.isFinite(track.x) && track.x >= 0 && track.x <= 1);
  assert.ok(Number.isFinite(track.y) && track.y >= 0 && track.y <= 1);
  assert.ok(track.confidence >= 0 && track.confidence <= 1);
  assert.ok(track.trail.length <= 22);
}

let memoryValue: unknown;
const calls = new Set<string>();
const context = new Proxy({}, {
  get: (_target, key) => {
    if (typeof key === 'string') calls.add(key);
    if (key === 'globalAlpha') return 1;
    return () => undefined;
  },
}) as CanvasRenderingContext2D;
const palette = { bg: '#050505', fg: '#eeeeee', fgHigh: '#ffffff', accent: '#ff3030' };
const renderContext = {
  ctx: context,
  mx: 0, my: 0, w: 1080, h: 1920,
  pal: palette,
  s: 1,
  seedOffset: 42,
  dtScale: 1,
  reducedMotion: false,
  motion: { phase: 0, energy: 0, movement: 0, flux: 0, bass: 0, mid: 0, high: 0, transient: 0, low: 0 },
  frame:{spectrum:new Uint8Array(256),subEnergy:.3,midEnergy:.25,highEnergy:.2,leftTime:new Float32Array(8),rightTime:new Float32Array(8)},
  beat: { phase:0, beatInBar:0, beatsPerBar:4, bar:0, isDrop:false, build:0, newBeat:false, newBar:false, kick:false, snare:false, hat:false },
  composition: { profile: { layout: 'portrait' } },
  memory: <T,>(init: () => T): T => {
    if (memoryValue === undefined) memoryValue = init();
    return memoryValue as T;
  },
} as unknown as StyleRenderCtx;
drawBlobHunter(renderContext);
assert.ok(calls.has('arc') && calls.has('fill'), 'The renderer must draw the procedural point clouds.');
assert.ok(calls.has('stroke') && calls.has('setLineDash'), 'The renderer must draw tracking contours and lock states.');
assert.ok(calls.has('fillText'), 'The renderer must expose instrument telemetry.');
drawBlobHunter(renderContext);
assert.ok(memoryValue && typeof memoryValue === 'object', 'Per-style state must persist between frames.');

console.log('Blob Hunter tests passed: deterministic autonomous motion, persistent IDs, lock-loss/reacquisition, bounded trails, and Canvas2D telemetry.');
