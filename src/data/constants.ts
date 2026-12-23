import {
  ArpParams,
  ChannelId,
  DrumKitId,
  ExportSettings,
  LeadParams,
  PercParams,
  StepCell,
  StudioPatch,
  SfxParams,
} from '../types';
import { SeededRNG } from '../utils/prng';

export const STEP_COUNT_MAX = 32;

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  resolution: '1080p',
  aspectRatio: '16:9',
  fps: 60,
  durationSec: 15,
  showFrameOverlay: true,
};

export const DRUM_KITS: { id: DrumKitId; label: string; short: string; role: string }[] = [
  { id: 'synth', label: 'Classic Synth', short: 'SYN', role: 'Pure microsound sine, click & FM voices' },
  { id: '707', label: 'TR-707', short: '707', role: 'Crisp digital-analog punch, snappy hats & tight rim' },
  { id: '808', label: 'TR-808', short: '808', role: 'Deep booming sub kick, snappy snare & metallic cowbell' },
  { id: '909', label: 'TR-909', short: '909', role: 'Punchy club kick, cracking snare & sizzling hats' },
  { id: '404', label: 'SP-404', short: '404', role: 'Gritty compressed lo-fi drums, warm saturation & dust' },
  { id: 'break', label: 'Break Kit', short: 'BRK', role: 'Acoustic-style break drums for breaks and drum & bass' },
  { id: 'hard', label: 'Hard Kit', short: 'HRD', role: 'Distorted kick and sharp metal for psy, neuro and noise' },
];

export const DEFAULT_EXTENDED_SYNTH: {
  perc: PercParams;
  lead: LeadParams;
  arp: ArpParams;
  sfx: SfxParams;
} = {
  perc: { mode: 'cowbell', freqHz: 560, decayMs: 140, drive: 0.25, level: 0.42, muted: false, solo: false, probability: 85 },
  lead: { wave: 'sine', baseFreqHz: 523.25, glideMs: 95, gateMs: 260, vibratoHz: 5.5, vibratoDepth: 0.28, cutoffHz: 4200, level: 0.34, muted: false, solo: false, probability: 88 },
  arp: { wave: 'sawtooth', baseFreqHz: 220, direction: 'updown', rate: 2, gateMs: 90, cutoffHz: 2200, octaves: 2, level: 0.3, muted: false, solo: false, probability: 90 },
  sfx: { mode: 'laser', startFreqHz: 2400, endFreqHz: 110, durationMs: 360, q: 4.5, level: 0.32, muted: false, solo: false, probability: 75 },
};

export const INTERVAL_PRESETS: { label: string; ratios: number[] }[] = [
  { label: 'Just Harmonic', ratios: [1, 1.125, 1.25, 1.5, 1.75, 2, 2.25, 2.5] },
  { label: 'Cyclo Pure', ratios: [1, 1.5, 2, 3, 4, 1.333, 2.5, 0.75] },
  { label: 'Syntaxstep', ratios: [1, 1.0417, 1.1875, 1.375, 1.625, 2.0833, 2.75, 3.125] },
  { label: 'Minor Pent', ratios: [1, 1.1892, 1.3348, 1.4983, 1.7818, 2, 2.3784, 2.6697] },
  { label: 'Phrygian', ratios: [1, 1.0595, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2] },
  { label: 'G-Funk Dorian', ratios: [1, 1.1225, 1.1892, 1.3348, 1.4983, 1.6818, 1.7818, 2] },
  { label: 'Binary Test', ratios: [0.5, 1, 1.5, 2, 2.5, 3, 4, 5] },
  { label: 'Lissajous 3:2', ratios: [1, 1.5, 1.333, 2, 2.667, 3, 1.2, 1.8] },
];

export const BYTEBEAT_FORMULAS: { id: 0 | 1 | 2 | 3; label: string; expr: string }[] = [
  { id: 0, label: 'Data Mask', expr: 't * (t >> 5 | t >> 8)' },
  { id: 1, label: 'Matrix XOR', expr: '(t >> 6 | t) * (t >> 9)' },
  { id: 2, label: 'Helix Shift', expr: '(t * (t >> 8 & t >> 4)) ^ (t >> 3)' },
  { id: 3, label: 'Pulse Gate', expr: '(t & t >> 8) * (t >> 4 | t >> 7)' },
];

export const CHANNEL_META: Record<
  ChannelId,
  { name: string; shortName: string; role: string }
> = {
  sub: { name: 'Kick / Sub', shortName: 'KCK', role: 'Kit kick drum or pure sine low-end anchor' },
  click: { name: 'Snare / Clap', shortName: 'SNR', role: 'Kit snare/clap or bandpass micro-click' },
  tone: { name: 'Hi-Hat / Tone', shortName: 'HAT', role: 'Kit hi-hat cluster or stereo FM tone' },
  noise: { name: 'Noise / Rim', shortName: 'NSE', role: 'Kit rim/clap noise or filtered data burst' },
  grain: { name: 'Grain Cloud', shortName: 'GRN', role: 'Windowed microsound grain cluster' },
  byte: { name: 'Bytebeat', shortName: 'BYT', role: '8-bit algorithmic data burst' },
  perc: { name: 'Kit Perc / Tom', shortName: 'PRC', role: 'Cowbell, tom, conga or dusty stab' },
  lead: { name: 'G-Funk Lead', shortName: 'LD', role: 'Gliding mono portamento lead & vibrato' },
  arp: { name: 'Arpeggiator', shortName: 'ARP', role: 'Tempo-synced melodic interval arp' },
  sfx: { name: 'FX / Riser', shortName: 'FX', role: 'Laser zap, riser, downlifter, siren or sub drop' },
};

export const ALL_CHANNELS: ChannelId[] = [
  'sub', 'click', 'tone', 'noise', 'grain', 'byte', 'perc', 'lead', 'arp', 'sfx',
];

export function createEmptySteps(length = STEP_COUNT_MAX): StepCell[] {
  return Array.from({ length }, () => ({
    active: false,
    velocity: 0.85,
    ratchet: 1 as const,
    ratioIndex: 0,
  }));
}

export function clonePatch(patch: StudioPatch): StudioPatch {
  return JSON.parse(JSON.stringify(patch)) as StudioPatch;
}

export function buildPattern(
  spec: Array<[step: number, velocity?: number, ratchet?: 1 | 2 | 3 | 4, ratioIndex?: number]>
): StepCell[] {
  const arr = createEmptySteps(STEP_COUNT_MAX);
  for (const [step, velocity = 0.88, ratchet = 1, ratioIndex = 0] of spec) {
    if (step >= 0 && step < STEP_COUNT_MAX) {
      arr[step] = { active: true, velocity, ratchet, ratioIndex };
    }
  }
  return arr;
}

export function generateEuclideanPattern(
  steps: number,
  pulses: number,
  rotation = 0,
  baseVelocity = 0.88
): StepCell[] {
  const result = createEmptySteps(STEP_COUNT_MAX);
  const clampedPulses = Math.max(0, Math.min(steps, pulses));
  if (clampedPulses === 0) return result;

  for (let i = 0; i < steps; i++) {
    const idx = (i + rotation + steps * 4) % steps;
    const isHit =
      Math.floor(((i + 1) * clampedPulses) / steps) >
      Math.floor((i * clampedPulses) / steps);
    if (isHit) {
      result[idx] = {
        active: true,
        velocity: i % 4 === 0 ? Math.min(1, baseVelocity + 0.1) : baseVelocity * 0.82,
        ratchet: 1,
        ratioIndex: i % 8,
      };
    }
  }
  return result;
}

export function generateSeededPatterns(
  seed: string,
  stepCount: 16 | 32,
  ratioCount = 8
): Record<ChannelId, StepCell[]> {
  const rng = new SeededRNG(seed).fork('pattern');
  const is32 = stepCount === 32;

  const sub = generateEuclideanPattern(stepCount, is32 ? rng.int(5, 9) : rng.int(3, 5), rng.int(0, 3) * 2, 0.94);
  const click = generateEuclideanPattern(stepCount, is32 ? rng.int(8, 16) : rng.int(4, 8), rng.int(0, 7), 0.84);
  const tone = generateEuclideanPattern(stepCount, is32 ? rng.int(10, 20) : rng.int(6, 12), rng.int(0, 7), 0.78);
  const noise = generateEuclideanPattern(stepCount, is32 ? rng.int(3, 8) : rng.int(2, 4), rng.int(0, 7), 0.76);
  const grain = generateEuclideanPattern(stepCount, is32 ? rng.int(3, 8) : rng.int(2, 5), rng.int(0, 7), 0.66);
  const byte = generateEuclideanPattern(stepCount, is32 ? rng.int(2, 5) : rng.int(1, 3), rng.int(0, stepCount - 1), 0.7);
  const perc = generateEuclideanPattern(stepCount, is32 ? rng.int(4, 10) : rng.int(2, 6), rng.int(0, 7), 0.78);
  const lead = generateEuclideanPattern(stepCount, is32 ? rng.int(4, 9) : rng.int(2, 5), rng.int(0, 7), 0.76);
  const arp = generateEuclideanPattern(stepCount, is32 ? rng.int(6, 14) : rng.int(4, 8), rng.int(0, 5), 0.74);
  const sfx = generateEuclideanPattern(stepCount, is32 ? rng.int(1, 4) : rng.int(1, 2), rng.int(0, stepCount - 1), 0.72);

  for (let i = 0; i < stepCount; i++) {
    if (tone[i].active && rng.chance(0.32)) tone[i].ratchet = rng.chance(0.65) ? 2 : rng.chance(0.65) ? 3 : 4;
    if (click[i].active && rng.chance(0.2)) click[i].ratchet = 2;
    if (lead[i].active) lead[i].ratioIndex = rng.int(0, ratioCount - 1);
    if (arp[i].active) arp[i].ratioIndex = rng.int(0, ratioCount - 1);
    if (perc[i].active) perc[i].ratioIndex = rng.int(0, ratioCount - 1);
    if (grain[i].active) {
      grain[i].ratioIndex = rng.int(0, ratioCount - 1);
      grain[i].velocity = rng.range(0.45, 0.88);
    }
    if (byte[i].active && rng.chance(0.3)) byte[i].ratchet = 2;
  }

  return { sub, click, tone, noise, grain, byte, perc, lead, arp, sfx };
}

export function applyFreeSeedToPatch(
  base: StudioPatch,
  newSeed: string,
  lockBpm = false
): StudioPatch {
  const rng = new SeededRNG(newSeed).fork('synthesis');
  const ratioPreset = rng.pick(INTERVAL_PRESETS);
  const patterns = generateSeededPatterns(newSeed, base.stepCount, ratioPreset.ratios.length);
  const automataRules: Array<30 | 90 | 110 | 184> = [30, 90, 110, 184];
  const kitChoices: DrumKitId[] = ['synth', '707', '808', '909', '404', 'break', 'hard'];
  const percModes = ['tom', 'cowbell', 'conga', 'stab'] as const;
  const leadWaves = ['sine', 'triangle', 'sawtooth'] as const;
  const arpWaves = ['sawtooth', 'square', 'triangle'] as const;
  const arpDirs = ['up', 'down', 'updown', 'random'] as const;
  const sfxModes = ['laser', 'riser', 'down', 'siren', 'subdrop'] as const;

  return {
    ...clonePatch(base),
    kit: rng.pick(kitChoices),
    seed: newSeed,
    bpm: lockBpm ? base.bpm : rng.int(84, 174),
    swing: rng.int(0, 38),
    intervalRatios: [...ratioPreset.ratios],
    patterns,
    synth: {
      ...base.synth,
      sub: { ...base.synth.sub, freqHz: rng.int(38, 64), pitchDropHz: rng.int(24, 96), decayMs: rng.int(110, 380) },
      click: { ...base.synth.click, freqHz: Math.round(rng.range(1800, 6800) / 50) * 50, q: Math.round(rng.range(4, 16) * 2) / 2, fold: Math.round(rng.range(0.15, 0.78) * 100) / 100 },
      tone: { ...base.synth.tone, baseFreqHz: Math.round(rng.range(1400, 6400) / 20) * 20, gateMs: rng.int(24, 120), fmIndex: Math.round(rng.range(0, 0.3) * 100) / 100 },
      noise: { ...base.synth.noise, color: rng.chance(0.55) ? 'pink' : 'white', filterFreqHz: Math.round(rng.range(2400, 9600) / 50) * 50, fold: Math.round(rng.range(0.15, 0.72) * 100) / 100 },
      grain: { ...base.synth.grain, baseFreqHz: Math.round(rng.range(800, 3800) / 20) * 20, grainMs: rng.int(14, 58), density: rng.int(2, 5) },
      byte: { ...base.synth.byte, formula: rng.int(0, 3) as 0 | 1 | 2 | 3, clockHz: Math.round(rng.range(4000, 12000) / 100) * 100, bits: rng.int(4, 8) },
      perc: { ...base.synth.perc, mode: rng.pick(percModes), freqHz: rng.int(180, 920), decayMs: rng.int(60, 260), drive: Math.round(rng.range(0.1, 0.6) * 100) / 100 },
      lead: { ...base.synth.lead, wave: rng.pick(leadWaves), baseFreqHz: Math.round(rng.range(260, 980)), glideMs: rng.int(40, 180), cutoffHz: rng.int(1600, 7200) },
      arp: { ...base.synth.arp, wave: rng.pick(arpWaves), baseFreqHz: Math.round(rng.range(130, 440)), direction: rng.pick(arpDirs), rate: rng.pick([1, 2, 4] as const), cutoffHz: rng.int(900, 5200) },
      sfx: { ...base.synth.sfx, mode: rng.pick(sfxModes), startFreqHz: rng.int(400, 4800), endFreqHz: rng.int(45, 2200), durationMs: rng.int(160, 820) },
      fx: { ...base.synth.fx, delayMs: Math.round(rng.range(42, 188)), delayMix: Math.round(rng.range(0.08, 0.34) * 100) / 100 },
    },
    visual: { ...base.visual, automataRule: rng.pick(automataRules), barcodeDensity: Math.round(rng.range(0.45, 0.92) * 100) / 100 },
  };
}
