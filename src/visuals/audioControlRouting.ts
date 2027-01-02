import type { AudioControlRoute, AudioFrameData, VisualParams } from '../types';

export type AudioControlSmoothingState = Record<string, number>;

const TARGET_LIMITS: Record<AudioControlRoute['target'], [number, number]> = {
  complexity: [0, 1],
  barcodeDensity: [0, 1],
  glow: [0, 1],
  vectorScale: [0.1, 3],
};

function readBandEnergy(frame: AudioFrameData, minHz: number, maxHz: number): number {
  const spectrum = frame.spectrum;
  if (!spectrum.length) return 0;
  const binHz = frame.spectrumBinHz && frame.spectrumBinHz > 0
    ? frame.spectrumBinHz
    : 22050 / spectrum.length;
  const start = Math.max(0, Math.min(spectrum.length - 1, Math.floor(minHz / binHz)));
  const end = Math.max(start + 1, Math.min(spectrum.length, Math.ceil(maxHz / binHz)));
  let sum = 0;
  for (let index = start; index < end; index++) {
    const sample = spectrum[index] / 255;
    sum += sample * sample;
  }
  return Math.sqrt(sum / Math.max(1, end - start));
}

/** Apply saved spectrum ranges to Composite controls with deterministic dt-scaled smoothing. */
export function applyAudioControlRoutes(
  visual: VisualParams,
  frame: AudioFrameData,
  dtScale: number,
  state: AudioControlSmoothingState,
): VisualParams {
  const routes = visual.audioControlRoutes;
  if (!routes?.length) return visual;
  const result = { ...visual };
  for (const route of routes) {
    if (!route.enabled) continue;
    const raw = readBandEnergy(frame, route.minHz, route.maxHz);
    const previous = state[route.id];
    const alpha = previous === undefined ? 1 : 1 - Math.pow(route.smoothing, Math.max(0, dtScale));
    const smoothed = previous === undefined ? raw : previous + (raw - previous) * alpha;
    state[route.id] = smoothed;
    const [min, max] = TARGET_LIMITS[route.target];
    result[route.target] = Math.max(min, Math.min(max, result[route.target] + smoothed * route.amount));
  }
  return result;
}
