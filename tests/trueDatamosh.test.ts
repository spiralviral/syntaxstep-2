import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { drawTrueDatamosh } from '../src/visuals/styles/glitchData2';
import { TRUE_DATAMOSH_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshShader';
import { TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshMotionShader';
import { drawTrueDatamoshSource } from '../src/visuals/styles/trueDatamoshSource';
import { estimateDatamoshMotion } from '../src/visuals/styles/trueDatamoshFallback';

assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /sampler2D uPrevious, uSource, uMotion/);
assert.match(TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER, /sampler2D uSource, uPreviousSource/);
assert.match(TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER, /for \(int y = -1; y <= 1; y\+\+\)/, 'Motion estimation must search a 3x3 candidate field.');
assert.match(TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER, /descriptor\(uPreviousSource/, 'Motion matching must compare patch descriptors against previous source history.');
assert.match(TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER, /patchDistance/, 'Matching must score local gradients as well as centre luminance.');
assert.match(TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER, /0\.5\) \+ bestMotion \* uBlockCount \/ 2\.4/, 'Signed motion must be encoded around the 8-bit midpoint.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /motionData\.xy - vec2\(0\.5\)\) \* 2\.4 \/ uBlockCount/, 'The composite pass must decode signed motion after RGBA8 quantization.');
const encodeMotion=(offset:number,blocks:number)=>Math.round((0.5+offset*blocks/2.4)*255)/255;
const decodeMotion=(encoded:number,blocks:number)=>(encoded-0.5)*2.4/blocks;
const negativeMotion=decodeMotion(encodeMotion(-.002,270),270),positiveMotion=decodeMotion(encodeMotion(.002,270),270);
assert.ok(negativeMotion<0&&positiveMotion>0,'RGBA8 encoding must preserve both motion directions.');
assert.ok(Math.abs(negativeMotion+.002)<.00003&&Math.abs(positiveMotion-.002)<.00003,'Small block offsets must survive 8-bit quantization.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uniform sampler2D uPrevious, uSource, uMotion/, 'Full-resolution composition must sample the separately estimated motion field.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /texture2D\(uPrevious, echoUv\)/, 'Temporal feedback must sample displaced previous output.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /texture2D\(uPrevious, tearUv\)/, 'Macroblock tears must sample independent displaced history.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uDrop \* 1\.7/, 'Drop events must alter displacement.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uBuild/, 'Build must alter search range and corruption.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /fineTear.*uHigh/s, 'High frequencies must create fine fragmentation rather than a global brightness pulse.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uTime \* 0\.72/, 'The temporal source must retain autonomous movement with audio disconnected.');
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uComplexity \* 0\.08/, 'Complexity must alter the micro-fragment threshold.');


const width = 48;
const height = 40;
const previousPixels = new Uint8ClampedArray(width * height * 4);
const currentPixels = new Uint8ClampedArray(width * height * 4);
for (let i = 0; i < width * height; i++) {
  previousPixels[i * 4 + 3] = 255;
  currentPixels[i * 4 + 3] = 255;
}
for (let y = 14; y < 23; y++) {
  for (let x = 15; x < 24; x++) {
    const oldIndex = (y * width + x) * 4;
    const newIndex = (y * width + x + 4) * 4;
    const value = 60 + (x - 15) * 12 + (y - 14) * 5;
    previousPixels[oldIndex] = previousPixels[oldIndex + 1] = previousPixels[oldIndex + 2] = value;
    currentPixels[newIndex] = currentPixels[newIndex + 1] = currentPixels[newIndex + 2] = value;
  }
}
const motion = estimateDatamoshMotion(currentPixels, previousPixels, width, height, 23, 18, 12, 12);
assert.equal(motion.dx, -4, 'A source patch that moved right must match its previous position to the left.');
assert.equal(motion.dy, 0);
assert.ok(motion.score < 0.01, 'A translated patch should have a high-confidence descriptor match.');

const calls: Array<Record<string, unknown>> = [];
const invoked = new Set<string>();
const canvas = {} as HTMLCanvasElement;
const context = new Proxy({ canvas }, {
  get: (target, key) => {
    if (key === 'canvas') return target.canvas;
    if (typeof key === 'string') invoked.add(key);
    return () => undefined;
  },
}) as unknown as CanvasRenderingContext2D;
let memoryState: unknown;
const rc = {
  ctx: context, mx: 0, my: 0, w: 1080, h: 1920, s: 1, seedOffset: 29,
  dtScale: 1, reducedMotion: false, phase: 0,
  pal: { bg: '#050505', fg: '#f0f0f0', fgHigh: '#ffffff', accent: '#ff3030' },
  frame: { spectrum: new Uint8Array(256), subEnergy: 0, midEnergy: 0, highEnergy: 0 },
  beat: { kick: false, snare: false, isDrop: false, build: 0 },
  memory: <T,>(init: () => T): T => { if (memoryState === undefined) memoryState = init(); return memoryState as T; },
  gpu: (request: Record<string, unknown>) => { calls.push(request); return true; },
  motion: { bass: 0, low: 0, mid: 0, high: 0, air: 0, flux: 0, transient: 0, movement: 0, energy: 0, phase: 0 },
  complexity: 0.8, density: 0.7,
} as unknown as StyleRenderCtx;

drawTrueDatamoshSource(rc, 1.25);
assert.ok(invoked.has('ellipse') && invoked.has('quadraticCurveTo'), 'Source must contain layered curves and spatial detail.');
assert.ok(invoked.has('fillRect') && invoked.has('stroke'), 'Source must occupy the frame with both solid and fine structures.');
drawTrueDatamosh(rc);
assert.equal(calls.length, 1);
assert.equal(calls[0].shader, 'true-datamosh');
assert.equal(calls[0].source, canvas, 'The full-frame source canvas must be passed to the GPU pass.');
assert.deepEqual(calls[0].sourceRect, [0, 0, 1080, 1920]);
drawTrueDatamosh(rc);
assert.equal(calls.length, 2, 'The source must evolve autonomously without audio or BPM.');
(rc as unknown as { seedOffset: number }).seedOffset = 30;
drawTrueDatamosh(rc);
assert.equal(calls.length, 3);
assert.equal(calls[2].seed, calls[0].seed, 'Beat-seed shifts must not reset temporal GPU history.');

console.log('True Datamosh tests passed: full-frame source, patch-gradient search, displaced temporal feedback, tears and deterministic autonomous motion.');
