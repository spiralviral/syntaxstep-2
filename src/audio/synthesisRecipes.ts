import type { SeededRNG } from '../utils/prng';
import { FractionalDelayLine, OnePoleSmoother, softClip } from './dspPrimitives';

export type SynthesisRecipeFamily = 'kick' | 'snare' | 'texture' | 'lead' | 'bass';
export interface SynthesisLayer {
  id: string; kind: 'oscillator' | 'noise'; waveform?: OscillatorType;
  ratio: number; gain: number; decaySec: number; detuneCents?: number;
  fmRatio?: number; fmIndex?: number; randomPitchHz?: [number, number]; randomPitchRateHz?: number;
}
export interface SynthesisRecipe {
  id: string; label: string; family: SynthesisRecipeFamily; layers: SynthesisLayer[];
  envelope: { attack: number; decay: number; sustain: number; release: number };
  filter: { type: 'lowpass' | 'highpass' | 'bandpass'; cutoffHz: number; q: number;
    envelopeAmount: number; modulationHz?: number; modulationDepth?: number };
  outputGain: number; drive?: number; pitchDrop?: { startMultiplier: number; timeSec: number };
  feedbackDelay?: { delaySec: number; feedback: number; mix: number }; maxGateSec: number;
  articulation: string[]; stereoRole: 'mono' | 'narrow' | 'wide'; tags: string[];
}
export interface SynthesisRenderOptions {
  sampleRate: number; gateSec: number; maxSamples: number; baseHz: number;
  velocity: number; gain: number; rng: SeededRNG;
}
export type SynthesisSampleWriter = (sampleOffset: number, sample: number) => void;

export const SYNTHESIS_RECIPES: Record<string, SynthesisRecipe> = {
  'sc-kick': {
    id: 'sc-kick', label: 'SC Kick / Pitch Drop', family: 'kick',
    layers: [
      { id: 'sub', kind: 'oscillator', waveform: 'sine', ratio: 1, gain: 0.82, decaySec: 0.24 },
      { id: 'knock', kind: 'oscillator', waveform: 'triangle', ratio: 2.7, gain: 0.16, decaySec: 0.045 },
      { id: 'click', kind: 'noise', ratio: 1, gain: 0.15, decaySec: 0.012 },
    ],
    envelope: { attack: 0.0015, decay: 0.24, sustain: 0, release: 0.035 },
    filter: { type: 'lowpass', cutoffHz: 1900, q: 0.8, envelopeAmount: 0.9 },
    outputGain: 0.94, drive: 0.32, pitchDrop: { startMultiplier: 7.2, timeSec: 0.042 },
    maxGateSec: 0.32, articulation: ['normal', 'accent', 'sub-drop'], stereoRole: 'mono',
    tags: ['sc-inspired', 'pitch-drop', 'saturated', 'transient'],
  },
  'sc-snare': {
    id: 'sc-snare', label: 'SC Snare / Dual Body', family: 'snare',
    layers: [
      { id: 'body-a', kind: 'oscillator', waveform: 'sine', ratio: 1.08, gain: 0.34, decaySec: 0.105 },
      { id: 'body-b', kind: 'oscillator', waveform: 'sine', ratio: 1.63, gain: 0.22, decaySec: 0.075, detuneCents: -7 },
      { id: 'wire', kind: 'noise', ratio: 1, gain: 0.78, decaySec: 0.17 },
    ],
    envelope: { attack: 0.001, decay: 0.19, sustain: 0, release: 0.035 },
    filter: { type: 'highpass', cutoffHz: 150, q: 0.85, envelopeAmount: 0.05 },
    outputGain: 0.58, drive: 0.42, maxGateSec: 0.24,
    articulation: ['normal', 'ghost', 'accent'], stereoRole: 'narrow',
    tags: ['sc-inspired', 'dual-oscillator', 'noise-body', 'transient'],
  },
  'sc-glitch': {
    id: 'sc-glitch', label: 'SC Glitch / Sample-Hold', family: 'texture',
    layers: [
      { id: 'hold-tone', kind: 'oscillator', waveform: 'square', ratio: 1, gain: 0.42,
        decaySec: 0.2, randomPitchHz: [90, 4200], randomPitchRateHz: 19, fmRatio: 2.4, fmIndex: 0.28 },
      { id: 'digital-noise', kind: 'noise', ratio: 1, gain: 0.38, decaySec: 0.13 },
    ],
    envelope: { attack: 0.001, decay: 0.19, sustain: 0, release: 0.028 },
    filter: { type: 'bandpass', cutoffHz: 1750, q: 4.4, envelopeAmount: 0.12, modulationHz: 13, modulationDepth: 0.72 },
    outputGain: 0.42, drive: 0.56, feedbackDelay: { delaySec: 0.031, feedback: 0.32, mix: 0.28 },
    maxGateSec: 0.22, articulation: ['stutter', 'sample-hold', 'burst'], stereoRole: 'narrow',
    tags: ['sc-inspired', 'sample-hold', 'feedback', 'digital'],
  },
  'sc-pluck': {
    id: 'sc-pluck', label: 'SC Pluck / FM Snap', family: 'lead',
    layers: [
      { id: 'carrier', kind: 'oscillator', waveform: 'sine', ratio: 1, gain: 0.72,
        decaySec: 0.24, fmRatio: 3.5, fmIndex: 1.55 },
      { id: 'edge', kind: 'oscillator', waveform: 'sawtooth', ratio: 1.005, gain: 0.15,
        decaySec: 0.075, detuneCents: 4 },
    ],
    envelope: { attack: 0.001, decay: 0.23, sustain: 0, release: 0.035 },
    filter: { type: 'lowpass', cutoffHz: 2600, q: 1.1, envelopeAmount: 3.2 },
    outputGain: 0.6, drive: 0.12, maxGateSec: 0.32,
    articulation: ['short', 'accent', 'legato'], stereoRole: 'mono',
    tags: ['sc-inspired', 'fm', 'pluck', 'harmonic'],
  },
  'sc-bass': {
    id: 'sc-bass', label: 'SC Bass / Pulse Sub', family: 'bass',
    layers: [
      { id: 'sub', kind: 'oscillator', waveform: 'sine', ratio: 1, gain: 0.82, decaySec: 0 },
      { id: 'pulse', kind: 'oscillator', waveform: 'sawtooth', ratio: 1, gain: 0.26, decaySec: 0, detuneCents: -9 },
      { id: 'edge', kind: 'oscillator', waveform: 'sawtooth', ratio: 1, gain: 0.26, decaySec: 0, detuneCents: 9 },
    ],
    envelope: { attack: 0.006, decay: 0.18, sustain: 0.72, release: 0.09 },
    filter: { type: 'lowpass', cutoffHz: 740, q: 1.4, envelopeAmount: 0.75,
      modulationHz: 0.7, modulationDepth: 0.28 },
    outputGain: 0.44, drive: 0.22, maxGateSec: 2,
    articulation: ['sustain', 'slide', 'accent'], stereoRole: 'mono',
    tags: ['sc-inspired', 'sub', 'pulse', 'bass'],
  },
};

export function getSynthesisRecipe(id: string): SynthesisRecipe | undefined { return SYNTHESIS_RECIPES[id]; }
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}
function waveformValue(type: OscillatorType | undefined, phase: number): number {
  const wrapped = phase - Math.floor(phase);
  switch (type ?? 'sine') {
    case 'triangle': return 1 - 4 * Math.abs(wrapped - 0.5);
    case 'square': return wrapped < 0.5 ? 1 : -1;
    case 'sawtooth': return wrapped * 2 - 1;
    default: return Math.sin(wrapped * Math.PI * 2);
  }
}
function envelopeAt(time: number, gate: number, recipe: SynthesisRecipe): number {
  const { attack, decay, sustain, release } = recipe.envelope;
  const a = Math.max(0.0005, attack);
  const d = Math.max(0.001, decay);
  const s = clamp(sustain, 0, 1);
  const releaseStart = s <= 0.015 ? Math.max(gate, a + d) : gate;
  if (time < a) return time / a;
  const decayLevel = s + (1 - s) * Math.exp(-5 * Math.max(0, time - a) / d);
  if (time < releaseStart) return decayLevel;
  const releaseLevel = s + (1 - s) * Math.exp(-5 * Math.max(0, releaseStart - a) / d);
  return releaseLevel * Math.exp(-5 * (time - releaseStart) / Math.max(0.008, release));
}
export function getSynthesisRecipeDurationSamples(recipe: SynthesisRecipe, gateSec: number, sampleRate: number): number {
  const rate = Math.max(8000, Number.isFinite(sampleRate) ? sampleRate : 48000);
  const gate = clamp(gateSec, 0.01, recipe.maxGateSec);
  const releaseStart = recipe.envelope.sustain <= 0.015
    ? Math.max(gate, recipe.envelope.attack + recipe.envelope.decay) : gate;
  const tail = recipe.feedbackDelay ? recipe.feedbackDelay.delaySec * 4.5 : 0;
  return Math.max(1, Math.ceil((releaseStart + recipe.envelope.release + tail) * rate));
}

/** Shared deterministic sample kernel used by live AudioBuffer voices and offline export. */
export function renderSynthesisRecipe(recipe: SynthesisRecipe, options: SynthesisRenderOptions,
  write: SynthesisSampleWriter): void {
  const sampleRate = Math.max(8000, Number.isFinite(options.sampleRate) ? options.sampleRate : 48000);
  const gate = clamp(options.gateSec, 0.01, recipe.maxGateSec);
  const frames = Math.min(Math.max(0, Math.floor(options.maxSamples)),
    getSynthesisRecipeDurationSamples(recipe, gate, sampleRate));
  if (frames <= 0 || recipe.layers.length === 0) return;

  const phase = new Float64Array(recipe.layers.length);
  const modPhase = new Float64Array(recipe.layers.length);
  const heldPitch = new Float64Array(recipe.layers.length);
  const holdCountdown = new Int32Array(recipe.layers.length);
  let energy = 0;
  for (const layer of recipe.layers) energy += layer.gain * layer.gain;
  const layerScale = energy > 1 ? 1 / Math.sqrt(energy) : 1;
  const voiceGain = clamp(options.velocity, 0, 1.5) * Math.max(0, options.gain) * recipe.outputGain * layerScale;
  const cutoffSmoother = new OnePoleSmoother();
  cutoffSmoother.prepare(sampleRate, 0.003);
  const baseCutoff = clamp(recipe.filter.cutoffHz, 30, sampleRate * 0.44);
  cutoffSmoother.reset(baseCutoff);
  const delay = recipe.feedbackDelay ? new FractionalDelayLine() : null;
  if (delay && recipe.feedbackDelay) {
    delay.prepare(Math.ceil(sampleRate * recipe.feedbackDelay.delaySec * 5));
    delay.reset();
  }
  for (let j = 0; j < recipe.layers.length; j++) heldPitch[j] = options.baseHz * recipe.layers[j].ratio;

  let lowState = 0;
  let bandState = 0;
  for (let i = 0; i < frames; i++) {
    const time = i / sampleRate;
    const env = envelopeAt(time, gate, recipe);
    let mixed = 0;
    for (let j = 0; j < recipe.layers.length; j++) {
      const layer = recipe.layers[j];
      let source: number;
      if (layer.kind === 'noise') {
        source = options.rng.next() * 2 - 1;
      } else {
        if (layer.randomPitchHz && holdCountdown[j] <= 0) {
          heldPitch[j] = options.rng.range(layer.randomPitchHz[0], layer.randomPitchHz[1]);
          holdCountdown[j] = Math.max(1, Math.round(sampleRate / Math.max(0.5, layer.randomPitchRateHz ?? 12)));
        }
        if (layer.randomPitchHz) holdCountdown[j] -= 1;
        let frequency = layer.randomPitchHz ? heldPitch[j] : options.baseHz * layer.ratio;
        frequency *= Math.pow(2, (layer.detuneCents ?? 0) / 1200);
        if (recipe.pitchDrop) {
          const glide = Math.max(0, 1 - time / Math.max(0.001, recipe.pitchDrop.timeSec));
          frequency *= 1 + (recipe.pitchDrop.startMultiplier - 1) * glide;
        }
        const fm = Math.sin(modPhase[j] * Math.PI * 2) * (layer.fmIndex ?? 0);
        source = waveformValue(layer.waveform, phase[j] + fm);
        phase[j] += clamp(frequency, 1, sampleRate * 0.44) / sampleRate;
        phase[j] -= Math.floor(phase[j]);
        modPhase[j] += frequency * (layer.fmRatio ?? 1) / sampleRate;
        modPhase[j] -= Math.floor(modPhase[j]);
      }
      const decay = layer.decaySec > 0 ? Math.exp(-time / layer.decaySec) : 1;
      mixed += source * layer.gain * decay;
    }
    mixed *= env * voiceGain;
    const lfo = 1 + Math.sin(time * Math.PI * 2 * (recipe.filter.modulationHz ?? 0)) *
      (recipe.filter.modulationDepth ?? 0);
    const targetCutoff = clamp(baseCutoff * lfo * (1 + recipe.filter.envelopeAmount * env),
      30, sampleRate * 0.44);
    const cutoff = cutoffSmoother.process(targetCutoff);
    const alpha = 1 - Math.exp((-Math.PI * 2 * cutoff) / sampleRate);
    lowState += alpha * (mixed - lowState);
    let filtered = lowState;
    if (recipe.filter.type === 'highpass') filtered = mixed - lowState;
    else if (recipe.filter.type === 'bandpass') {
      const high = mixed - lowState;
      bandState += alpha * (high - bandState);
      filtered = bandState;
    }
    if (delay && recipe.feedbackDelay) {
      filtered = delay.process(filtered, recipe.feedbackDelay.delaySec * sampleRate,
        recipe.feedbackDelay.feedback, recipe.feedbackDelay.mix);
    }
    write(i, softClip(filtered, recipe.drive ?? 0));
  }
}
