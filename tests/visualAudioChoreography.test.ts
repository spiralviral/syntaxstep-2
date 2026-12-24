import assert from 'node:assert/strict';
import type { AudioFrameData } from '../src/types';
import {
  advanceAudioMotion,
  createAudioMotionState,
} from '../src/visuals/audioMotion';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { resolveStyleAudioControls } from '../src/visuals/styleAudioProfiles';

function makeFrame(bands: { bass: number; low: number; mid: number; high: number; air: number }): AudioFrameData {
  const spectrum = new Uint8Array(256);
  const fill = (start: number, end: number, value: number) => {
    for (let i = start; i < end; i++) spectrum[i] = Math.round(Math.max(0, Math.min(1, value)) * 255);
  };
  fill(0, 12, bands.bass);
  fill(12, 32, bands.low);
  fill(32, 72, bands.mid);
  fill(72, 144, bands.high);
  fill(144, 210, bands.air);
  return {
    leftTime: new Float32Array(256), rightTime: new Float32Array(256), spectrum,
    peakLevel: Math.max(...Object.values(bands)), rmsLevel: Object.values(bands).reduce((a, b) => a + b, 0) / 5,
    subEnergy: bands.bass, midEnergy: bands.mid, highEnergy: bands.high,
    spectralCentroid: bands.high * 0.7 + bands.air * 0.3,
    spectralFlatness: 0.2, zeroCrossingRate: 0.1, phaseCorrelation: 0,
    clickPulse: 0, tonePulse: 0, noisePulse: 0, subPulse: 0, grainPulse: 0, bytePulse: 0, lastRatio: 0,
  };
}

const passage = [
  ...Array.from({ length: 90 }, () => makeFrame({ bass: 0.12, low: 0.18, mid: 0.2, high: 0.14, air: 0.24 })),
  ...Array.from({ length: 90 }, () => makeFrame({ bass: 0.22, low: 0.34, mid: 0.58, high: 0.28, air: 0.2 })),
  ...Array.from({ length: 90 }, (_, i) => makeFrame({
    bass: 0.88 + Math.sin(i * 0.19) * 0.08, low: 0.62, mid: 0.38, high: 0.42, air: 0.16,
  })),
  ...Array.from({ length: 90 }, () => makeFrame({ bass: 0.08, low: 0.18, mid: 0.74, high: 0.86, air: 0.72 })),
  ...Array.from({ length: 90 }, (_, i) => makeFrame({
    bass: 0.48 + Math.sin(i * 0.13) * 0.36, low: 0.76, mid: 0.82, high: 0.58, air: 0.36,
  })),
  ...Array.from({ length: 90 }, () => makeFrame({ bass: 0.18, low: 0.26, mid: 0.32, high: 0.12, air: 0.08 })),
];

const base = {
  complexity: 0.42, density: 0.42, phase: 0.5, energyFlux: 0,
} as Omit<StyleRenderCtx, 'motion'>;
const traces = new Map<string, string[]>();

for (const style of VISUAL_STYLES) {
  const state = createAudioMotionState();
  const trace: string[] = [];
  for (const frame of passage) {
    advanceAudioMotion(state, frame, 1);
    const controls = resolveStyleAudioControls(style.id, { ...base, motion: state } as StyleRenderCtx);
    trace.push([
      controls.complexity.toFixed(3),
      controls.density.toFixed(3),
      controls.phase.toFixed(3),
      controls.energyFlux.toFixed(3),
      ...Object.values(controls.geometry ?? {}).map((value) => value.toFixed(3)),
    ].join('/'));
  }
  assert.ok(new Set(trace).size > 12, `${style.id} must evolve through the full spectral passage, not remain a BPM loop.`);
  traces.set(style.id, trace);
}

const uniqueTraces = new Set([...traces.values()].map((trace) => trace.join('|')));
assert.ok(uniqueTraces.size > 380, 'The full catalogue should not collapse into a few repeated motion patterns.');

const fixedTempoNoBeat = makeFrame({ bass: 0.08, low: 0.1, mid: 0.82, high: 0.14, air: 0.08 });
const state = createAudioMotionState();
for (let i = 0; i < 48; i++) advanceAudioMotion(state, fixedTempoNoBeat, 1);
const before = resolveStyleAudioControls('pin_vortex' as never, { ...base, motion: state } as StyleRenderCtx);
const changedTimbre = makeFrame({ bass: 0.08, low: 0.1, mid: 0.12, high: 0.84, air: 0.72 });
for (let i = 0; i < 48; i++) advanceAudioMotion(state, changedTimbre, 1);
const after = resolveStyleAudioControls('pin_vortex' as never, { ...base, motion: state } as StyleRenderCtx);
assert.notEqual(after.phase, before.phase, 'A timbre/frequency change must reshape geometry without any BPM or beat event.');

console.log('Audio choreography passed: 410 styles evolve through a fixed-cadence, multi-section spectral passage.');
