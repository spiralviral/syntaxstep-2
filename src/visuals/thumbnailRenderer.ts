import { BUILTIN_PRESETS, clonePatch } from '../data/presets';
import { AudioFrameData, StudioPatch, VisualMode } from '../types';
import { SyntaxstepVisualEngine } from './engine';

const THUMB_SEED = 'THUMB-01';
const THUMB_WIDTH = 240;
const THUMB_HEIGHT = 135;

export interface ThumbnailSpec {
  cacheKey: string;
  mode: VisualMode;
  inverted: boolean;
  seed?: string;
  automataRule?: StudioPatch['visual']['automataRule'];
  complexity?: number;
  width?: number;
  height?: number;
}

const cache = new Map<string, string>();
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedCtx: CanvasRenderingContext2D | null = null;
let sharedEngine: SyntaxstepVisualEngine | null = null;
let canonicalFrame: AudioFrameData | null = null;

interface QueueJob {
  spec: ThumbnailSpec;
  callbacks: Set<(url: string) => void>;
}

const queue = new Map<string, QueueJob>();
let draining = false;

function buildCanonicalFrame(): AudioFrameData {
  if (canonicalFrame) return canonicalFrame;
  const waveLen = 1024;
  const leftTime = new Float32Array(new ArrayBuffer(waveLen * 4));
  const rightTime = new Float32Array(new ArrayBuffer(waveLen * 4));
  const spectrum = new Uint8Array(new ArrayBuffer(256));

  for (let i = 0; i < waveLen; i++) {
    const t = (i / waveLen) * Math.PI * 2;
    leftTime[i] =
      Math.sin(t * 3) * 0.52 +
      Math.sin(t * 7 + 0.4) * 0.24 +
      Math.cos(t * 17) * 0.12;
    rightTime[i] =
      Math.cos(t * 3 + 0.6) * 0.48 +
      Math.sin(t * 5 - 0.3) * 0.28 +
      Math.sin(t * 13) * 0.14;
  }
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const bass = Math.exp(-Math.pow((x - 0.08) / 0.09, 2)) * 225;
    const mid = Math.exp(-Math.pow((x - 0.36) / 0.16, 2)) * 165;
    const high = Math.exp(-Math.pow((x - 0.74) / 0.14, 2)) * 118;
    const ripple = (Math.sin(i * 0.55) * 0.5 + 0.5) * 28;
    spectrum[i] = Math.max(0, Math.min(255, Math.round(bass + mid + high + ripple)));
  }

  canonicalFrame = {
    leftTime,
    rightTime,
    spectrum,
    peakLevel: 0.84,
    rmsLevel: 0.52,
    subEnergy: 0.76,
    midEnergy: 0.54,
    highEnergy: 0.42,
    spectralCentroid: 0.46,
    spectralFlatness: 0.24,
    zeroCrossingRate: 0.18,
    phaseCorrelation: 0.62,
    clickPulse: 0.58,
    tonePulse: 0.44,
    noisePulse: 0.26,
    subPulse: 0.82,
    grainPulse: 0.38,
    bytePulse: 0.52,
    lastRatio: 1.5,
  };
  return canonicalFrame;
}

function renderSpecNow(spec: ThumbnailSpec): string | null {
  if (typeof document === 'undefined') return null;
  const hit = cache.get(spec.cacheKey);
  if (hit) return hit;

  const w = spec.width ?? THUMB_WIDTH;
  const h = spec.height ?? THUMB_HEIGHT;

  if (!sharedCanvas) {
    sharedCanvas = document.createElement('canvas');
    sharedCtx = sharedCanvas.getContext('2d', { alpha: false });
  }
  if (!sharedCtx || !sharedCanvas) return null;

  if (sharedCanvas.width !== w || sharedCanvas.height !== h) {
    sharedCanvas.width = w;
    sharedCanvas.height = h;
  }

  const seed = spec.seed ?? THUMB_SEED;
  const rule = spec.automataRule ?? 110;
  if (!sharedEngine) {
    sharedEngine = new SyntaxstepVisualEngine(seed, rule);
  } else {
    sharedEngine.resetLoop(seed, rule);
  }

  const patch = clonePatch(BUILTIN_PRESETS[0]);
  patch.seed = seed;
  patch.visual.mode = spec.mode;
  patch.visual.inverted = spec.inverted;
  patch.visual.automataRule = rule;
  patch.visual.exclusionFlash = false;
  if (typeof spec.complexity === 'number') {
    patch.visual.complexity = spec.complexity;
  }

  const frame = buildCanonicalFrame();
  const baseW = 960;
  const baseH = 540;
  sharedCtx.setTransform(w / baseW, 0, 0, h / baseH, 0, 0);
  sharedCtx.globalAlpha = 1;
  sharedCtx.lineCap = 'butt';
  sharedCtx.lineJoin = 'miter';
  sharedCtx.textAlign = 'start';
  sharedCtx.textBaseline = 'alphabetic';

  try {
    // Advance 3 deterministic micro-steps so trail/automata/depth styles populate clearly
    for (let step = 0; step < 3; step++) {
      sharedEngine.render(
        sharedCtx,
        baseW,
        baseH,
        frame,
        patch,
        step * 4,
        true,
        false,
        {
          nowMs: step * 125,
          showFrameOverlay: false,
          hits: step === 2 ? { kick: true, snare: false, hat: true } : undefined,
        }
      );
    }
    const dataUrl = sharedCanvas.toDataURL('image/png');
    cache.set(spec.cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

function scheduleDrain(): void {
  if (draining || queue.size === 0) return;
  draining = true;

  const runNext = () => {
    const first = queue.entries().next();
    if (first.done) {
      draining = false;
      return;
    }
    const [key, job] = first.value;
    queue.delete(key);
    const url = renderSpecNow(job.spec);
    if (url) {
      job.callbacks.forEach((cb) => cb(url));
    }
    if (queue.size > 0) {
      // Yield to the main thread between renders so 60 FPS live playback never stalls
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(runNext, { timeout: 60 });
      } else {
        window.setTimeout(runNext, 18);
      }
    } else {
      draining = false;
    }
  };

  window.setTimeout(runNext, 8);
}

export function getCachedThumbnail(cacheKey: string): string | null {
  return cache.get(cacheKey) ?? null;
}

export function getStyleThumbnailSpec(
  mode: VisualMode,
  inverted: boolean,
  large = false
): ThumbnailSpec {
  const sizeTag = large ? 'L' : 'S';
  return {
    cacheKey: `style:${mode}:${inverted ? '1' : '0'}:${sizeTag}`,
    mode,
    inverted,
    width: large ? 480 : THUMB_WIDTH,
    height: large ? 270 : THUMB_HEIGHT,
  };
}

export function getPresetThumbnailSpec(preset: StudioPatch): ThumbnailSpec {
  return {
    cacheKey: `preset:${preset.id}:${preset.seed}:${preset.visual.mode}:${preset.visual.inverted ? '1' : '0'}`,
    mode: preset.visual.mode,
    inverted: preset.visual.inverted,
    seed: preset.seed,
    automataRule: preset.visual.automataRule,
    complexity: preset.visual.complexity,
    width: 128,
    height: 72,
  };
}

export function requestThumbnail(
  spec: ThumbnailSpec,
  onReady: (url: string) => void
): () => void {
  const hit = cache.get(spec.cacheKey);
  if (hit) {
    onReady(hit);
    return () => {};
  }

  let job = queue.get(spec.cacheKey);
  if (!job) {
    job = { spec, callbacks: new Set() };
    queue.set(spec.cacheKey, job);
  }
  job.callbacks.add(onReady);
  scheduleDrain();

  return () => {
    const existing = queue.get(spec.cacheKey);
    if (!existing) return;
    existing.callbacks.delete(onReady);
    if (existing.callbacks.size === 0) {
      queue.delete(spec.cacheKey);
    }
  };
}
