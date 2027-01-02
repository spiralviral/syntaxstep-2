import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import { STUDIO_PRESETS } from '../src/data/presets';
import { renderExtendedStyle } from '../src/visuals/styles';
import { SyntaxstepVisualEngine } from '../src/visuals/engine';
import type { StyleRenderCtx } from '../src/visuals/styles/types';

let activeTrace: string[] = [];

function valueKey(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? value.toFixed(5) : String(value);
  if (typeof value === 'string' || typeof value === 'boolean' || value == null) return String(value);
  if (ArrayBuffer.isView(value)) return `typed-array:${(value as unknown as { length?: number }).length ?? 0}`;
  return Object.prototype.toString.call(value);
}

class AuditPath2D {
  constructor(_path?: string | AuditPath2D) {}
  moveTo(...args: number[]): void { activeTrace.push(`path.moveTo:${args.map(valueKey).join(',')}`); }
  lineTo(...args: number[]): void { activeTrace.push(`path.lineTo:${args.map(valueKey).join(',')}`); }
  arc(...args: number[]): void { activeTrace.push(`path.arc:${args.map(valueKey).join(',')}`); }
  arcTo(...args: number[]): void { activeTrace.push(`path.arcTo:${args.map(valueKey).join(',')}`); }
  ellipse(...args: number[]): void { activeTrace.push(`path.ellipse:${args.map(valueKey).join(',')}`); }
  rect(...args: number[]): void { activeTrace.push(`path.rect:${args.map(valueKey).join(',')}`); }
  roundRect(...args: number[]): void { activeTrace.push(`path.roundRect:${args.map(valueKey).join(',')}`); }
  quadraticCurveTo(...args: number[]): void { activeTrace.push(`path.quadratic:${args.map(valueKey).join(',')}`); }
  bezierCurveTo(...args: number[]): void { activeTrace.push(`path.bezier:${args.map(valueKey).join(',')}`); }
  closePath(): void { activeTrace.push('path.close'); }
  addPath(): void { activeTrace.push('path.add'); }
}

Object.defineProperty(globalThis, 'Path2D', { configurable: true, value: AuditPath2D });

const canvasMethods = new Set([
  'save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse',
  'rect', 'roundRect', 'quadraticCurveTo', 'bezierCurveTo', 'fill', 'stroke',
  'fillRect', 'strokeRect', 'clearRect', 'clip', 'translate', 'rotate', 'scale',
  'transform', 'setTransform', 'resetTransform', 'drawImage', 'putImageData',
  'setLineDash', 'strokeText', 'fillText', 'scrollPathIntoView',
]);
const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const gradient = { addColorStop: (offset: number, color: string) => activeTrace.push(`gradient:${offset}:${color}`) };

function createAuditContext(width: number, height: number): CanvasRenderingContext2D {
  const canvas = {
    width,
    height,
    getContext: () => createAuditContext(width, height),
  } as unknown as HTMLCanvasElement;
  const target: Record<string, unknown> = {
    canvas,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    imageSmoothingEnabled: true,
    shadowBlur: 0,
    shadowColor: '#000000',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
  };
  return new Proxy(target, {
    get(object, key) {
      if (key in object) return object[key as string];
      if (key === 'getTransform') return () => identity;
      if (key === 'getLineDash') return () => [];
      if (key === 'measureText') return () => ({ width: 80, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createConicGradient') {
        return (...args: unknown[]) => { activeTrace.push(`${String(key)}:${args.map(valueKey).join(',')}`); return gradient; };
      }
      if (key === 'createPattern') return () => gradient;
      if (key === 'getImageData' || key === 'createImageData') {
        return () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 });
      }
      if (key === 'isPointInPath' || key === 'isPointInStroke') return () => false;
      if (key === 'getContextAttributes') return () => ({ alpha: true });
      if (typeof key === 'string' && canvasMethods.has(key)) {
        return (...args: unknown[]) => activeTrace.push(`${key}:${args.map(valueKey).join(',')}`);
      }
      return undefined;
    },
    set(object, key, value) {
      activeTrace.push(`set:${String(key)}:${valueKey(value)}`);
      object[key as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`Unexpected DOM element requested by a visual preset: ${tag}`);
      return {
        width: 1,
        height: 1,
        getContext: () => createAuditContext(1, 1),
      };
    },
  },
});

function makeContext(width: number, height: number, driven: boolean): StyleRenderCtx {
  const spectrum = Uint8Array.from({ length: 256 }, (_, index) => {
    const value = driven
      ? index < 18 ? 0.94 : index <= 112 ? 0.82 : 0.9
      : 0.08 + Math.sin(index * 0.071) * 0.035;
    return Math.round(Math.max(0, Math.min(1, value)) * 255);
  });
  const motion = driven
    ? { bass: 0.88, low: 0.72, mid: 0.81, high: 0.92, air: 0.68, rms: 0.8, centroid: 0.72, stereo: 0.84, flux: 0.86, transient: 0.78, energy: 0.88, movement: 0.82, phase: 0.74 }
    : { bass: 0.12, low: 0.16, mid: 0.18, high: 0.14, air: 0.12, rms: 0.16, centroid: 0.25, stereo: 0.08, flux: 0.04, transient: 0.03, energy: 0.14, movement: 0.08, phase: 0.02 };
  motion.movement = 0.08;
  motion.phase = 0.02;
  motion.rms = 0.45;
  motion.energy = 0.45;
  const frame = {
    leftTime: Float32Array.from({ length: 256 }, (_, index) => Math.sin(index * (driven ? 0.13 : 0.07))),
    rightTime: Float32Array.from({ length: 256 }, (_, index) => Math.cos(index * (driven ? 0.11 : 0.09))),
    spectrum,
    peakLevel: 0.6,
    rmsLevel: 0.45,
    subEnergy: driven ? 0.88 : 0.12,
    midEnergy: driven ? 0.76 : 0.18,
    highEnergy: driven ? 0.9 : 0.14,
    spectralCentroid: driven ? 0.78 : 0.25,
    spectralFlatness: driven ? 0.68 : 0.12,
    zeroCrossingRate: driven ? 0.72 : 0.08,
    phaseCorrelation: driven ? -0.72 : 0.12,
    clickPulse: driven ? 0.92 : 0.02,
    tonePulse: driven ? 0.86 : 0.04,
    noisePulse: driven ? 0.8 : 0.03,
    subPulse: driven ? 0.94 : 0.02,
    grainPulse: driven ? 0.78 : 0.02,
    bytePulse: driven ? 0.9 : 0.02,
    lastRatio: driven ? 1.5 : 0.5,
  };
  const layout = height > width ? 'portrait' : width === height ? 'square' : 'landscape';
  let remembered: unknown;
  const specHistory = new Float32Array(256 * 32);
  for (let column = 0; column < 32; column++) {
    const timeScale = 0.72 + (column % 7) * 0.045;
    for (let bin = 0; bin < 256; bin++) {
      specHistory[column * 256 + bin] = (spectrum[bin] / 255) * timeScale;
    }
  }
  const ctx = createAuditContext(width, height);
  return {
    ctx,
    mx: 0, my: 0, w: width, h: height, s: 1, vectorScale: 1,
    frame,
    motion,
    geometry: {
      branching: driven ? 0.88 : 0.12,
      splitting: driven ? 0.92 : 0.08,
      layering: driven ? 0.78 : 0.16,
      erosion: driven ? 0.72 : 0.12,
      growth: driven ? 0.9 : 0.14,
      deformation: driven ? 0.86 : 0.1,
      reconfiguration: driven ? 0.84 : 0.08,
    },
    beat: {
      phase: 0.12, beatInBar: 0, beatsPerBar: 4,
      bar: 0, isDrop: false, build: 0,
      newBeat: false, newBar: false, kick: false, snare: false, hat: false,
    },
    choreography: undefined,
    composition: {
      profile: { layout },
      frame: { x: 0, y: 0, width, height, focalX: width / 2, focalY: height / 2 },
    },
    patch: {
      ...STUDIO_PRESETS[0],
      seed: 'preset-audit-fixed-seed',
      exportConfig: {
        ...STUDIO_PRESETS[0].exportConfig,
        aspectRatio: layout === 'portrait' ? '9:16' : layout === 'square' ? '1:1' : '16:9',
      },
    },
    currentStep: 0,
    phase: 0.35,
    energyFlux: 0.04,
    seedOffset: 23,
    pal: { bg: '#000000', fg: '#ffffff', fgHigh: '#ffffff', accent: '#ff0000' },
    complexity: 0.24,
    density: 0.2,
    glow: 0.4,
    isPlaying: true,
    reducedMotion: false,
    specHistory,
    specHistoryCols: 32,
    specHistoryBins: 256,
    specHistoryPtr: 0,
    slitCanvas: {
      width: 256,
      height: 64,
      getContext: () => createAuditContext(256, 64),
    } as unknown as HTMLCanvasElement,
    lifeGrid: new Uint8Array(400),
    lifeCols: 20,
    lifeRows: 20,
    dtScale: 1,
    gpu: () => false,
    memory: <T>(init: () => T): T => {
      if (remembered === undefined) remembered = init();
      return remembered as T;
    },
  } as unknown as StyleRenderCtx;
}

const temporalRenderers = new Set([
  'drip_wall', 'crackle_glaze', 'plumage', 'shibori', 'domino_run', 'louvre_wall',
  'scratchboard', 'cross_stitch', 'growth_rings', 'tall_grass', 'cut_grid', 'scrawl',
  'string_loom', 'quarry', 'velvet_curtain', 'marbled_ink', 'torn_collage',
  'nazca_linework', 'maze_carver', 'true_datamosh', 'curl_smoke', 'mycelium_volume',
]);

function renderSignature(id: string, width: number, height: number, driven: boolean): string {
  activeTrace = [];
  const rc = makeContext(width, height, driven);
  const frameCount = temporalRenderers.has(id) ? 8 : 1;
  for (let frame = 0; frame < frameCount; frame++) {
    assert.equal(renderExtendedStyle(id as never, rc), true, `${id} must have a registered renderer.`);
  }
  let hash = 2166136261;
  for (const entry of activeTrace) {
    for (let index = 0; index < entry.length; index++) {
      hash = Math.imul(hash ^ entry.charCodeAt(index), 16777619);
    }
  }
  return `${activeTrace.length}:${(hash >>> 0).toString(16)}`;
}

function renderBeatSignature(id: string, beatHit: boolean): string {
  activeTrace = [];
  const rc = makeContext(960, 540, false);
  if (beatHit) {
    rc.beat = {
      ...rc.beat,
      phase: 0.78,
      beatInBar: 3,
      bar: 2,
      isDrop: true,
      build: 0.92,
      newBeat: true,
      newBar: true,
      kick: true,
      snare: true,
      hat: true,
    };
  }
  for (let frame = 0; frame < 8; frame++) {
    assert.equal(renderExtendedStyle(id as never, rc), true, `${id} must have a registered renderer.`);
  }
  let hash = 2166136261;
  for (const entry of activeTrace) {
    for (let index = 0; index < entry.length; index++) {
      hash = Math.imul(hash ^ entry.charCodeAt(index), 16777619);
    }
  }
  return `${activeTrace.length}:${(hash >>> 0).toString(16)}`;
}

assert.equal(VISUAL_STYLES.length, 427, 'The full 427-preset catalogue must remain intact.');
assert.equal(new Set(VISUAL_STYLES.map((style) => style.id)).size, 427, 'Preset IDs must remain unique.');
assert.deepEqual(
  VISUAL_STYLES.filter((style) => style.index === '411').map((style) => style.id).sort(),
  ['morphic_network', 'pin_lens_array'],
  'Preserve the documented duplicate index 411 until its catalogue history is resolved.',
);
assert.equal(VISUAL_STYLES.some((style) => style.index === '293'), false,
  'Do not silently reuse the intentionally unassigned index 293.');

const extendedStyles = VISUAL_STYLES.filter((style) => !style.isCore);
assert.equal(extendedStyles.length, 421, 'All non-core catalogue entries must be covered by the extended renderer registry.');
const failedAudioResponse: string[] = [];
for (const style of extendedStyles) {
  const quiet = renderSignature(style.id, 960, 540, false);
  assert.ok(Number(quiet.split(':')[0]) > 0,
    `${style.index} ${style.label} must emit landscape drawing commands.`);
  const repeated = renderSignature(style.id, 960, 540, false);
  assert.equal(repeated, quiet, `${style.index} ${style.label} must render deterministically from a fixed context.`);

  const portrait = renderSignature(style.id, 540, 960, false);
  assert.ok(Number(portrait.split(':')[0]) > 0, `${style.index} ${style.label} must emit drawing commands in 9:16.`);

  if (style.id !== 'texture_matrix' && style.id !== 'one_beat_alignment') {
    const driven = renderSignature(style.id, 960, 540, true);
    if (driven === quiet) failedAudioResponse.push(`${style.index} ${style.label} (${style.id})`);
  }
}
assert.deepEqual(failedAudioResponse, [],
  `Every sound-reactive renderer must change its actual Canvas output under a contrasting audio passage. Failed: ${failedAudioResponse.join(', ')}`);


function renderCoreSignature(id: string, width: number, height: number, driven: boolean): string {
  activeTrace = [];
  const rc = makeContext(width, height, driven);
  const aspectRatio = height > width ? '9:16' : '16:9';
  const patch = {
    ...STUDIO_PRESETS[0],
    seed: 'preset-audit-fixed-seed',
    exportConfig: { ...STUDIO_PRESETS[0].exportConfig, aspectRatio },
    visual: {
      ...STUDIO_PRESETS[0].visual,
      mode: id as never,
      complexity: rc.complexity,
    },
  };
  const engine = new SyntaxstepVisualEngine('preset-audit-fixed-seed', 110);
  engine.render(rc.ctx, width, height, rc.frame as never, patch as never, driven ? 8 : 0, false, false, { nowMs: 1000 });
  let hash = 2166136261;
  for (const entry of activeTrace) {
    for (let index = 0; index < entry.length; index++) {
      hash = Math.imul(hash ^ entry.charCodeAt(index), 16777619);
    }
  }
  return `${activeTrace.length}:${(hash >>> 0).toString(16)}`;
}

assert.notEqual(
  renderBeatSignature('one_beat_alignment', true),
  renderBeatSignature('one_beat_alignment', false),
  'One-Beat Alignment is intentionally beat-led and must respond to beat phase and bar events.',
);

const coreStyles = VISUAL_STYLES.filter((style) => style.isCore);
assert.equal(coreStyles.length, 6, 'The six engine-native styles must remain part of the catalogue audit.');
for (const style of coreStyles) {
  const quiet = renderCoreSignature(style.id, 960, 540, false);
  assert.ok(Number(quiet.split(':')[0]) > 0, `${style.index} ${style.label} must emit engine drawing commands.`);
  assert.equal(renderCoreSignature(style.id, 960, 540, false), quiet,
    `${style.index} ${style.label} must render deterministically from a fixed engine state.`);
  assert.notEqual(renderCoreSignature(style.id, 960, 540, true), quiet,
    `${style.index} ${style.label} must change its actual drawing output under a contrasting audio passage.`);
  const portrait = renderCoreSignature(style.id, 540, 960, false);
  assert.ok(Number(portrait.split(':')[0]) > 0,
    `${style.index} ${style.label} must emit drawing commands in 9:16.`);
}

console.log(`Preset audit passed: ${extendedStyles.length} extended renderers, deterministic replay, portrait rendering and actual audio-response coverage.`);
