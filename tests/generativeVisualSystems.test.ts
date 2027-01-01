import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import { getStyleAudioProfileCount } from '../src/visuals/styleAudioProfiles';
import { createAudioMotionState } from '../src/visuals/audioMotion';
import {
  drawMorphicNetwork,
  drawSpectralCube,
  drawNetworkTypography,
  drawTextureMatrix,
  deriveMorphicNetworkControls,
  deriveSpectralCubeControls,
  deriveNetworkTypographyControls,
  deriveTextureMatrixControls,
} from '../src/visuals/generative';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { getGenerativeDelta } from '../src/visuals/generative/shared';
import type { SoundRoleSignals } from '../src/visuals/soundEvents';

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
assert.ok(deriveMorphicNetworkControls(highs).splitting > deriveMorphicNetworkControls(bass).splitting);
assert.ok(deriveMorphicNetworkControls(motion({ low: 0.95 })).curvature
  > deriveMorphicNetworkControls(motion({ high: 0.95 })).curvature);

assert.ok(deriveSpectralCubeControls(bass).pressure > deriveSpectralCubeControls(highs).pressure);
assert.ok(deriveSpectralCubeControls(mids).twist > deriveSpectralCubeControls(bass).twist);
assert.ok(deriveSpectralCubeControls(highs).sparks > deriveSpectralCubeControls(bass).sparks);
assert.ok(deriveSpectralCubeControls(flux).spectralBurst
  > deriveSpectralCubeControls(mids).spectralBurst);

assert.ok(deriveNetworkTypographyControls(bass).displacement > deriveNetworkTypographyControls(highs).displacement);
assert.ok(deriveNetworkTypographyControls(flux).fragmentation > deriveNetworkTypographyControls(mids).fragmentation);
assert.ok(deriveNetworkTypographyControls(mids).reassembly > deriveNetworkTypographyControls(flux).reassembly);
assert.ok(deriveNetworkTypographyControls(highs).scan > deriveNetworkTypographyControls(bass).scan);
assert.ok(deriveNetworkTypographyControls(flux).chromaticSplit
  > deriveNetworkTypographyControls(mids).chromaticSplit);

const soundRoles: SoundRoleSignals = { kick: 1, snare: 1, bass: 1, pluck: 1, glitch: 1, feedback: 1 };
const eventMorphic = deriveMorphicNetworkControls(motion({}), soundRoles);
const eventCube = deriveSpectralCubeControls(motion({}), soundRoles);
const eventType = deriveNetworkTypographyControls(motion({}), soundRoles);
assert.ok(eventMorphic.expansion > deriveMorphicNetworkControls(motion({})).expansion);
assert.ok(eventMorphic.branching > deriveMorphicNetworkControls(motion({})).branching);
assert.ok(eventMorphic.splitting > deriveMorphicNetworkControls(motion({})).splitting);
assert.ok(eventCube.pressure > deriveSpectralCubeControls(motion({})).pressure);
assert.ok(eventCube.sparks > deriveSpectralCubeControls(motion({})).sparks);
assert.ok(eventType.fragmentation > deriveNetworkTypographyControls(motion({})).fragmentation);
assert.ok(eventType.reassembly > deriveNetworkTypographyControls(motion({})).reassembly);

assert.deepEqual(
  deriveTextureMatrixControls(bass),
  deriveTextureMatrixControls(highs),
  'Texture Matrix must remain sound-agnostic; its evolution is procedural, not spectral.',
);

const outputs = [
  Object.values(deriveMorphicNetworkControls(mids)).join('|'),
  Object.values(deriveSpectralCubeControls(mids)).join('|'),
  Object.values(deriveNetworkTypographyControls(mids)).join('|'),
  Object.values(deriveTextureMatrixControls(mids)).join('|'),
];
assert.equal(new Set(outputs).size, 4, 'Each generative system must keep a distinct structural design.');

function createCanvasStub(): CanvasRenderingContext2D {
  const noop = () => undefined;
  const gradient = { addColorStop: noop };
  return {
    save: noop, restore: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, ellipse: noop,
    bezierCurveTo: noop, rect: noop, clip: noop,
    fill: noop, stroke: noop, fillRect: noop, strokeRect: noop,
    translate: noop, rotate: noop, scale: noop, fillText: noop,
    measureText: () => ({ width: 120 }) as TextMetrics,
    createRadialGradient: () => gradient as unknown as CanvasGradient,
  } as unknown as CanvasRenderingContext2D;
}

function createRenderContext(
  visualMotion: ReturnType<typeof createAudioMotionState>,
  width: number,
  height: number,
): StyleRenderCtx {
  let remembered: unknown;
  return {
    ctx: createCanvasStub(),
    mx: 0, my: 0, w: width, h: height, s: 1,
    motion: visualMotion,
    dtScale: 1,
    reducedMotion: false,
    patch: { seed: 'generative-render-smoke', exportConfig: { durationSec: 15 } },
    memory: <T>(init: () => T): T => {
      if (remembered === undefined) remembered = init();
      return remembered as T;
    },
  } as unknown as StyleRenderCtx;
}

const renderers = [
  drawMorphicNetwork,
  drawSpectralCube,
  drawNetworkTypography,
  drawTextureMatrix,
];
for (const [width, height] of [[1080, 1920], [1920, 1080], [1080, 1080]]) {
  for (const render of renderers) {
    const context = createRenderContext(motion({ mid: 0.62, high: 0.43, flux: 0.32 }), width, height);
    render(context);
    render(context);
  }
}

console.log('Generative visual systems passed: band-role controls, three-format renderer smoke coverage, sound-agnostic Texture Matrix and catalogue registration.');
