import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import type { AudioMotion } from '../src/visuals/audioMotion';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  getStyleAudioProfileCount,
  getStyleAudioProfileSignatures,
  resolveStyleAudioControls,
} from '../src/visuals/styleAudioProfiles';

const bands = ['bass', 'low', 'mid', 'high', 'air', 'flux', 'transient'] as const;
const quiet: AudioMotion = {
  bass: 0, low: 0, mid: 0, high: 0, air: 0, rms: 0,
  centroid: 0.35, stereo: 0, flux: 0, transient: 0,
  energy: 0, movement: 0, phase: 0,
};
const base = {
  motion: quiet,
  complexity: 0.45,
  density: 0.45,
  phase: 1.2,
  energyFlux: 0,
} as StyleRenderCtx;

assert.equal(getStyleAudioProfileCount(), VISUAL_STYLES.length);
assert.equal(VISUAL_STYLES.length, 410, 'The complete 410-style catalogue must have spectral profiles.');
const signatures = getStyleAudioProfileSignatures();
assert.equal(signatures.length, 410);
assert.equal(new Set(signatures).size, 410, 'Every design must have its own frequency-to-geometry control signature.');

for (const style of VISUAL_STYLES) {
  const quietResult = resolveStyleAudioControls(style.id, base);
  let isolatedBandChangesGeometry = false;
  for (const band of bands) {
    const motion = { ...quiet, [band]: 0.92 } as AudioMotion;
    if (band === 'flux') motion.transient = 0.72;
    const result = resolveStyleAudioControls(style.id, { ...base, motion });
    const geometryChanged = Object.keys(result.geometry ?? {}).some((key) => (result.geometry?.[key as keyof NonNullable<typeof result.geometry>] ?? 0) > 0.05);
    if (geometryChanged) isolatedBandChangesGeometry = true;
    if (
      Math.abs(result.complexity - quietResult.complexity) > 0.001 ||
      Math.abs(result.density - quietResult.density) > 0.001 ||
      Math.abs(result.phase - quietResult.phase) > 0.001 ||
      Math.abs(result.energyFlux - quietResult.energyFlux) > 0.001
    ) isolatedBandChangesGeometry = true;
  }
  assert.ok(isolatedBandChangesGeometry, `${style.id} must route isolated spectral energy into a structural geometry channel.`);
  const structural = resolveStyleAudioControls(style.id, { ...base, motion: { ...quiet, bass: 0.9, mid: 0.8, high: 0.7 } as AudioMotion }).geometry;
  assert.ok(structural && Object.values(structural).filter((value) => value > 0.05).length >= 3,
    `${style.id} must expose multiple independently driven structural behaviours.`);
}

console.log('Renderer audio profiles passed: 410 unique profiles with isolated-band geometry routing.');
