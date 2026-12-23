import type { SeededRNG } from '../../utils/prng';

export type MelodicContourType =
  | 'stepwise'
  | 'arch'
  | 'descending'
  | 'leaping'
  | 'call-response';

/**
 * Computes a target signed scale-degree step size given phrase position
 * (0..1) and desired contour while discouraging erratic random jumps.
 */
export function nextContourStep(
  contour: MelodicContourType,
  progress01: number,
  previousStep: number,
  rng: SeededRNG
): number {
  // Recover gently in the opposite direction after a larger leap
  if (Math.abs(previousStep) >= 3) {
    return previousStep > 0 ? -1 : 1;
  }

  switch (contour) {
    case 'stepwise':
      return rng.pick([-1, 0, 1, 1, -1, 2, -2]);
    case 'arch':
      if (progress01 < 0.45) return rng.pick([1, 1, 2, 0]);
      if (progress01 < 0.6) return rng.pick([0, 1, -1]);
      return rng.pick([-1, -1, -2, 0]);
    case 'descending':
      return rng.pick([-1, -1, -2, 0, 1]);
    case 'leaping':
      return rng.pick([2, -2, 3, -3, 1, -1, 0]);
    case 'call-response':
      return progress01 < 0.5 ? rng.pick([1, 2, 0, -1]) : rng.pick([-1, -2, 0, 1]);
  }
}

/** Encodes a MIDI sequence into a compact contour string (U/D/=) for motif identity. */
export function describeContour(pitches: number[]): string {
  if (pitches.length <= 1) return '=';
  let out = '';
  for (let i = 1; i < pitches.length; i++) {
    const diff = pitches[i] - pitches[i - 1];
    out += diff > 0 ? 'U' : diff < 0 ? 'D' : '=';
  }
  return out;
}

/** Encodes rhythmic onset positions within a motif as a fingerprint string. */
export function rhythmicFingerprint(startTicks: number[], stepTicks = 24): string {
  return startTicks.map((t) => Math.round(t / stepTicks)).join('-');
}
