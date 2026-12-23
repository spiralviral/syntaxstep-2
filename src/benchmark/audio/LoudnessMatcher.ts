import type { ComparisonReviewMode } from './types';

export const DEFAULT_MATCH_TARGET_LUFS = -16.0;
export const DEFAULT_MAX_GAIN_ADJUST_DB = 12.0;

export function dbToLinearGain(db: number): number {
  if (!Number.isFinite(db)) return 1;
  return Math.pow(10, db / 20);
}

export interface LoudnessMatchPlan {
  gainDbA: number;
  gainDbB: number;
  linearA: number;
  linearB: number;
  targetLufs: number | null;
  matched: boolean;
}

/**
 * Computes bounded loudness-matching gains for fair A/B comparison without
 * modifying stored audio assets.
 *
 * - In `composition` mode, matches both tracks to the quieter track (or a safe
 *   headroom-limited level capped so true peaks never exceed `maxPeakDbtp`).
 * - In `production` mode, leaves both tracks at unity (0 dB).
 */
export function computeLoudnessMatchPlan(input: {
  mode: ComparisonReviewMode;
  lufsA?: number;
  lufsB?: number;
  truePeakA?: number;
  truePeakB?: number;
  maxGainDb?: number;
  maxPeakDbtp?: number;
}): LoudnessMatchPlan {
  if (input.mode === 'production') {
    return { gainDbA: 0, gainDbB: 0, linearA: 1, linearB: 1, targetLufs: null, matched: false };
  }

  const maxAbs = input.maxGainDb ?? DEFAULT_MAX_GAIN_ADJUST_DB;
  const ceiling = input.maxPeakDbtp ?? -0.5;
  const hasA = typeof input.lufsA === 'number' && Number.isFinite(input.lufsA);
  const hasB = typeof input.lufsB === 'number' && Number.isFinite(input.lufsB);

  if (!hasA || !hasB) {
    return { gainDbA: 0, gainDbB: 0, linearA: 1, linearB: 1, targetLufs: null, matched: false };
  }

  // Match downward toward the quieter candidate so neither track needs unsafe boost.
  const target = Math.min(input.lufsA!, input.lufsB!, DEFAULT_MATCH_TARGET_LUFS);
  const clamp = (raw: number, peak?: number): number => {
    let g = Math.max(-maxAbs, Math.min(maxAbs, raw));
    if (typeof peak === 'number' && Number.isFinite(peak) && peak + g > ceiling) {
      g = Math.min(g, ceiling - peak);
    }
    return Number(g.toFixed(2));
  };

  const gainDbA = clamp(target - input.lufsA!, input.truePeakA);
  const gainDbB = clamp(target - input.lufsB!, input.truePeakB);
  return {
    gainDbA,
    gainDbB,
    linearA: Number(dbToLinearGain(gainDbA).toFixed(4)),
    linearB: Number(dbToLinearGain(gainDbB).toFixed(4)),
    targetLufs: Number(target.toFixed(2)),
    matched: true,
  };
}
