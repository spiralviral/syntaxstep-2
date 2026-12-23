import { ChannelId, StepCell, StudioPatch } from '../types';
import { SeededRNG } from '../utils/prng';
import {
  DEFAULT_EXPORT_SETTINGS,
  applyFreeSeedToPatch,
  buildPattern,
  createEmptySteps,
} from './constants';
import { applyBand, applyRecipe } from './genreRecipes';
import { GENRES_A } from './genresA';
import { GENRES_B } from './genresB';
import type { GenreProfile } from './genreTypes';

export const GENRE_PROFILES: GenreProfile[] = [...GENRES_A, ...GENRES_B];

const PROFILE_MAP = new Map<string, GenreProfile>(
  GENRE_PROFILES.map((profile) => [profile.id, profile])
);

function buildGenreLane(
  baseSteps: number[],
  stepCount: 16 | 32,
  rng: SeededRNG,
  opts: { densityJitter?: number; ratchetProb?: number; ratioCount: number; velBase?: number }
): StepCell[] {
  const spec: Array<[number, number, 1 | 2 | 3 | 4, number]> = [];
  const bars = stepCount === 32 ? 2 : 1;
  const velBase = opts.velBase ?? 0.84;
  const jitter = opts.densityJitter ?? 0;

  for (let b = 0; b < bars; b++) {
    const offset = b * 16;
    for (const st of baseSteps) {
      const idx = st + offset;
      if (idx >= stepCount) continue;
      if (b === 1 && jitter > 0 && rng.chance(jitter * 0.25)) continue;
      const ratchet: 1 | 2 | 3 | 4 =
        opts.ratchetProb && rng.chance(opts.ratchetProb)
          ? rng.chance(0.65) ? 2 : rng.chance(0.6) ? 3 : 4
          : 1;
      const vel = Math.max(0.35, Math.min(1, velBase + rng.range(-0.14, 0.12)));
      const ratioIdx = rng.int(0, Math.max(0, opts.ratioCount - 1));
      spec.push([idx, vel, ratchet, ratioIdx]);
    }
    // Second-bar musical fill/variation
    if (b === 1 && jitter > 0 && baseSteps.length > 0 && rng.chance(0.65)) {
      const extra = offset + rng.int(0, 15);
      if (!spec.some(([s]) => s === extra)) {
        spec.push([extra, Math.max(0.4, velBase - 0.12), opts.ratchetProb && rng.chance(opts.ratchetProb) ? 2 : 1, rng.int(0, opts.ratioCount - 1)]);
      }
    }
  }
  return spec.length ? buildPattern(spec) : createEmptySteps();
}

export function generateGenrePatch(
  profile: GenreProfile,
  seed: string,
  meta: { id: string; name: string; subtitle: string; index: number; lockBpm?: number; lockKit?: StudioPatch['kit'] }
): StudioPatch {
  const rng = new SeededRNG(seed).fork(`genre:${profile.id}`);
  const kit = meta.lockKit ?? rng.pick(profile.kits);
  const bpm = meta.lockBpm ?? rng.int(profile.bpmRange[0], profile.bpmRange[1]);
  const swing = rng.int(profile.swingRange[0], profile.swingRange[1]);
  const ratioCount = profile.ratios.length;
  const v = profile.voice;
  const stepCount = profile.stepCount;
  const jitter = meta.index === 0 ? 0.15 : 0.38;

  const patterns: Record<ChannelId, StepCell[]> = {
    sub: buildGenreLane(profile.skeleton.kick, stepCount, rng, { densityJitter: jitter * 0.6, ratioCount, velBase: 0.94 }),
    click: buildGenreLane(profile.skeleton.snare, stepCount, rng, { densityJitter: jitter * 0.5, ratchetProb: v.hatRatchetProb * 0.35, ratioCount, velBase: 0.86 }),
    tone: buildGenreLane(profile.skeleton.hat, stepCount, rng, { densityJitter: jitter, ratchetProb: v.hatRatchetProb, ratioCount, velBase: 0.78 }),
    noise: buildGenreLane(profile.skeleton.noise, stepCount, rng, { densityJitter: jitter * 0.5, ratchetProb: 0.12, ratioCount, velBase: 0.72 }),
    grain: buildGenreLane(profile.skeleton.grain, stepCount, rng, { densityJitter: jitter, ratioCount, velBase: 0.64 }),
    byte: buildGenreLane(profile.skeleton.byte, stepCount, rng, { densityJitter: jitter, ratchetProb: 0.25, ratioCount, velBase: 0.68 }),
    perc: buildGenreLane(profile.skeleton.perc, stepCount, rng, { densityJitter: jitter, ratchetProb: 0.15, ratioCount, velBase: 0.8 }),
    lead: buildGenreLane(profile.skeleton.lead, stepCount, rng, { densityJitter: jitter * 0.8, ratioCount, velBase: 0.82 }),
    arp: buildGenreLane(profile.skeleton.arp, stepCount, rng, { densityJitter: jitter * 0.6, ratioCount, velBase: 0.78 }),
    sfx: buildGenreLane(profile.skeleton.sfx, stepCount, rng, { densityJitter: jitter * 0.5, ratioCount, velBase: 0.76 }),
  };

  const patch: StudioPatch = {
    id: meta.id,
    name: meta.name,
    subtitle: meta.subtitle,
    sourceLabel: `${profile.label} · ${kit.toUpperCase()} Kit`,
    genre: profile.id,
    kit,
    seed,
    bpm,
    swing,
    stepCount,
    masterVolume: 0.56,
    intervalRatios: [...profile.ratios],
    patterns,
    synth: {
      sub: { freqHz: rng.int(v.subHz[0], v.subHz[1]), pitchDropHz: rng.int(v.subDrop[0], v.subDrop[1]), decayMs: rng.int(v.subDecay[0], v.subDecay[1]), drive: Math.round(rng.range(v.subDrive[0], v.subDrive[1]) * 100) / 100, level: 0.84, muted: false, solo: false, probability: 100 },
      click: { freqHz: Math.round(rng.range(2000, 5600) / 50) * 50, q: Math.round(rng.range(5, 13) * 2) / 2, decayMs: rng.int(12, 34), fold: Math.round(rng.range(0.18, 0.58) * 100) / 100, level: 0.68, muted: false, solo: false, probability: 96 },
      tone: { baseFreqHz: Math.round(rng.range(2800, 6800) / 20) * 20, gateMs: rng.int(26, 98), fmIndex: Math.round(rng.range(0.04, 0.24) * 100) / 100, panSpread: 0.82, level: 0.42, muted: false, solo: false, probability: 92 },
      noise: { color: rng.chance(0.55) ? 'pink' : 'white', filterFreqHz: Math.round(rng.range(2600, 7800) / 50) * 50, filterQ: Math.round(rng.range(2.2, 6.5) * 10) / 10, decayMs: rng.int(24, 68), fold: Math.round(rng.range(0.18, 0.56) * 100) / 100, level: 0.36, muted: false, solo: false, probability: 90 },
      grain: { baseFreqHz: Math.round(rng.range(1200, 3600) / 20) * 20, grainMs: rng.int(18, 48), density: rng.int(2, 5), spread: 0.86, level: v.grainLevel, muted: v.grainLevel < 0.08, solo: false, probability: 82 },
      byte: { formula: rng.int(0, 3) as 0 | 1 | 2 | 3, clockHz: Math.round(rng.range(4800, 12000) / 100) * 100, durationMs: rng.int(20, 64), bits: rng.int(4, 7), level: v.byteLevel, muted: v.byteLevel < 0.08, solo: false, probability: 80 },
      perc: { mode: rng.pick(profile.percModes), freqHz: rng.int(v.percHz[0], v.percHz[1]), decayMs: rng.int(80, 220), drive: Math.round(rng.range(0.12, 0.48) * 100) / 100, level: 0.46, muted: false, solo: false, probability: 88 },
      lead: { wave: rng.pick(profile.leadWaves), baseFreqHz: rng.int(v.leadHz[0], v.leadHz[1]), glideMs: rng.int(v.leadGlide[0], v.leadGlide[1]), gateMs: rng.int(140, 360), vibratoHz: Math.round(rng.range(4.2, 6.8) * 10) / 10, vibratoDepth: Math.round(rng.range(0.18, 0.42) * 100) / 100, cutoffHz: rng.int(v.leadCut[0], v.leadCut[1]), level: v.leadLevel, muted: false, solo: false, probability: 86 },
      arp: { wave: rng.pick(profile.arpWaves), baseFreqHz: rng.int(v.arpHz[0], v.arpHz[1]), direction: rng.pick(profile.arpDirs), rate: v.arpRate, gateMs: rng.int(55, 130), cutoffHz: rng.int(v.arpCut[0], v.arpCut[1]), octaves: rng.chance(0.55) ? 2 : 1, level: v.arpLevel, muted: profile.skeleton.arp.length === 0, solo: false, probability: 90 },
      sfx: { mode: rng.pick(profile.sfxModes), startFreqHz: rng.int(1200, 4800), endFreqHz: rng.int(55, 880), durationMs: rng.int(180, 720), q: Math.round(rng.range(2.2, 7.5) * 10) / 10, level: v.sfxLevel, muted: profile.skeleton.sfx.length === 0, solo: false, probability: 78 },
      drone: { enabled: v.droneLevel >= 0.14, freqHz: Math.round(v.subHz[0] * 1.1), detuneHz: Math.round(rng.range(0.6, 2.2) * 10) / 10, dustRate: 0.28, level: v.droneLevel },
      fx: {
        bitcrushBits: Math.max(4, Math.min(16, rng.int(v.bitcrush[0], v.bitcrush[1]))),
        delayMix: Math.max(0, Math.min(0.65, v.delayMix)),
        delayMs: Math.max(15, Math.min(260, Math.round((60000 / bpm / 4) * 1.5))),
        delayFeedback: 0.4,
        reverbMix: Math.max(0, Math.min(0.6, v.reverbMix)),
        turingMutation: Math.max(0, Math.min(35, v.mutation)),
      },
    },
    visual: {
      mode: profile.visuals[meta.index % profile.visuals.length],
      inverted: meta.index % 5 === 3,
      exclusionFlash: meta.index % 2 === 0,
      barcodeDensity: Math.round(rng.range(0.5, 0.92) * 100) / 100,
      vectorScale: 0.96,
      persistence: 0.24,
      complexity: 0.78,
      glow: 0.34,
      automataRule: rng.pick([30, 90, 110, 184] as const),
      pointerMod: false,
    },
    exportConfig: { ...DEFAULT_EXPORT_SETTINGS },
  };
  const grooved = applyBand(applyRecipe(patch, profile.id, meta.index), profile.id, meta.index);
  const [low, high] = profile.bpmRange;
  return { ...grooved, bpm: meta.lockBpm ?? Math.max(low, Math.min(high, grooved.bpm)) };
}

export const GENRE_PRESETS: StudioPatch[] = GENRE_PROFILES.flatMap((profile) =>
  profile.titles.map((title, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const code = profile.id.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase();
    const seed = `${code}-${num}-${String(17 * idx + 31 + profile.bpmRange[0]).padStart(3, '0')}`;
    return generateGenrePatch(profile, seed, {
      id: `${profile.id}-${num}`,
      name: title,
      subtitle: `${profile.label} · ${profile.note}`,
      index: idx,
    });
  })
);

export function applySeedToPatch(
  base: StudioPatch,
  newSeed: string,
  lockBpm = false,
  lockGenre = true
): StudioPatch {
  const profile = lockGenre && base.genre ? PROFILE_MAP.get(base.genre) : undefined;
  if (!profile) return applyFreeSeedToPatch(base, newSeed, lockBpm);

  const rolled = generateGenrePatch(profile, newSeed, {
    id: base.id,
    name: base.name,
    subtitle: base.subtitle,
    index: new SeededRNG(newSeed).int(0, 9),
    lockBpm: lockBpm ? base.bpm : undefined,
    lockKit: base.kit,
  });
  const next = { ...rolled, kit: base.kit, bpm: lockBpm ? base.bpm : rolled.bpm };
  return {
    ...next,
    isCustom: base.isCustom,
    exportConfig: { ...base.exportConfig },
    visual: { ...base.visual, automataRule: next.visual.automataRule, barcodeDensity: next.visual.barcodeDensity },
  };
}
