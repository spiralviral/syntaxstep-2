import { dbfsToLinear } from './metering';

export interface SidechainSpec {
  enabled: boolean;
  depthDb: number;
  attackSec: number;
  releaseSec: number;
}

/**
 * Computes a deterministic sample-accurate gain envelope for event-driven
 * kick-to-bass sidechain ducking.
 */
export function buildSidechainGainCurve(
  totalSamples: number,
  sampleRate: number,
  kickTimesSec: number[],
  spec: SidechainSpec
): Float32Array {
  const curve = new Float32Array(totalSamples);
  curve.fill(1.0);
  if (!spec.enabled || kickTimesSec.length === 0 || spec.depthDb >= 0) return curve;

  const duckFloor = dbfsToLinear(spec.depthDb);
  const attackSamples = Math.max(1, Math.round(spec.attackSec * sampleRate));
  const releaseSamples = Math.max(1, Math.round(spec.releaseSec * sampleRate));

  for (const t of kickTimesSec) {
    const startIdx = Math.round(t * sampleRate);
    if (startIdx < 0 || startIdx >= totalSamples) continue;

    const endAttack = Math.min(totalSamples, startIdx + attackSamples);
    for (let i = startIdx; i < endAttack; i++) {
      const frac = (i - startIdx) / attackSamples;
      const g = 1.0 - frac * (1.0 - duckFloor);
      if (g < curve[i]) curve[i] = g;
    }

    const endRelease = Math.min(totalSamples, endAttack + releaseSamples);
    for (let i = endAttack; i < endRelease; i++) {
      const frac = (i - endAttack) / releaseSamples;
      const smooth = frac * frac * (3 - 2 * frac);
      const g = duckFloor + smooth * (1.0 - duckFloor);
      if (g < curve[i]) curve[i] = g;
    }
  }

  return curve;
}
