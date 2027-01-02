import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import type { AudioMotion } from '../src/visuals/audioMotion';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import {
  getStyleAudioProfile,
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
assert.equal(VISUAL_STYLES.length, 444, 'The complete catalogue must have a semantic audio archetype.');
const signatures = getStyleAudioProfileSignatures();
assert.equal(signatures.length, 444);
const distinctResponses = new Set(signatures);
assert.ok(distinctResponses.size >= 200, 'The catalogue should retain hundreds of distinct, semantically calibrated band/gain responses.');
const profileObjects = VISUAL_STYLES.map((style) => getStyleAudioProfile(style.id));
assert.equal(new Set(profileObjects).size, VISUAL_STYLES.length, 'Every design must receive its own resolved profile record.');
for (const band of bands) {
  assert.ok(
    VISUAL_STYLES.some((style) => Object.values(getStyleAudioProfile(style.id)?.bands ?? {}).includes(band)),
    `The ${band} band must drive at least one catalogue-wide structural channel.`,
  );
}

for (const style of VISUAL_STYLES) {
  const quietResult = resolveStyleAudioControls(style.id, base);
  let isolatedBandChangesGeometry = false;
  for (const band of bands) {
    const motion = { ...quiet, [band]: 0.92 } as AudioMotion;
    if (band === 'flux') motion.transient = 0.72;
    const result = resolveStyleAudioControls(style.id, { ...base, motion });
    const geometryChanged = Object.values(result.geometry ?? {}).some((value) => value > 0.05);
    if (geometryChanged || Math.abs(result.complexity - quietResult.complexity) > 0.001 ||
      Math.abs(result.density - quietResult.density) > 0.001 ||
      Math.abs(result.phase - quietResult.phase) > 0.001 ||
      Math.abs(result.energyFlux - quietResult.energyFlux) > 0.001) {
      isolatedBandChangesGeometry = true;
    }
  }
  assert.ok(isolatedBandChangesGeometry, `${style.id} must route spectral energy into a structural channel.`);
  const structural = resolveStyleAudioControls(style.id, {
    ...base,
    motion: { ...quiet, bass: 0.9, mid: 0.8, high: 0.7 } as AudioMotion,
  }).geometry;
  assert.ok(structural && Object.values(structural).filter((value) => value > 0.05).length >= 3,
    `${style.id} must expose multiple independent structural behaviours.`);
}

assert.equal(getStyleAudioProfile('pin_vortex' as never)?.archetype, 'radial');
assert.equal(getStyleAudioProfile('lsystem_syntax_tree' as never)?.archetype, 'fractal');
assert.equal(getStyleAudioProfile('datamosh_blocks' as never)?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('clockwork_escapement' as never)?.archetype, 'mechanical');
assert.equal(getStyleAudioProfile('blob_hunter')?.archetype, 'telemetry');
assert.equal(getStyleAudioProfile('greeble_core')?.archetype, 'mechanical');
assert.equal(getStyleAudioProfile('true_datamosh')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('curl_smoke')?.archetype, 'flow');
assert.equal(getStyleAudioProfile('latent_atlas')?.archetype, 'electromagnetic');
assert.equal(getStyleAudioProfile('slice_scanner')?.archetype, 'telemetry');
assert.equal(getStyleAudioProfile('schlieren')?.archetype, 'optical');
assert.equal(getStyleAudioProfile('electron_scope')?.archetype, 'scan');

const phraseContext = (kind: 'build' | 'drop' | 'breakdown') => ({
  phraseIndex: 2,
  phrasePhase: 0.35,
  kind,
  intensity: kind === 'breakdown' ? 0.12 : 0.82,
  low: 0.6,
  mid: 0.7,
  high: 0.5,
  flux: kind === 'drop' ? 0.85 : 0.12,
  tension: kind === 'drop' ? 0.95 : 0.45,
  contrast: 0.7,
  transientDensity: kind === 'drop' ? 0.9 : 0.2,
  boundary: 0.5,
});

const styleId = 'lsystem_syntax_tree' as never;
const neutral = resolveStyleAudioControls(styleId, base);
const build = resolveStyleAudioControls(styleId, { ...base, choreography: phraseContext('build') });
const drop = resolveStyleAudioControls(styleId, { ...base, choreography: phraseContext('drop') });
const breakdown = resolveStyleAudioControls(styleId, { ...base, choreography: phraseContext('breakdown') });
assert.ok((build.geometry?.growth ?? 0) > (neutral.geometry?.growth ?? 0), 'Build sections should emphasise growth.');
assert.ok((drop.geometry?.splitting ?? 0) > (neutral.geometry?.splitting ?? 0), 'Drop sections should emphasise splitting.');
assert.ok((drop.geometry?.reconfiguration ?? 0) > (build.geometry?.reconfiguration ?? 0), 'Drop sections should trigger stronger reconfiguration than builds.');
assert.ok(build.motion.low > neutral.motion.low, 'Build sections must affect the frequency band consumed by branching renderers.');
assert.ok(drop.motion.transient > build.motion.transient, 'Drop sections must affect the transient band consumed by renderer functions.');
assert.ok(breakdown.density < neutral.density, 'Breakdowns should thin the visual field.');

assert.equal(getStyleAudioProfile('shape_migration')?.archetype, 'sculptural');
assert.equal(getStyleAudioProfile('mycelium_volume')?.archetype, 'biological');
assert.equal(getStyleAudioProfile('lenia_bestiary')?.archetype, 'cellular');
assert.equal(getStyleAudioProfile('fractal_flame')?.archetype, 'fractal');
assert.equal(getStyleAudioProfile('powder_chamber')?.archetype, 'material');
assert.equal(getStyleAudioProfile('ct_stack')?.archetype, 'scan');
assert.equal(getStyleAudioProfile('splat_dissolve')?.archetype, 'material');
assert.equal(getStyleAudioProfile('voxel_decay')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('cable_harness')?.archetype, 'mechanical');
assert.equal(getStyleAudioProfile('rutt_etra_relief')?.archetype, 'optical');
assert.equal(getStyleAudioProfile('exploded_assembly')?.archetype, 'mechanical');
assert.equal(getStyleAudioProfile('fold_engine')?.archetype, 'sculptural');
assert.equal(getStyleAudioProfile('mercury_studio')?.archetype, 'optical');
assert.equal(getStyleAudioProfile('macroblock_rot')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('time_cube')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('monitor_loop')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('stride_break')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('machine_archaeology')?.archetype, 'mechanical');
assert.equal(getStyleAudioProfile('circuit_organisms')?.archetype, 'electromagnetic');
assert.equal(getStyleAudioProfile('mechanical_metamorphosis')?.archetype, 'mechanical');
assert.equal(getStyleAudioProfile('fractured_architecture')?.archetype, 'fractured');
assert.equal(getStyleAudioProfile('synthetic_nervous_system')?.archetype, 'biological');

console.log('Renderer audio profiles passed: semantic archetypes and phrase-specific structural routing across all 444 styles.');
