import type { ChannelId, StudioPatch } from '../types';
import { VISUAL_STYLES } from '../visuals/catalog';
import { INSTRUMENTS } from '../audio/instruments';
import { validateCompositionPlan } from '../composer/validate';

const CORE_CHANNELS: ChannelId[] = ['sub', 'click', 'tone', 'noise', 'grain', 'byte'];
const EXTENDED_CHANNELS: ChannelId[] = ['perc', 'lead', 'arp', 'sfx'];
const KIT_IDS = new Set(['synth', '707', '808', '909', '404', 'break', 'hard']);
const PERC_MODES = new Set(['tom', 'cowbell', 'conga', 'stab']);
const LEAD_WAVES = new Set(['sine', 'triangle', 'sawtooth']);
const ARP_WAVES = new Set(['sawtooth', 'square', 'triangle']);
const ARP_DIRS = new Set(['up', 'down', 'updown', 'random']);
const SFX_MODES = new Set(['laser', 'riser', 'down', 'siren', 'subdrop']);
const VISUAL_MODE_IDS = new Set(VISUAL_STYLES.map((style) => style.id));
const CHANNEL_IDS = new Set<ChannelId>([
  'sub', 'click', 'tone', 'noise', 'grain', 'byte', 'perc', 'lead', 'arp', 'sfx',
]);
const BASS_TYPES = new Set(['sub', '808', 'reese', 'acid', 'roll', 'wobble', 'organ']);
const CHANNEL_FX_LIMITS: Record<string, [number, number]> = {
  tune: [-24, 24], attack: [0.2, 20], decay: [0.2, 4],
  cutoff: [150, 18000], resonance: [0.1, 18], drive: [0, 1],
  chorus: [0, 1], delay: [0, 0.8], reverb: [0, 1], pan: [-1, 1],
};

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

function validatePatternSteps(
  cells: unknown,
  path: string,
  ratioCount: number
): void {
  if (!Array.isArray(cells) || cells.length !== 32) {
    throw new Error(`${path} must contain exactly 32 steps.`);
  }
  cells.forEach((cell, index) => {
    const item = record(cell, `${path}[${index}]`);
    bool(item.active, `${path}[${index}].active`);
    number(item.velocity, `${path}[${index}].velocity`, 0, 1);
    integer(item.ratchet, `${path}[${index}].ratchet`, 1, 4);
    integer(item.ratioIndex, `${path}[${index}].ratioIndex`, 0, ratioCount - 1);
  });
}

const NUMERIC_LIMITS: Record<ChannelId, Record<string, [number, number]>> = {
  sub: { freqHz: [28, 180], pitchDropHz: [0, 140], decayMs: [30, 1200], drive: [0, 1] },
  click: { freqHz: [100, 18000], q: [0.1, 30], decayMs: [1, 500], fold: [0, 1] },
  tone: { baseFreqHz: [100, 20000], gateMs: [1, 1000], fmIndex: [0, 1], panSpread: [0, 1] },
  noise: { filterFreqHz: [100, 20000], filterQ: [0.1, 30], decayMs: [1, 1200], fold: [0, 1] },
  grain: { baseFreqHz: [100, 16000], grainMs: [1, 250], density: [1, 16], spread: [0, 1] },
  byte: { formula: [0, 3], clockHz: [100, 48000], durationMs: [1, 1000], bits: [1, 8] },
  perc: { freqHz: [60, 4000], decayMs: [15, 1000], drive: [0, 1] },
  lead: { baseFreqHz: [55, 4000], glideMs: [0, 600], gateMs: [20, 2000], vibratoHz: [0, 16], vibratoDepth: [0, 1], cutoffHz: [150, 16000] },
  arp: { baseFreqHz: [55, 4000], rate: [1, 4], gateMs: [15, 600], cutoffHz: [150, 16000], octaves: [1, 2] },
  sfx: { startFreqHz: [25, 16000], endFreqHz: [20, 16000], durationMs: [40, 2400], q: [0.5, 25] },
};

function validateChannelVoice(channel: ChannelId, synth: DataRecord, path: string): void {
  const voice = record(synth[channel], `${path}.synth.${channel}`);
  validateVoiceBase(voice, `${path}.synth.${channel}`);
  if (voice.instrument !== undefined && voice.instrument !== '') {
    if (!['perc', 'lead', 'arp', 'grain'].includes(channel) ||
      typeof voice.instrument !== 'string' || !Object.hasOwn(INSTRUMENTS, voice.instrument)) {
      throw new Error(`${path}.synth.${channel}.instrument is not a supported instrument for this lane.`);
    }
  }
  if (channel === 'byte' && voice.bass !== undefined) {
    const bass = record(voice.bass, `${path}.synth.byte.bass`);
    if (typeof bass.type !== 'string' || !BASS_TYPES.has(bass.type)) {
      throw new Error(`${path}.synth.byte.bass.type is not supported.`);
    }
    number(bass.rootHz, `${path}.synth.byte.bass.rootHz`, 20, 200);
    number(bass.gate, `${path}.synth.byte.bass.gate`, 0.25, 32);
    bool(bass.slide, `${path}.synth.byte.bass.slide`);
    number(bass.cutoff, `${path}.synth.byte.bass.cutoff`, 80, 8000);
  }
  for (const [field, bounds] of Object.entries(NUMERIC_LIMITS[channel])) {
    number(voice[field], `${path}.synth.${channel}.${field}`, bounds[0], bounds[1]);
  }
  if (channel === 'byte') {
    integer(voice.formula, `${path}.synth.byte.formula`, 0, 3);
    integer(voice.bits, `${path}.synth.byte.bits`, 1, 8);
  }
  if (channel === 'perc' && !PERC_MODES.has(String(voice.mode))) {
    throw new Error(`${path}.synth.perc.mode is not supported.`);
  }
  if (channel === 'lead' && !LEAD_WAVES.has(String(voice.wave))) {
    throw new Error(`${path}.synth.lead.wave is not supported.`);
  }
  if (channel === 'arp') {
    if (!ARP_WAVES.has(String(voice.wave))) throw new Error(`${path}.synth.arp.wave is not supported.`);
    if (!ARP_DIRS.has(String(voice.direction))) throw new Error(`${path}.synth.arp.direction is not supported.`);
    if (voice.rate !== 1 && voice.rate !== 2 && voice.rate !== 4) {
      throw new Error(`${path}.synth.arp.rate must be 1, 2, or 4.`);
    }
    if (voice.octaves !== 1 && voice.octaves !== 2) {
      throw new Error(`${path}.synth.arp.octaves must be 1 or 2.`);
    }
  }
  if (channel === 'sfx' && !SFX_MODES.has(String(voice.mode))) {
    throw new Error(`${path}.synth.sfx.mode is not supported.`);
  }
}

function validateArrangement(value: unknown, path: string): void {
  if (!Array.isArray(value) || value.length > 32) {
    throw new Error(`${path} must be an array containing at most 32 sections.`);
  }
  let totalBars = 0;
  value.forEach((entry, index) => {
    const sectionPath = `${path}[${index}]`;
    const section = record(entry, sectionPath);
    text(section.name, `${sectionPath}.name`);
    if ((section.name as string).length > 40) {
      throw new Error(`${sectionPath}.name must be 40 characters or fewer.`);
    }
    integer(section.bars, `${sectionPath}.bars`, 1, 32);
    totalBars += Number(section.bars);
    if (!Array.isArray(section.off) || section.off.length > CHANNEL_IDS.size) {
      throw new Error(`${sectionPath}.off must be an array of valid channel IDs.`);
    }
    const seen = new Set<string>();
    section.off.forEach((channel) => {
      if (typeof channel !== 'string' || !CHANNEL_IDS.has(channel as ChannelId)) {
        throw new Error(`${sectionPath}.off contains an unsupported channel.`);
      }
      if (seen.has(channel)) throw new Error(`${sectionPath}.off contains a duplicate channel.`);
      seen.add(channel);
    });
  });
  if (totalBars > 128) throw new Error(`${path} cannot exceed 128 total bars.`);
}

function validateChannelFx(value: unknown, path: string): void {
  const channels = record(value, path);
  for (const [channel, settings] of Object.entries(channels)) {
    if (!CHANNEL_IDS.has(channel as ChannelId)) {
      throw new Error(`${path} contains an unsupported channel: ${channel}.`);
    }
    if (settings === undefined) continue;
    const fx = record(settings, `${path}.${channel}`);
    for (const [key, amount] of Object.entries(fx)) {
      const bounds = CHANNEL_FX_LIMITS[key];
      if (!bounds) throw new Error(`${path}.${channel} contains an unsupported effect: ${key}.`);
      number(amount, `${path}.${channel}.${key}`, bounds[0], bounds[1]);
    }
  }
}

/** Validates imported project and preset data; accepts legacy 6-channel saves. */
export function validateStudioPatch(value: unknown, path = 'patch'): asserts value is StudioPatch {
  const patch = record(value, path);
  for (const key of ['id', 'name', 'subtitle', 'sourceLabel', 'seed'] as const) {
    text(patch[key], `${path}.${key}`);
  }
  if (patch.genre !== undefined && typeof patch.genre !== 'string') {
    throw new Error(`${path}.genre must be a string.`);
  }
  if (patch.kit !== undefined && !KIT_IDS.has(String(patch.kit))) {
    throw new Error(`${path}.kit is not a supported drum kit.`);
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
  for (const channel of CORE_CHANNELS) {
    validatePatternSteps(patterns[channel], `${path}.patterns.${channel}`, intervalRatios.length);
  }
  for (const channel of EXTENDED_CHANNELS) {
    if (patterns[channel] !== undefined) {
      validatePatternSteps(patterns[channel], `${path}.patterns.${channel}`, intervalRatios.length);
    }
  }

  const synth = record(patch.synth, `${path}.synth`);
  for (const channel of CORE_CHANNELS) validateChannelVoice(channel, synth, path);
  for (const channel of EXTENDED_CHANNELS) {
    if (synth[channel] !== undefined) validateChannelVoice(channel, synth, path);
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
  number(visual.glow, path + '.visual.glow', 0, 1);
  if (visual.audioControlRoutes !== undefined) {
    if (!Array.isArray(visual.audioControlRoutes) || visual.audioControlRoutes.length > 4) {
      throw new Error(path + '.visual.audioControlRoutes must contain at most four routes.');
    }
    const routeIds = new Set<string>();
    visual.audioControlRoutes.forEach((value, index) => {
      const routePath = path + '.visual.audioControlRoutes[' + index + ']';
      const route = record(value, routePath);
      text(route.id, routePath + '.id');
      if (routeIds.has(route.id as string)) throw new Error(routePath + '.id must be unique.');
      routeIds.add(route.id as string);
      bool(route.enabled, routePath + '.enabled');
      number(route.minHz, routePath + '.minHz', 20, 20000);
      number(route.maxHz, routePath + '.maxHz', 20, 20000);
      if ((route.maxHz as number) <= (route.minHz as number)) {
        throw new Error(routePath + '.maxHz must be greater than minHz.');
      }
      if (!['complexity', 'barcodeDensity', 'glow', 'vectorScale'].includes(String(route.target))) {
        throw new Error(routePath + '.target is not a supported visual control.');
      }
      number(route.amount, routePath + '.amount', -1.5, 1.5);
      number(route.smoothing, routePath + '.smoothing', 0, 0.98);
    });
  }
  if (![30, 90, 110, 184].includes(visual.automataRule as number)) {
    throw new Error(`${path}.visual.automataRule is not supported.`);
  }

  if (patch.arrangement !== undefined) validateArrangement(patch.arrangement, `${path}.arrangement`);
  if (patch.channelFx !== undefined) validateChannelFx(patch.channelFx, `${path}.channelFx`);
  if (patch.compositionPlan !== undefined) {
    const report = validateCompositionPlan(patch.compositionPlan);
    if (!report.valid) {
      throw new Error(`${path}.compositionPlan is invalid: ${report.errors[0]?.message ?? 'unknown error'}`);
    }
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
