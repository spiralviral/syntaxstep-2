import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import { getStyleAudioProfileCount } from '../src/visuals/styleAudioProfiles';
import { createAudioMotionState } from '../src/visuals/audioMotion';
import {
  deriveMorphicNetworkControls,
  deriveSpectralCubeControls,
  deriveNetworkTypographyControls,
  deriveTextureMatrixControls,
} from '../src/visuals/generative';
import { getGenerativeDelta } from '../src/visuals/generative/shared';

function motion(overrides: Partial<ReturnType<typeof createAudioMotionState>>) {
  return { ...createAudioMotionState(), ...overrides };
}

const generativeIds = ['morphic_network', 'spectral_cube', 'network_typography', 'texture_matrix'];
const catalogueById = new Map(VISUAL_STYLES.map((style) => [style.id, style]));
for (const id of generativeIds) {
  assert.equal(catalogueById.get(id as never)?.category, 'Generative Systems');
}

assert.equal(getGenerativeDelta(false, 2), 2);
assert.equal(getGenerativeDelta(true, 2), 0, 'Reduced motion freezes procedural clocks.');
assert.equal(getGenerativeDelta(false, Number.POSITIVE_INFINITY), 0);

const bass = motion({ bass: 0.95, energy: 0.65 });
const mids = motion({ mid: 0.92, movement: 0.72 });
const highs = motion({ high: 0.94, air: 0.68 });
const flux = motion({ flux: 0.95, transient: 0.78 });
const profiles = [
  deriveMorphicNetworkControls(bass),
  deriveSpectralCubeControls(bass),
  deriveNetworkTypographyControls(bass),
  deriveTextureMatrixControls(bass),
];
assert.equal(VISUAL_STYLES.length, 414);
assert.equal(getStyleAudioProfileCount(), 414);
assert.ok(profiles.every((profile) => Object.values(profile).every((value) => value >= 0 && value <= 1)));

assert.ok(deriveMorphicNetworkControls(bass).expansion > deriveMorphicNetworkControls(highs).expansion);
assert.ok(deriveMorphicNetworkControls(mids).branching > deriveMorphicNetworkControls(bass).branching);
assert.ok(deriveMorphicNetworkControls(flux).mutation > deriveMorphicNetworkControls(mids).mutation);

assert.ok(deriveSpectralCubeControls(bass).pressure > deriveSpectralCubeControls(highs).pressure);
assert.ok(deriveSpectralCubeControls(mids).twist > deriveSpectralCubeControls(bass).twist);
assert.ok(deriveSpectralCubeControls(highs).sparks > deriveSpectralCubeControls(bass).sparks);

assert.ok(deriveNetworkTypographyControls(bass).displacement > deriveNetworkTypographyControls(highs).displacement);
assert.ok(deriveNetworkTypographyControls(flux).fragmentation > deriveNetworkTypographyControls(mids).fragmentation);
assert.ok(deriveNetworkTypographyControls(mids).reassembly > deriveNetworkTypographyControls(flux).reassembly);

assert.ok(deriveTextureMatrixControls(bass).grouping > deriveTextureMatrixControls(highs).grouping);
assert.ok(deriveTextureMatrixControls(highs).microDetail > deriveTextureMatrixControls(bass).microDetail);
assert.ok(deriveTextureMatrixControls(flux).replacement > deriveTextureMatrixControls(mids).replacement);

const outputs = [
  Object.values(deriveMorphicNetworkControls(mids)).join('|'),
  Object.values(deriveSpectralCubeControls(mids)).join('|'),
  Object.values(deriveNetworkTypographyControls(mids)).join('|'),
  Object.values(deriveTextureMatrixControls(mids)).join('|'),
];
assert.equal(new Set(outputs).size, 4, 'Each generative system must keep a distinct audio-to-structure mapping.');

console.log('Generative visual systems passed: four independent audio mappings and complete catalogue registration.');
