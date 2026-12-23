import { dbfsToLinear } from './metering';
import { getGenreIdentitySpec } from '../../composer/genreIdentities';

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

const NEUTRAL_MASTER_PROFILE: Omit<MasterChainProfile, 'genreId'> = {
  inputHeadroomDb: -3,
  lowShelfDb: 0,
  highShelfDb: 0,
  busThresholdDb: -12,
  busRatio: 2,
  busAttackSec: 0.018,
  busReleaseSec: 0.12,
  limiterCeilingDbtp: -1,
  monoBelowHz: 110,
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

/** Every registered genre receives its own production-derived master profile. */
export function getMasterProfileForGenre(genreId: string): MasterChainProfile {
  const explicit = MASTER_PROFILES[genreId];
  if (explicit) return explicit;
  const identity = getGenreIdentitySpec(genreId);
  if (!identity) return { genreId, ...NEUTRAL_MASTER_PROFILE };

  const [space, dynamics, drive, stereoWidth] = identity.production;
  const loudnessTarget = identity.sound.loudness;
  return {
    genreId,
    inputHeadroomDb: clamp(-2.1 - drive * 3.0, -5.8, -2.1),
    lowShelfDb: clamp((loudnessTarget + 12) * 0.16 + (drive - 0.35) * 0.35, -1.1, 1.25),
    highShelfDb: clamp((space - 0.45) * 1.9 + (stereoWidth - 0.75) * 0.7, -1.1, 1.4),
    busThresholdDb: clamp(-8.8 - dynamics * 5.0, -15.2, -10.0),
    busRatio: clamp(1.35 + dynamics * 1.55 + drive * 0.25, 1.4, 3.2),
    busAttackSec: clamp(0.005 + (1 - dynamics) * 0.032, 0.005, 0.034),
    busReleaseSec: clamp(0.055 + space * 0.145, 0.065, 0.18),
    limiterCeilingDbtp: -1,
    monoBelowHz: Math.round(clamp(82 + (1 - stereoWidth) * 128, 82, 145)),
  };
}

/** Genre-derived EQ, stereo low-end control and linked-bus compression for offline PCM. */
export function applyGenreMasterProcessing(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  profile: MasterChainProfile
): void {
  const length = Math.min(left.length, right.length);
  if (length === 0 || sampleRate <= 0) return;

  const lowShelfGain = dbfsToLinear(profile.lowShelfDb);
  const highShelfGain = dbfsToLinear(profile.highShelfDb);
  const lowAlpha = 1 - Math.exp((-2 * Math.PI * 125) / sampleRate);
  const highAlpha = 1 - Math.exp((-2 * Math.PI * 5200) / sampleRate);
  const monoAlpha = 1 - Math.exp((-2 * Math.PI * Math.max(40, profile.monoBelowHz)) / sampleRate);
  const attack = Math.exp(-1 / Math.max(1, sampleRate * profile.busAttackSec));
  const release = Math.exp(-1 / Math.max(1, sampleRate * profile.busReleaseSec));
  const threshold = dbfsToLinear(profile.busThresholdDb);
  const ratio = Math.max(1, profile.busRatio);

  let lowL = 0, lowR = 0;
  let highL = 0, highR = 0;
  let monoL = 0, monoR = 0;
  let envelope = 0;
  let compressorGain = 1;

  for (let i = 0; i < length; i++) {
    const inputL = left[i];
    const inputR = right[i];

    lowL += lowAlpha * (inputL - lowL);
    lowR += lowAlpha * (inputR - lowR);
    highL += highAlpha * (inputL - highL);
    highR += highAlpha * (inputR - highR);
    monoL += monoAlpha * (inputL - monoL);
    monoR += monoAlpha * (inputR - monoR);

    const monoLow = (monoL + monoR) * 0.5;
    let outL = inputL + (monoLow - lowL) + monoLow * (lowShelfGain - 1) +
      (inputL - highL) * (highShelfGain - 1);
    let outR = inputR + (monoLow - lowR) + monoLow * (lowShelfGain - 1) +
      (inputR - highR) * (highShelfGain - 1);

    const peak = Math.max(Math.abs(outL), Math.abs(outR));
    const detectorCoeff = peak > envelope ? attack : release;
    envelope = detectorCoeff * envelope + (1 - detectorCoeff) * peak;
    const over = envelope > threshold ? envelope / threshold : 1;
    const targetGain = over > 1 ? Math.pow(over, (1 / ratio) - 1) : 1;
    const gainCoeff = targetGain < compressorGain ? attack : release;
    compressorGain = gainCoeff * compressorGain + (1 - gainCoeff) * targetGain;

    outL *= compressorGain;
    outR *= compressorGain;
    left[i] = Number.isFinite(outL) ? outL : 0;
    right[i] = Number.isFinite(outR) ? outR : 0;
  }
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
