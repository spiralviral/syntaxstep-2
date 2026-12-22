import type { ChannelId, StudioPatch } from '../types';
import { VISUAL_STYLES } from '../visuals/catalog';

const CHANNELS: ChannelId[] = ['sub', 'click', 'tone', 'noise', 'grain', 'byte'];
const VISUAL_MODE_IDS = new Set(VISUAL_STYLES.map((style) => style.id));

type DataRecord = Record<string, unknown>;

function isRecord(value: unknown): value is DataRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, path: string): DataRecord {
  if (!isRecord(value)) throw new Error(`${path} must be an object.`);
  return value;
}

function text(value: unknown, path: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${path} must be a non-empty string.`);
  }
}

function bool(value: unknown, path: string): void {
  if (typeof value !== 'boolean') throw new Error(`${path} must be a boolean.`);
}

function number(value: unknown, path: string, min: number, max: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${path} must be a finite number between ${min} and ${max}.`);
  }
}

function integer(value: unknown, path: string, min: number, max: number): void {
  number(value, path, min, max);
  if (!Number.isInteger(value)) throw new Error(`${path} must be an integer.`);
}

function validateVoiceBase(voice: DataRecord, path: string): void {
  number(voice.level, `${path}.level`, 0, 1);
  number(voice.probability, `${path}.probability`, 0, 100);
  bool(voice.muted, `${path}.muted`);
  bool(voice.solo, `${path}.solo`);
}

/**
 * Validates imported project and preset data before it reaches the audio or
 * rendering engines. Keep this deliberately independent of React state.
 */
export function validateStudioPatch(value: unknown, path = 'patch'): asserts value is StudioPatch {
  const patch = record(value, path);
  for (const key of ['id', 'name', 'subtitle', 'sourceLabel', 'seed'] as const) {
    text(patch[key], `${path}.${key}`);
  }
  number(patch.bpm, `${path}.bpm`, 40, 240);
  number(patch.swing, `${path}.swing`, 0, 100);
  if (patch.stepCount !== 16 && patch.stepCount !== 32) {
    throw new Error(`${path}.stepCount must be 16 or 32.`);
  }
  number(patch.masterVolume, `${path}.masterVolume`, 0, 1);
  const intervalRatios = patch.intervalRatios;
  if (!Array.isArray(intervalRatios) || intervalRatios.length < 1 || intervalRatios.length > 32) {
    throw new Error(`${path}.intervalRatios must contain between 1 and 32 ratios.`);
  }
  intervalRatios.forEach((ratio, index) => number(ratio, `${path}.intervalRatios[${index}]`, 0.05, 32));

  const patterns = record(patch.patterns, `${path}.patterns`);
  for (const channel of CHANNELS) {
    const cells = patterns[channel];
    if (!Array.isArray(cells) || cells.length !== 32) {
      throw new Error(`${path}.patterns.${channel} must contain exactly 32 steps.`);
    }
    cells.forEach((cell, index) => {
      const item = record(cell, `${path}.patterns.${channel}[${index}]`);
      bool(item.active, `${path}.patterns.${channel}[${index}].active`);
      number(item.velocity, `${path}.patterns.${channel}[${index}].velocity`, 0, 1);
      integer(item.ratchet, `${path}.patterns.${channel}[${index}].ratchet`, 1, 4);
      integer(item.ratioIndex, `${path}.patterns.${channel}[${index}].ratioIndex`, 0, intervalRatios.length - 1);
    });
  }

  const synth = record(patch.synth, `${path}.synth`);
  const channelLimits: Record<Exclude<ChannelId, never>, Record<string, [number, number]>> = {
    sub: { freqHz: [28, 180], pitchDropHz: [0, 140], decayMs: [30, 1000], drive: [0, 1] },
    click: { freqHz: [100, 18000], q: [0.1, 30], decayMs: [1, 500], fold: [0, 1] },
    tone: { baseFreqHz: [100, 20000], gateMs: [1, 1000], fmIndex: [0, 1], panSpread: [0, 1] },
    noise: { filterFreqHz: [100, 20000], filterQ: [0.1, 30], decayMs: [1, 1000], fold: [0, 1] },
    grain: { baseFreqHz: [100, 16000], grainMs: [1, 250], density: [1, 16], spread: [0, 1] },
    byte: { formula: [0, 3], clockHz: [100, 48000], durationMs: [1, 1000], bits: [1, 8] },
  };
  for (const channel of CHANNELS) {
    const voice = record(synth[channel], `${path}.synth.${channel}`);
    validateVoiceBase(voice, `${path}.synth.${channel}`);
    for (const [field, bounds] of Object.entries(channelLimits[channel])) {
      number(voice[field], `${path}.synth.${channel}.${field}`, bounds[0], bounds[1]);
    }
    if (channel === 'byte') integer(voice.formula, `${path}.synth.byte.formula`, 0, 3);
    if (channel === 'byte') integer(voice.bits, `${path}.synth.byte.bits`, 1, 8);
  }

  const drone = record(synth.drone, `${path}.synth.drone`);
  bool(drone.enabled, `${path}.synth.drone.enabled`);
  number(drone.freqHz, `${path}.synth.drone.freqHz`, 1, 1000);
  number(drone.detuneHz, `${path}.synth.drone.detuneHz`, 0, 100);
  number(drone.dustRate, `${path}.synth.drone.dustRate`, 0, 1);
  number(drone.level, `${path}.synth.drone.level`, 0, 1);

  const fx = record(synth.fx, `${path}.synth.fx`);
  number(fx.bitcrushBits, `${path}.synth.fx.bitcrushBits`, 4, 16);
  number(fx.delayMix, `${path}.synth.fx.delayMix`, 0, 0.65);
  number(fx.delayMs, `${path}.synth.fx.delayMs`, 15, 260);
  number(fx.delayFeedback, `${path}.synth.fx.delayFeedback`, 0, 0.72);
  number(fx.reverbMix, `${path}.synth.fx.reverbMix`, 0, 0.6);
  number(fx.turingMutation, `${path}.synth.fx.turingMutation`, 0, 35);

  const visual = record(patch.visual, `${path}.visual`);
  if (typeof visual.mode !== 'string' || !VISUAL_MODE_IDS.has(visual.mode as StudioPatch['visual']['mode'])) {
    throw new Error(`${path}.visual.mode is not a registered visual style.`);
  }
  bool(visual.inverted, `${path}.visual.inverted`);
  bool(visual.exclusionFlash, `${path}.visual.exclusionFlash`);
  bool(visual.pointerMod, `${path}.visual.pointerMod`);
  number(visual.barcodeDensity, `${path}.visual.barcodeDensity`, 0, 1);
  number(visual.vectorScale, `${path}.visual.vectorScale`, 0.1, 3);
  number(visual.persistence, `${path}.visual.persistence`, 0, 1);
  number(visual.complexity, `${path}.visual.complexity`, 0, 1);
  number(visual.glow, `${path}.visual.glow`, 0, 1);
  if (![30, 90, 110, 184].includes(visual.automataRule as number)) {
    throw new Error(`${path}.visual.automataRule is not supported.`);
  }

  const exportConfig = record(patch.exportConfig, `${path}.exportConfig`);
  if (!['1080p', '2k', '4k'].includes(String(exportConfig.resolution))) {
    throw new Error(`${path}.exportConfig.resolution is not supported.`);
  }
  if (!['16:9', '9:16', '4:3', '1:1'].includes(String(exportConfig.aspectRatio))) {
    throw new Error(`${path}.exportConfig.aspectRatio is not supported.`);
  }
  if (exportConfig.fps !== 30 && exportConfig.fps !== 60) {
    throw new Error(`${path}.exportConfig.fps must be 30 or 60.`);
  }
  number(exportConfig.durationSec, `${path}.exportConfig.durationSec`, 0, 600);
  bool(exportConfig.showFrameOverlay, `${path}.exportConfig.showFrameOverlay`);
  if (patch.isCustom !== undefined) bool(patch.isCustom, `${path}.isCustom`);
}
