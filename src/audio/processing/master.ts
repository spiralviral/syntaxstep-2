import { dbfsToLinear } from './metering';

export interface MasterChainProfile {
  genreId: string;
  inputHeadroomDb: number;
  lowShelfDb: number;
  highShelfDb: number;
  busThresholdDb: number;
  busRatio: number;
  busAttackSec: number;
  busReleaseSec: number;
  limiterCeilingDbtp: number;
  monoBelowHz: number;
}

const MASTER_PROFILES: Record<string, MasterChainProfile> = {
  'hip-hop': {
    genreId: 'hip-hop',
    inputHeadroomDb: -3.0,
    lowShelfDb: 1.0,
    highShelfDb: 0.4,
    busThresholdDb: -12,
    busRatio: 2.2,
    busAttackSec: 0.025,
    busReleaseSec: 0.16,
    limiterCeilingDbtp: -1.0,
    monoBelowHz: 110,
  },
  ukg: {
    genreId: 'ukg',
    inputHeadroomDb: -3.0,
    lowShelfDb: 0.8,
    highShelfDb: 1.0,
    busThresholdDb: -11,
    busRatio: 2.4,
    busAttackSec: 0.015,
    busReleaseSec: 0.12,
    limiterCeilingDbtp: -1.0,
    monoBelowHz: 120,
  },
  house: {
    genreId: 'house',
    inputHeadroomDb: -3.0,
    lowShelfDb: 0.8,
    highShelfDb: 0.8,
    busThresholdDb: -11,
    busRatio: 2.5,
    busAttackSec: 0.018,
    busReleaseSec: 0.14,
    limiterCeilingDbtp: -1.0,
    monoBelowHz: 120,
  },
  dnb: {
    genreId: 'dnb',
    inputHeadroomDb: -3.5,
    lowShelfDb: 0.6,
    highShelfDb: 1.2,
    busThresholdDb: -12,
    busRatio: 2.8,
    busAttackSec: 0.012,
    busReleaseSec: 0.1,
    limiterCeilingDbtp: -1.0,
    monoBelowHz: 130,
  },
  psytrance: {
    genreId: 'psytrance',
    inputHeadroomDb: -3.5,
    lowShelfDb: 0.5,
    highShelfDb: 1.0,
    busThresholdDb: -12,
    busRatio: 2.6,
    busAttackSec: 0.01,
    busReleaseSec: 0.09,
    limiterCeilingDbtp: -1.0,
    monoBelowHz: 135,
  },
};

export function getMasterProfileForGenre(genreId: string): MasterChainProfile {
  return MASTER_PROFILES[genreId] ?? MASTER_PROFILES.house;
}

/**
 * Transparent soft-knee lookahead-free limiter applied to stereo PCM buffers
 * targeting a conservative -1.0 dBTP default ceiling without crushing dynamics.
 */
export function applyTransparentLimiter(
  left: Float32Array,
  right: Float32Array,
  ceilingDbtp = -1.0,
  sampleRate = 48000
): void {
  const ceiling = dbfsToLinear(ceilingDbtp);
  const releaseCoeff = Math.exp(-1 / Math.max(1, sampleRate * 0.08));
  let envGain = 1.0;

  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const absMax = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    const targetGain = absMax > ceiling ? ceiling / absMax : 1.0;
    if (targetGain < envGain) {
      envGain = targetGain;
    } else {
      envGain = envGain * releaseCoeff + targetGain * (1 - releaseCoeff);
    }
    left[i] = Math.max(-ceiling, Math.min(ceiling, left[i] * envGain));
    right[i] = Math.max(-ceiling, Math.min(ceiling, right[i] * envGain));
  }
}
