import type { SeededRNG } from '../../utils/prng';
import type { EnergyProfile, SectionRole } from './types';

function clamp01(value: number): number {
  return Number(Math.max(0.05, Math.min(1, value)).toFixed(3));
}

const ROLE_ENERGY_BASE: Record<SectionRole, EnergyProfile> = {
  introduction: {
    rhythmicDensity: 0.34,
    harmonicActivity: 0.38,
    melodicActivity: 0.22,
    instrumentationDensity: 0.35,
    lowFrequencyIntensity: 0.25,
    transientIntensity: 0.32,
    tension: 0.32,
  },
  establishment: {
    rhythmicDensity: 0.68,
    harmonicActivity: 0.56,
    melodicActivity: 0.36,
    instrumentationDensity: 0.62,
    lowFrequencyIntensity: 0.72,
    transientIntensity: 0.66,
    tension: 0.42,
  },
  verse: {
    rhythmicDensity: 0.66,
    harmonicActivity: 0.58,
    melodicActivity: 0.52,
    instrumentationDensity: 0.64,
    lowFrequencyIntensity: 0.68,
    transientIntensity: 0.64,
    tension: 0.46,
  },
  lift: {
    rhythmicDensity: 0.74,
    harmonicActivity: 0.7,
    melodicActivity: 0.58,
    instrumentationDensity: 0.72,
    lowFrequencyIntensity: 0.48,
    transientIntensity: 0.78,
    tension: 0.88,
  },
  hook: {
    rhythmicDensity: 0.88,
    harmonicActivity: 0.82,
    melodicActivity: 0.86,
    instrumentationDensity: 0.88,
    lowFrequencyIntensity: 0.92,
    transientIntensity: 0.88,
    tension: 0.68,
  },
  breakdown: {
    rhythmicDensity: 0.26,
    harmonicActivity: 0.62,
    melodicActivity: 0.46,
    instrumentationDensity: 0.38,
    lowFrequencyIntensity: 0.18,
    transientIntensity: 0.24,
    tension: 0.6,
  },
  variation: {
    rhythmicDensity: 0.8,
    harmonicActivity: 0.74,
    melodicActivity: 0.72,
    instrumentationDensity: 0.78,
    lowFrequencyIntensity: 0.8,
    transientIntensity: 0.78,
    tension: 0.56,
  },
  climax: {
    rhythmicDensity: 0.95,
    harmonicActivity: 0.9,
    melodicActivity: 0.94,
    instrumentationDensity: 0.95,
    lowFrequencyIntensity: 0.96,
    transientIntensity: 0.94,
    tension: 0.76,
  },
  outro: {
    rhythmicDensity: 0.32,
    harmonicActivity: 0.34,
    melodicActivity: 0.2,
    instrumentationDensity: 0.32,
    lowFrequencyIntensity: 0.28,
    transientIntensity: 0.26,
    tension: 0.2,
  },
};

/** Computes a multi-dimensional musical energy profile with controlled seed nuance. */
export function buildSectionEnergy(role: SectionRole, rng: SeededRNG): EnergyProfile {
  const base = ROLE_ENERGY_BASE[role];
  const jitter = () => rng.range(-0.04, 0.04);
  return {
    rhythmicDensity: clamp01(base.rhythmicDensity + jitter()),
    harmonicActivity: clamp01(base.harmonicActivity + jitter()),
    melodicActivity: clamp01(base.melodicActivity + jitter()),
    instrumentationDensity: clamp01(base.instrumentationDensity + jitter()),
    lowFrequencyIntensity: clamp01(base.lowFrequencyIntensity + jitter()),
    transientIntensity: clamp01(base.transientIntensity + jitter()),
    tension: clamp01(base.tension + jitter()),
  };
}

/** Projects a 7-dimension EnergyProfile into a summary [0..1] energy score. */
export function summarizeEnergy(profile: EnergyProfile): number {
  const weighted =
    profile.rhythmicDensity * 0.2 +
    profile.harmonicActivity * 0.14 +
    profile.melodicActivity * 0.14 +
    profile.instrumentationDensity * 0.18 +
    profile.lowFrequencyIntensity * 0.16 +
    profile.transientIntensity * 0.1 +
    profile.tension * 0.08;
  return clamp01(weighted);
}
