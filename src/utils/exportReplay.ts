import type { AudioFrameData, StudioPatch, TrackBeatState } from '../types';
import type { EditorOverlaySnapshot, EditorVisualLayerSnapshot } from '../editor/types';

export function cloneTrackBeatState(state: TrackBeatState): TrackBeatState {
  return {
    ...state,
    ...(state.choreography ? { choreography: { ...state.choreography } } : {}),
  };
}

export const CAPTURE_WAVE_SAMPLES = 512;
export const FULL_WAVE_SAMPLES = 1024;

export interface CompactAudioFrame {
  leftQ: Int16Array;
  rightQ: Int16Array;
  spectrum: Uint8Array;
  peakLevel: number;
  rmsLevel: number;
  subEnergy: number;
  midEnergy: number;
  highEnergy: number;
  spectralCentroid: number;
  spectralFlatness: number;
  zeroCrossingRate: number;
  phaseCorrelation: number;
  clickPulse: number;
  tonePulse: number;
  noisePulse: number;
  subPulse: number;
  grainPulse: number;
  bytePulse: number;
  lastRatio: number;
}

export interface LoggedStepEvent {
  t: number; // ms since capture began
  step: number;
}

export interface LoggedFrame {
  t: number; // ms since capture began
  frame: CompactAudioFrame;
  step: number;
  track: TrackBeatState | null;
  patch: StudioPatch;
  stepEvents?: LoggedStepEvent[];
  editorVisualLayers?: EditorVisualLayerSnapshot[];
  editorOverlays?: EditorOverlaySnapshot[];
}

export interface ReplayStepEvent extends LoggedStepEvent {
  frame: CompactAudioFrame;
}

/** Advance the captured-audio cursor to the latest sample at or before an output-frame time. */
export function advanceReplayFrameCursor(
  log: readonly LoggedFrame[],
  cursor: number,
  timeMs: number
): { frameIndex: number; nextCursor: number } {
  if (log.length === 0) return { frameIndex: -1, nextCursor: 0 };
  let next = Math.max(0, Math.min(log.length - 1, Math.floor(cursor)));
  while (next < log.length - 1 && log[next + 1].t <= timeMs) next++;
  return { frameIndex: next, nextCursor: next };
}

/** Flatten captured step transitions while retaining their source audio snapshots. */
export function buildStepEventTimeline(log: readonly LoggedFrame[]): ReplayStepEvent[] {
  const events: ReplayStepEvent[] = [];
  for (const entry of log) {
    for (const event of entry.stepEvents ?? []) {
      if (!Number.isFinite(event.t) || !Number.isInteger(event.step) || event.step < 0) continue;
      events.push({ t: Math.max(0, event.t), step: event.step, frame: entry.frame });
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

/** Return each event due at or before a render timestamp, advancing a stable cursor. */
export function takeStepEventsThrough(
  timeline: readonly ReplayStepEvent[],
  cursor: number,
  timeMs: number
): { events: ReplayStepEvent[]; nextCursor: number } {
  const start = Math.max(0, Math.min(timeline.length, Math.floor(cursor)));
  let nextCursor = start;
  while (nextCursor < timeline.length && timeline[nextCursor].t <= timeMs + 0.001) {
    nextCursor++;
  }
  return { events: timeline.slice(start, nextCursor), nextCursor };
}

function quantizeWave(src: Float32Array): Int16Array {
  const out = new Int16Array(CAPTURE_WAVE_SAMPLES);
  const ratio = src.length / CAPTURE_WAVE_SAMPLES;
  for (let i = 0; i < CAPTURE_WAVE_SAMPLES; i++) {
    const v = src[Math.min(src.length - 1, Math.floor(i * ratio))];
    const clamped = v < -1 ? -1 : v > 1 ? 1 : v;
    out[i] = Math.round(clamped * 32767);
  }
  return out;
}

function dequantizeWave(src: Int16Array, target: Float32Array<ArrayBuffer>): void {
  const n = src.length;
  const maxSrc = n - 1;
  const scale = 1 / 32767;
  for (let i = 0; i < target.length; i++) {
    const pos = (i / (target.length - 1)) * maxSrc;
    const i0 = Math.floor(pos);
    const i1 = i0 < maxSrc ? i0 + 1 : maxSrc;
    const frac = pos - i0;
    const s0 = src[i0] * scale;
    const s1 = src[i1] * scale;
    target[i] = s0 + (s1 - s0) * frac;
  }
}

/** Pack an AudioFrameData into a compact quantized snapshot (~2.3 KB vs ~8.45 KB) */
export function compactAudioFrame(f: AudioFrameData): CompactAudioFrame {
  return {
    leftQ: quantizeWave(f.leftTime),
    rightQ: quantizeWave(f.rightTime),
    spectrum: f.spectrum.slice(),
    peakLevel: f.peakLevel,
    rmsLevel: f.rmsLevel,
    subEnergy: f.subEnergy,
    midEnergy: f.midEnergy,
    highEnergy: f.highEnergy,
    spectralCentroid: f.spectralCentroid,
    spectralFlatness: f.spectralFlatness,
    zeroCrossingRate: f.zeroCrossingRate,
    phaseCorrelation: f.phaseCorrelation,
    clickPulse: f.clickPulse,
    tonePulse: f.tonePulse,
    noisePulse: f.noisePulse,
    subPulse: f.subPulse,
    grainPulse: f.grainPulse,
    bytePulse: f.bytePulse,
    lastRatio: f.lastRatio,
  };
}

/** Expand a compact frame into reusable Float32/Uint8 scratch buffers for rendering */
export function expandAudioFrame(
  c: CompactAudioFrame,
  leftBuf: Float32Array<ArrayBuffer>,
  rightBuf: Float32Array<ArrayBuffer>,
  specBuf: Uint8Array<ArrayBuffer>
): AudioFrameData {
  dequantizeWave(c.leftQ, leftBuf);
  dequantizeWave(c.rightQ, rightBuf);
  specBuf.set(c.spectrum.subarray(0, specBuf.length));
  return {
    leftTime: leftBuf,
    rightTime: rightBuf,
    spectrum: specBuf,
    peakLevel: c.peakLevel,
    rmsLevel: c.rmsLevel,
    subEnergy: c.subEnergy,
    midEnergy: c.midEnergy,
    highEnergy: c.highEnergy,
    spectralCentroid: c.spectralCentroid,
    spectralFlatness: c.spectralFlatness,
    zeroCrossingRate: c.zeroCrossingRate,
    phaseCorrelation: c.phaseCorrelation,
    clickPulse: c.clickPulse,
    tonePulse: c.tonePulse,
    noisePulse: c.noisePulse,
    subPulse: c.subPulse,
    grainPulse: c.grainPulse,
    bytePulse: c.bytePulse,
    lastRatio: c.lastRatio,
  };
}
