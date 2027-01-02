import assert from 'node:assert/strict';
import { createAudioMotionState } from '../src/visuals/audioMotion';
import { drawCurlFlowfield } from '../src/visuals/styles/fieldFlow';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  createGpuUniformValues,
  getGpuTargetSize,
  parsePaletteHex,
  type GpuLayerRequest,
} from '../src/visuals/gl/sharedGpuLayer';

assert.deepEqual(getGpuTargetSize(3840, 2160), {
  width: 1920, height: 1080, scale: 0.5,
}, 'Landscape 4K simulation must render at 1080p and upscale.');
assert.deepEqual(getGpuTargetSize(1080, 1920), {
  width: 1080, height: 1920, scale: 1,
}, 'Native 9:16 layout must retain its own 1080x1920 simulation surface.');
assert.deepEqual(getGpuTargetSize(2160, 3840), {
  width: 1080, height: 1920, scale: 0.5,
}, 'Portrait 4K simulation must retain portrait composition.');
assert.ok(getGpuTargetSize(2160, 2160).width * getGpuTargetSize(2160, 2160).height <= 1920 * 1080);

assert.deepEqual(parsePaletteHex('#000000'), [0, 0, 0]);
assert.deepEqual(parsePaletteHex('#ffffff'), [1, 1, 1]);
assert.deepEqual(parsePaletteHex('#ff0000'), [1, 0, 0]);
assert.deepEqual(parsePaletteHex('not-a-colour'), [0, 0, 0]);

const request: GpuLayerRequest = {
  shader: 'curl-flow',
  x: 20, y: 30, width: 1080, height: 1920,
  time: 2.25, bass: 0.82, mid: 0.54, high: 0.31, build: 0.76,
  complexity: 0.92, density: 0.8, seed: 473.5,
  palette: { background: '#000000', foreground: '#ffffff', accent: '#ff0000' },
};
assert.deepEqual(createGpuUniformValues(request), createGpuUniformValues({ ...request }));
assert.deepEqual(createGpuUniformValues({ ...request, bass: 2, build: -1 }), {
  time: 2.25, bass: 1, mid: 0.54, high: 0.31, build: 0,
  complexity: 0.92, density: 0.8, seed: 0.04735,
}, 'GPU uniforms must be finite and normalized.');

const calls: GpuLayerRequest[] = [];
const frame = {
  spectrum: new Uint8Array(256),
  subEnergy: 0.82,
  midEnergy: 0.54,
  highEnergy: 0.31,
} as never;
const context = {
  ctx: {} as CanvasRenderingContext2D,
  mx: 20, my: 30, w: 1080, h: 1920,
  frame,
  phase: 2.25,
  beat: { build: 0.76 },
  seedOffset: 473.5,
  density: 0.8,
  complexity: 0.92,
  pal: { bg: '#000000', fg: '#ffffff', accent: '#ff0000' },
  s: 1,
  gpu: (next: GpuLayerRequest) => { calls.push(next); return true; },
  motion: createAudioMotionState(),
} as unknown as StyleRenderCtx;

drawCurlFlowfield(context);
assert.equal(calls.length, 1, 'The selected Field & Flow style must submit one shared GPU render.');
assert.equal(calls[0].shader, 'curl-flow');
assert.equal(calls[0].build, 0.76, 'The shared shader receives the Prompt 0 buildup signal.');
assert.equal(calls[0].time, 2.25, 'GPU animation time comes from deterministic renderer phase.');
assert.equal(calls[0].palette.accent, '#ff0000');

console.log('Shared GPU layer tests passed: 1080p caps, portrait sizing, palette quantization inputs, deterministic audio uniforms and style dispatch.');
