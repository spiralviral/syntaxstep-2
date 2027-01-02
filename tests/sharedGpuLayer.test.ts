import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import { createAudioMotionState } from '../src/visuals/audioMotion';
import { drawCurlFlowfield } from '../src/visuals/styles/fieldFlow';
import { resolveFieldFlowPhase } from '../src/visuals/styles/fieldFlowAudio';
import { drawMarbledInk } from '../src/visuals/styles/material';
import { drawNeuralWeb, drawBoidsSwarm } from '../src/visuals/styles/fieldFlow3';
import { gpuAudioInputs } from '../src/visuals/styles/gpuAudio';
import { applyAudioControlRoutes } from '../src/visuals/audioControlRouting';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  createGpuUniformValues, getGpuTargetSize, getGpuPaletteMode, parsePaletteHex, type GpuLayerRequest,
} from '../src/visuals/gl/sharedGpuLayer';
import { TRUE_DATAMOSH_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshShader';
import { TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER } from '../src/visuals/gl/trueDatamoshMotionShader';
import { PALETTE_FRAGMENT_SHADER } from '../src/visuals/gl/gpuCompositeShaders';
import { GPU_PARTICLE_UPDATE_FRAGMENT_SHADER } from '../src/visuals/gl/gpuParticleShaders';

assert.deepEqual(getGpuTargetSize(3840, 2160), { width: 1920, height: 1080, scale: 0.5 });
assert.deepEqual(getGpuTargetSize(3840, 2160, 3840 * 2160, 3840), { width: 3840, height: 2160, scale: 1 });
assert.deepEqual(getGpuTargetSize(2160, 3840, 3840 * 2160, 3840), { width: 2160, height: 3840, scale: 1 });
assert.deepEqual(getGpuTargetSize(1080, 1920), { width: 1080, height: 1920, scale: 1 });
assert.deepEqual(getGpuTargetSize(2160, 3840), { width: 1080, height: 1920, scale: 0.5 });
assert.ok(getGpuTargetSize(2160, 2160).width * getGpuTargetSize(2160, 2160).height <= 1920 * 1080);
assert.equal(getGpuPaletteMode('true-datamosh'), 2, 'Datamosh must preserve source RGB rather than reinterpret red as an intensity channel.');
assert.equal(getGpuPaletteMode('signal-corrupt'), 2);
assert.equal(getGpuPaletteMode('reaction-diffusion'), 1);
assert.equal(getGpuPaletteMode('marbled-ink'), 0);
assert.deepEqual(parsePaletteHex('#000000'), [0, 0, 0]);
assert.deepEqual(parsePaletteHex('#ffffff'), [1, 1, 1]);
assert.deepEqual(parsePaletteHex('#ff0000'), [1, 0, 0]);
assert.deepEqual(parsePaletteHex('not-a-colour'), [0, 0, 0]);
assert.match(PALETTE_FRAGMENT_SHADER, /smoothstep\(0\.018, 0\.94, signal\.r\)/, 'Default palette must interpolate continuous white tones.');
assert.match(PALETTE_FRAGMENT_SHADER, /smoothstep\(0\.055, 0\.91, signal\.g\)/, 'Accent channel must preserve intermediate shades.');
assert.doesNotMatch(PALETTE_FRAGMENT_SHADER, /if\s*\(signal\.[rg]\s*>/, 'Palette must not hard-threshold signal values into flat colours.');

const palette = { background: '#000000', foreground: '#ffffff', accent: '#ff0000' };
const request: GpuLayerRequest = {
  shader: 'curl-flow', x: 20, y: 30, width: 1080, height: 1920,
  time: 2.25, bass: 0.82, mid: 0.54, high: 0.31, build: 0.76,
  complexity: 0.92, density: 0.8, seed: 473.5, palette,
};
assert.deepEqual(createGpuUniformValues(request), createGpuUniformValues({ ...request }));
assert.deepEqual(createGpuUniformValues({ ...request, bass: 2, build: -1 }), {
  time: 2.25, bass: 1, mid: 0.54, high: 0.31, build: 0,
  complexity: 0.92, density: 0.8, seed: 0.04735,
  dtScale: 0, eventSeed: 0, kick: 0, snare: 0, drop: 0,
});

const particleRequest: GpuLayerRequest = {
  ...request, shader: 'gpu-particle-agents', dtScale: 1.5, eventSeed: 6, kick: 0.3, snare: 0.2, drop: 0, pointScale: 1.2,
};
assert.equal(createGpuUniformValues(particleRequest).dtScale, 1.5);
assert.equal(createGpuUniformValues(particleRequest).eventSeed, 0.0006);
assert.match(GPU_PARTICLE_UPDATE_FRAGMENT_SHADER, /uPrevious/);

const marbleRequest: GpuLayerRequest = {
  ...request, shader: 'marbled-ink', dtScale: 2, eventSeed: 17, kick: 1, snare: 0.5, drop: 1,
};
assert.deepEqual(createGpuUniformValues(marbleRequest), {
  time: 2.25, bass: 0.82, mid: 0.54, high: 0.31, build: 0.76,
  complexity: 0.92, density: 0.8, seed: 0.04735,
  dtScale: 2, eventSeed: 0.0017, kick: 1, snare: 0.5, drop: 1,
});
assert.equal(createGpuUniformValues({ ...marbleRequest, dtScale: 99, kick: -2 }).dtScale, 8);
assert.equal(createGpuUniformValues({ ...marbleRequest, dtScale: 99, kick: -2 }).kick, 0);



const tunnelRequest: GpuLayerRequest = {
  ...request, shader: 'feedback-tunnel', dtScale: 2, eventSeed: 4, kick: 1, snare: 0.4, drop: 1,
};
assert.equal(createGpuUniformValues(tunnelRequest).dtScale, 2);
assert.equal(createGpuUniformValues(tunnelRequest).eventSeed, 0.0004);
assert.equal(createGpuUniformValues(tunnelRequest).kick, 1);
const tesseractRequest: GpuLayerRequest = {
  ...request, shader: 'tesseract-depth', dtScale: 0.5, eventSeed: 5, kick: 0.2, snare: 0.3, drop: 0,
};
assert.equal(createGpuUniformValues(tesseractRequest).dtScale, 0.5);
assert.equal(createGpuUniformValues(tesseractRequest).eventSeed, 0.0005);


const signalRequest: GpuLayerRequest = {
  ...request, shader: 'signal-corrupt', dtScale: 1, eventSeed: 3, kick: 0.2, snare: 0.4, drop: 1,
  source: {} as HTMLCanvasElement, sourceRect: [0, 0, 1080, 1920],
};
assert.equal(createGpuUniformValues(signalRequest).dtScale, 1);
assert.equal(createGpuUniformValues(signalRequest).eventSeed, 0.0003);
const datamoshRequest: GpuLayerRequest = {
  ...request, shader: 'true-datamosh', dtScale: 1.25, eventSeed: 6, kick: 0.4, snare: 0.3, drop: 1,
  source: {} as HTMLCanvasElement, sourceRect: [0, 0, 1080, 1920],
};
assert.equal(createGpuUniformValues(datamoshRequest).dtScale, 1.25);
assert.equal(createGpuUniformValues(datamoshRequest).eventSeed, 0.0006);
assert.match(TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER, /uPreviousSource/);
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uPrevious/);
assert.match(TRUE_DATAMOSH_FRAGMENT_SHADER, /uSource/);

const lifeRequest: GpuLayerRequest = {
  ...request, shader: 'particle-life', dtScale: 1.25, eventSeed: 6, kick: 0.4, snare: 0.3, drop: 1,
};
assert.equal(createGpuUniformValues(lifeRequest).dtScale, 1.25);
assert.equal(createGpuUniformValues(lifeRequest).eventSeed, 0.0006);

const reactionRequest: GpuLayerRequest = {
  ...request, shader: 'reaction-diffusion', dtScale: 1, eventSeed: 2,
  kick: 0, snare: 0, drop: 0, hat: 1,
};
assert.equal(createGpuUniformValues(reactionRequest).dtScale, 1);
assert.equal(createGpuUniformValues(reactionRequest).eventSeed, 0.0002);

const fieldplayRequest: GpuLayerRequest = {
  ...request, shader: 'fieldplay-particles', dtScale: 1.5, eventSeed: 3, kick: 0.7, snare: 0.2, drop: 1,
};
const fieldplayUniforms = createGpuUniformValues(fieldplayRequest);
assert.equal(fieldplayUniforms.dtScale, 1.5);
assert.equal(fieldplayUniforms.eventSeed, 0.0003);
assert.equal(fieldplayUniforms.kick, 0.7);
assert.equal(fieldplayUniforms.snare, 0.2);
assert.equal(fieldplayUniforms.drop, 1);


const calls: GpuLayerRequest[] = [];
const spectrum = new Uint8Array(256);
spectrum[16] = 255; spectrum[90] = 200; spectrum[160] = 180; spectrum[220] = 150;
const frame = { spectrum, subEnergy: 0.82, midEnergy: 0.54, highEnergy: 0.31 } as never;
const context = {
  ctx: {} as CanvasRenderingContext2D, mx: 20, my: 30, w: 1080, h: 1920, frame,
  phase: 2.25,
  beat: { build: 0.76, isDrop: false, kick: false, snare: false, hat: false, bar: 2, newBar: false, beatInBar: 0 },
  seedOffset: 473.5, density: 0.8, complexity: 0.92,
  pal: { bg: '#000000', fg: '#ffffff', fgHigh: '#ffffff', accent: '#ff0000' },
  s: 1, dtScale: 1, memory: <T,>(init: () => T): T => init(),
  gpu: (next: GpuLayerRequest) => { calls.push(next); return true; },
  motion: createAudioMotionState(),
} as unknown as StyleRenderCtx;


const routeVisual = { ...clonePatch(BUILTIN_PRESETS[0]).visual, complexity: 0.2, audioControlRoutes: [{
  id: 'low-to-complexity', enabled: true, minHz: 80, maxHz: 120,
  target: 'complexity' as const, amount: 0.8, smoothing: 0.5,
}] };
const routeSpectrum = new Uint8Array(128);
for (let i = 8; i < 12; i++) routeSpectrum[i] = 255;
const routeFrame = { spectrum: routeSpectrum, spectrumBinHz: 10 } as never;
const routeState: Record<string, number> = { 'low-to-complexity': 0 };
const routeResult = applyAudioControlRoutes(routeVisual, routeFrame, 1, routeState);
assert.ok(Math.abs(routeResult.complexity - 0.6) < 1e-9);
assert.equal(routeState['low-to-complexity'], 0.5);

const routed = gpuAudioInputs({
  ...context,
  motion: { ...createAudioMotionState(), bass: 0.4, mid: 0.3, high: 0.2, movement: 0.5, flux: 0.6, transient: 0.7 },
  choreography: {
    phraseIndex: 0, phrasePhase: 0.5, kind: 'build', intensity: 0.8,
    low: 0.1, mid: 0.2, high: 0.3, flux: 0.4, tension: 0.5, contrast: 0.6,
    transientDensity: 0.7, boundary: 0.2,
  },
  composition: { profile: { layout: 'portrait' } } as never,
} as StyleRenderCtx);
assert.ok(routed.bass > 0.6 && routed.bass < 0.7);
assert.ok(Math.abs(routed.build - 0.84) < 1e-9);
assert.ok(routed.density > 0.97 && routed.density < 0.99);

drawCurlFlowfield(context);
assert.equal(calls.length, 1);
assert.equal(calls[0].shader, 'fieldplay-particles');
assert.equal(calls[0].build, 0.76);
assert.equal(calls[0].time, resolveFieldFlowPhase(context, 'vector-field'));
assert.equal(calls[0].dtScale, 1);
assert.equal(calls[0].palette.accent, '#ff0000');

calls.length = 0;
drawMarbledInk({ ...context, beat: { ...context.beat, kick: true, snare: true, isDrop: true } } as StyleRenderCtx);
assert.equal(calls.length, 1);
const marbleCall = calls[0] as GpuLayerRequest;
assert.equal(marbleCall.shader, 'marbled-ink');
if (marbleCall.shader === 'marbled-ink') {
  assert.equal(marbleCall.kick, 1);
  assert.equal(marbleCall.snare, 1);
  assert.equal(marbleCall.drop, 1);
  assert.equal(marbleCall.dtScale, 1);
  assert.equal(marbleCall.build, 0.76);
  assert.equal(marbleCall.palette.accent, '#ff0000');
}

calls.length = 0;
drawNeuralWeb(context);
assert.equal(calls.length, 1);
const physarumCall = calls[0] as GpuLayerRequest;
assert.equal(physarumCall.shader, 'physarum');
if (physarumCall.shader === 'physarum') {
  assert.equal(physarumCall.foodPeaks[0], 16 / 63);
  assert.equal(physarumCall.foodPeaks[1], 26 / 63);
  assert.equal(physarumCall.foodPeaks[2], 32 / 63);
  assert.equal(physarumCall.foodPeaks[3], 28 / 63);
  assert.equal(physarumCall.dtScale, 1);
}

calls.length = 0;
drawBoidsSwarm(context);
assert.equal(calls.length, 1);
const lifeCall = calls[0] as GpuLayerRequest;
assert.equal(lifeCall.shader, 'particle-life');
if (lifeCall.shader === 'particle-life') {
  assert.equal(lifeCall.eventSeed, 2);
  assert.equal(lifeCall.dtScale, 1);
}

console.log('Shared GPU layer tests passed: target sizing, uniform normalization, palette inputs and style dispatch.');
