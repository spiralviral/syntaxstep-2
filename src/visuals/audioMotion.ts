import type { AudioFrameData } from '../types';

export interface AudioMotion {
  /** Sub-bass pressure, smoothed independently from the beat grid. */
  bass: number;
  low: number;
  mid: number;
  high: number;
  air: number;
  rms: number;
  centroid: number;
  stereo: number;
  /** Positive spectral change, not a BPM or beat-phase signal. */
  flux: number;
  transient: number;
  energy: number;
  movement: number;
  /** Integrated spectral-motion clock; advances faster when the sound changes. */
  phase: number;
}

export interface AudioMotionState extends AudioMotion {
  previousSpectrum: Float32Array;
  hasSpectrum: boolean;
}

export interface AudioMotionTransform {
  scaleX: number;
  scaleY: number;
  rotation: number;
  shearX: number;
  shearY: number;
  translateX: number;
  translateY: number;
}

const SPECTRAL_SAMPLES = 64;
const SPECTRAL_MIN_HZ = 30;
const SPECTRAL_MAX_HZ = 18000;
const SHARED_SPECTRAL_REFERENCE = 0.22;
const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : 0));

const meanBandHz = (spectrum: Uint8Array, binHz: number, minHz: number, maxHz: number): number => {
  const first = Math.max(0, Math.min(spectrum.length, Math.floor(minHz / Math.max(1e-6, binHz))));
  const last = Math.max(first, Math.min(spectrum.length, Math.ceil(maxHz / Math.max(1e-6, binHz))));
  if (last <= first) return 0;
  let sum = 0;
  for (let i = first; i < last; i++) sum += spectrum[i] / 255;
  return sum / (last - first);
};

const normalizeBand = (value: number, reference: number): number =>
  clamp(Math.sqrt(clamp(value) / reference));

const smooth = (current: number, target: number, dtScale: number, attack: number, release: number): number => {
  const amount = target > current ? attack : release;
  const alpha = 1 - Math.pow(1 - amount, Math.max(0, dtScale));
  return current + (target - current) * alpha;
};

export function createAudioMotionState(): AudioMotionState {
  return {
    bass: 0,
    low: 0,
    mid: 0,
    high: 0,
    air: 0,
    rms: 0,
    centroid: 0.35,
    stereo: 1,
    flux: 0,
    transient: 0,
    energy: 0,
    movement: 0,
    phase: 0,
    previousSpectrum: new Float32Array(SPECTRAL_SAMPLES),
    hasSpectrum: false,
  };
}

export function resetAudioMotion(state: AudioMotionState): void {
  state.bass = 0;
  state.low = 0;
  state.mid = 0;
  state.high = 0;
  state.air = 0;
  state.rms = 0;
  state.centroid = 0.35;
  state.stereo = 1;
  state.flux = 0;
  state.transient = 0;
  state.energy = 0;
  state.movement = 0;
  state.phase = 0;
  state.previousSpectrum.fill(0);
  state.hasSpectrum = false;
}

/**
 * Advance a continuous audio-motion envelope from the live spectrum and waveform
 * metrics. It deliberately takes no BPM, bar, step, or beat-phase input.
 */
export function advanceAudioMotion(
  state: AudioMotionState,
  frame: AudioFrameData,
  dtScale: number
): AudioMotionState {
  const dt = Math.max(0, Math.min(8, Number.isFinite(dtScale) ? dtScale : 0));
  if (dt === 0) return state;

  const spectrum = frame.spectrum;
  const binHz = frame.spectrumBinHz ?? (48000 / 2048);
  // Frequency-defined bands stay consistent across FFT sizes and sample rates.
  // One calibration reference keeps spectral motion envelopes comparable.
  const bassTarget = normalizeBand(meanBandHz(spectrum, binHz, 25, 140), SHARED_SPECTRAL_REFERENCE);
  const lowTarget = normalizeBand(meanBandHz(spectrum, binHz, 140, 400), SHARED_SPECTRAL_REFERENCE);
  const midTarget = normalizeBand(meanBandHz(spectrum, binHz, 400, 2500), SHARED_SPECTRAL_REFERENCE);
  const highTarget = normalizeBand(meanBandHz(spectrum, binHz, 2500, 9000), SHARED_SPECTRAL_REFERENCE);
  const airTarget = normalizeBand(meanBandHz(spectrum, binHz, 9000, 18000), SHARED_SPECTRAL_REFERENCE);
  const rmsTarget = normalizeBand(frame.rmsLevel, 0.42);

  let fluxSum = 0;
  if (spectrum.length > 0) {
    for (let i = 0; i < SPECTRAL_SAMPLES; i++) {
      const hz = SPECTRAL_MIN_HZ * Math.pow(SPECTRAL_MAX_HZ / SPECTRAL_MIN_HZ, i / (SPECTRAL_SAMPLES - 1));
      const index = Math.min(spectrum.length - 1, Math.max(0, Math.round(hz / Math.max(1e-6, binHz))));
      const value = spectrum[index] / 255;
      if (state.hasSpectrum) fluxSum += Math.max(0, value - state.previousSpectrum[i]);
      state.previousSpectrum[i] = value;
    }
  }
  const fluxTarget = state.hasSpectrum ? clamp((fluxSum / SPECTRAL_SAMPLES) * 8.5) : 0;
  state.hasSpectrum = spectrum.length > 0;

  const previousBandSum = state.bass + state.low + state.mid + state.high + state.air;
  const targetBandSum = bassTarget + lowTarget + midTarget + highTarget + airTarget;
  const bandChange = Math.abs(bassTarget - state.bass)
    + Math.abs(lowTarget - state.low)
    + Math.abs(midTarget - state.mid)
    + Math.abs(highTarget - state.high)
    + Math.abs(airTarget - state.air);

  state.bass = smooth(state.bass, bassTarget, dt, 0.38, 0.105);
  state.low = smooth(state.low, lowTarget, dt, 0.34, 0.11);
  state.mid = smooth(state.mid, midTarget, dt, 0.34, 0.12);
  state.high = smooth(state.high, highTarget, dt, 0.40, 0.14);
  state.air = smooth(state.air, airTarget, dt, 0.42, 0.16);
  state.rms = smooth(state.rms, rmsTarget, dt, 0.40, 0.12);
  state.centroid = smooth(state.centroid, clamp(frame.spectralCentroid), dt, 0.30, 0.14);
  state.stereo = smooth(state.stereo, clamp(frame.phaseCorrelation, -1, 1), dt, 0.25, 0.12);

  state.flux = smooth(state.flux, fluxTarget, dt, 0.52, 0.16);
  const pulseTransient = Math.max(
    clamp(frame.subPulse) * 0.62,
    clamp(frame.clickPulse) * 0.54,
    clamp(frame.grainPulse) * 0.38,
    clamp(frame.bytePulse) * 0.42
  );
  state.transient = smooth(state.transient, Math.max(pulseTransient, fluxTarget * 0.92), dt, 0.5, 0.13);

  const energyTarget = clamp(
    state.bass * 0.26 + state.low * 0.18 + state.mid * 0.20
      + state.high * 0.13 + state.air * 0.05 + state.rms * 0.18
  );
  const movementTarget = clamp(bandChange * 0.72 + fluxTarget * 0.48 + Math.abs(targetBandSum - previousBandSum) * 0.08);
  state.energy = smooth(state.energy, energyTarget, dt, 0.30, 0.10);
  state.movement = smooth(state.movement, movementTarget, dt, 0.45, 0.15);

  // A content-driven clock: spectral movement and changing intensity accelerate
  // morphing even when the music has no regular pulse or stable tempo.
  state.phase = (state.phase + dt * (
    0.0015 + state.energy * 0.0045 + state.movement * 0.009 + state.flux * 0.012
  )) % 100000;

  return state;
}

export function getAudioMotionTransform(
  motion: AudioMotion,
  width: number,
  height: number,
  reducedMotion = false
): AudioMotionTransform {
  const strength = reducedMotion ? 0.28 : 1;
  // Distinct band assignments: bass pumps vertical depth; low bends the field;
  // mids shear it horizontally; highs rotate/flick the structure; air widens it.
  const bassPump = (motion.bass - 0.28) * 0.22 + (motion.rms - 0.28) * 0.045;
  const midExpansion = (motion.mid - 0.28) * 0.16;
  const airExpansion = (motion.air - 0.22) * 0.09;
  return {
    scaleX: 1 + clamp(midExpansion + airExpansion * 0.35, -0.14, 0.19) * strength,
    scaleY: 1 + clamp(bassPump + motion.transient * 0.025, -0.16, 0.23) * strength,
    rotation: clamp((motion.high - 0.25) * 0.15 - (motion.bass - 0.25) * 0.035
      + (motion.stereo - 0.25) * 0.035 + (motion.centroid - 0.35) * 0.035, -0.14, 0.14) * strength,
    shearX: clamp((motion.mid - motion.low * 0.55) * 0.15, -0.13, 0.13) * strength,
    shearY: clamp((motion.low - motion.bass * 0.45) * 0.14, -0.12, 0.12) * strength,
    translateX: (motion.air - 0.22) * width * 0.035 * strength,
    translateY: clamp(motion.transient - 0.12, -0.12, 0.88) * height * 0.024 * strength,
  };
}

/** CAVA-style bar smoothing and peak gravity, opt-in for individual renderers. */
export interface CavaFalloffState {
  values: Float32Array;
  peaks: Float32Array;
}

export function createCavaFalloffState(size: number): CavaFalloffState {
  const count = Math.max(1, Math.floor(size));
  return { values: new Float32Array(count), peaks: new Float32Array(count) };
}

export function advanceCavaFalloff(
  state: CavaFalloffState,
  frame: AudioFrameData,
  dtScale: number,
  size = state.values.length
): CavaFalloffState {
  const count = Math.max(1, Math.floor(size));
  if (state.values.length !== count) {
    state.values = new Float32Array(count);
    state.peaks = new Float32Array(count);
  }
  const dt = Math.max(0, Math.min(8, Number.isFinite(dtScale) ? dtScale : 0));
  if (dt === 0) return state;
  const spectrum = frame.spectrum;
  for (let i = 0; i < count; i++) {
    const first = Math.floor((i / count) * spectrum.length);
    const last = Math.max(first + 1, Math.floor(((i + 1) / count) * spectrum.length));
    let sum = 0;
    for (let bin = first; bin < Math.min(spectrum.length, last); bin++) sum += spectrum[bin] / 255;
    const target = Math.sqrt(Math.max(0, sum / Math.max(1, last - first)));
    const current = state.values[i];
    const attack = 1 - Math.pow(0.58, dt);
    const release = 1 - Math.pow(0.91, dt);
    state.values[i] = current + (target - current) * (target > current ? attack : release);
    state.peaks[i] = target >= state.peaks[i]
      ? target
      : Math.max(target, state.peaks[i] - 0.018 * dt);
  }
  return state;
}
