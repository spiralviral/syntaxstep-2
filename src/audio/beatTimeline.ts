import { TrackAnalysis, TrackReactiveSettings } from '../types';

export interface EffectiveBeatGrid {
  multiplier: TrackReactiveSettings['bpmMultiplier'];
  effectiveBpm: number;
  beatPeriod: number;
  beatsPerBar: number;
  firstDownbeatSec: number;
  downbeatPhase: number;
  beats: number[];
  downbeats: number[];
  downbeatBeatIndices: number[];
  isDownbeatAt: (beatIdx: number) => boolean;
}

export interface TrackBeatPosition {
  beatIndex: number;
  barNumber: number;
  beatInBar: number;
  beatsPerBar: number;
  beatPhase: number;
  isDownbeat: boolean;
}

/**
 * Resolve which original beat index modulo 4 corresponds to the analyzer's detected downbeats.
 */
export function resolveDownbeatPhase(analysis: TrackAnalysis): number {
  const { beats, downbeats } = analysis;
  if (!beats.length || !downbeats.length) return 0;
  const firstDown = downbeats[0];
  let bestIdx = 0;
  let bestDist = Infinity;
  const limit = Math.min(beats.length, 16);
  for (let i = 0; i < limit; i++) {
    const d = Math.abs(beats[i] - firstDown);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx % 4;
}

function findNearestBeatIndex(beats: number[], targetSec: number): number {
  if (!beats.length) return -1;
  let lo = 0;
  let hi = beats.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] < targetSec) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(beats[lo - 1] - targetSec) <= Math.abs(beats[lo] - targetSec)) {
    return lo - 1;
  }
  return lo;
}

/**
 * Single authoritative beat & downbeat timeline shared by TrackPlayer,
 * TrackWaveform, TrackDeck, and the visual engine for 0.5x, 1x, and 2x multipliers.
 *
 * Preserves analysis.downbeats timestamps identically across all multipliers:
 * - 0.5x: 2 effective beats per bar (half-time pulse, original bars intact)
 * - 1.0x: 4 effective beats per bar
 * - 2.0x: 8 effective beats per bar (double-time pulse, original bars intact)
 */
export function buildEffectiveBeatGrid(
  analysis: TrackAnalysis,
  multiplier: TrackReactiveSettings['bpmMultiplier'] = 1
): EffectiveBeatGrid {
  const effectiveBpm = Number((analysis.bpm * multiplier).toFixed(1));
  const beatPeriod = 60 / Math.max(20, effectiveBpm);
  const duration = Math.max(0, analysis.durationSec);
  const baseBeats = analysis.beats;
  const baseDownPhase = resolveDownbeatPhase(analysis);
  const beatsPerBar = multiplier === 0.5 ? 2 : multiplier === 2 ? 8 : 4;

  let beats: number[] = [];
  if (multiplier === 1) {
    beats = baseBeats.slice();
  } else if (multiplier === 0.5) {
    // Keep every 2nd beat aligned to the detected downbeat parity so every detected downbeat stays on grid
    const startParity = baseDownPhase % 2;
    for (let i = startParity; i < baseBeats.length; i += 2) {
      beats.push(baseBeats[i]);
    }
  } else {
    // Subdivide every original beat interval in half; original beats (including downbeats) remain exact
    for (let i = 0; i < baseBeats.length; i++) {
      const t0 = baseBeats[i];
      beats.push(t0);
      const tNext = i + 1 < baseBeats.length ? baseBeats[i + 1] : t0 + beatPeriod * 2;
      const mid = (t0 + tNext) * 0.5;
      if (mid < duration) beats.push(Number(mid.toFixed(4)));
    }
  }

  // Authoritative downbeats: ALWAYS preserve analysis.downbeats timestamps when present
  let downbeats: number[] = [];
  if (analysis.downbeats.length > 0) {
    downbeats = analysis.downbeats.slice();
  } else {
    const startIdx = baseDownPhase;
    for (let i = startIdx; i < baseBeats.length; i += 4) {
      downbeats.push(baseBeats[i]);
    }
  }

  // Map every authoritative downbeat timestamp onto the effective beat grid
  const downbeatSet = new Set<number>();
  const downbeatBeatIndices: number[] = [];
  for (let di = 0; di < downbeats.length; di++) {
    const bi = findNearestBeatIndex(beats, downbeats[di]);
    if (bi >= 0 && !downbeatSet.has(bi)) {
      downbeatSet.add(bi);
      downbeatBeatIndices.push(bi);
    }
  }
  downbeatBeatIndices.sort((a, b) => a - b);

  const downbeatPhase = downbeatBeatIndices.length > 0 ? downbeatBeatIndices[0] % beatsPerBar : 0;
  const firstDownbeatSec = downbeats[0] ?? beats[0] ?? analysis.beatOffsetSec;

  return {
    multiplier,
    effectiveBpm,
    beatPeriod,
    beatsPerBar,
    firstDownbeatSec,
    downbeatPhase,
    beats,
    downbeats,
    downbeatBeatIndices,
    isDownbeatAt: (beatIdx: number) => downbeatSet.has(beatIdx),
  };
}

/**
 * Compute continuous bar/beat readout strictly from the effective beat grid
 * and authoritative mapped downbeats (works accurately before the first downbeat too).
 */
export function getTrackBeatPosition(
  timeline: EffectiveBeatGrid,
  nowSec: number
): TrackBeatPosition {
  const { beats, downbeatBeatIndices, beatsPerBar, beatPeriod } = timeline;
  if (!beats.length) {
    const rel = Math.max(0, nowSec - timeline.firstDownbeatSec);
    const idx = Math.floor(rel / beatPeriod);
    return {
      beatIndex: idx,
      barNumber: Math.floor(idx / beatsPerBar) + 1,
      beatInBar: (idx % beatsPerBar) + 1,
      beatsPerBar,
      beatPhase: (rel % beatPeriod) / beatPeriod,
      isDownbeat: idx % beatsPerBar === 0,
    };
  }

  // Binary search for largest effective beat <= nowSec
  let lo = 0;
  let hi = beats.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= nowSec) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  if (idx < 0) {
    const before = Math.max(0, beats[0] - nowSec);
    const phase = Math.max(0, Math.min(1, 1 - before / Math.max(0.01, beatPeriod)));
    return {
      beatIndex: 0,
      barNumber: 1,
      beatInBar: 0,
      beatsPerBar,
      beatPhase: phase,
      isDownbeat: false,
    };
  }

  const t0 = beats[idx];
  const t1 = idx + 1 < beats.length ? beats[idx + 1] : t0 + beatPeriod;
  const span = Math.max(0.01, t1 - t0);
  const beatPhase = Math.max(0, Math.min(0.9999, (nowSec - t0) / span));

  // Binary search authoritative downbeat index <= idx
  let dLo = 0;
  let dHi = downbeatBeatIndices.length - 1;
  let dPos = -1;
  while (dLo <= dHi) {
    const dMid = (dLo + dHi) >> 1;
    if (downbeatBeatIndices[dMid] <= idx) {
      dPos = dMid;
      dLo = dMid + 1;
    } else {
      dHi = dMid - 1;
    }
  }

  if (dPos < 0) {
    // Pickup beats strictly before the first detected downbeat never report beatInBar=1 or isDownbeat=true
    const firstDbIdx = downbeatBeatIndices[0] ?? 0;
    const pickupBeat = Math.max(2, beatsPerBar - (firstDbIdx - idx) + 1);
    return {
      beatIndex: idx,
      barNumber: 1,
      beatInBar: pickupBeat,
      beatsPerBar,
      beatPhase,
      isDownbeat: false,
    };
  }

  const barStartBeatIdx = downbeatBeatIndices[dPos];
  const barNumber = dPos + 1;
  const beatInBar = idx - barStartBeatIdx + 1;

  return {
    beatIndex: idx,
    barNumber,
    beatInBar,
    beatsPerBar,
    beatPhase,
    isDownbeat: idx === barStartBeatIdx,
  };
}
