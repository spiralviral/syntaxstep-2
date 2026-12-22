import { TrackAnalysis, TrackReactiveSettings } from '../types';

export interface EffectiveBeatGrid {
  multiplier: TrackReactiveSettings['bpmMultiplier'];
  effectiveBpm: number;
  beatPeriod: number;
  firstDownbeatSec: number;
  downbeatPhase: number;
  beats: number[];
  downbeats: number[];
  isDownbeatAt: (beatIdx: number) => boolean;
}

export interface TrackBeatPosition {
  beatIndex: number;
  barNumber: number;
  beatInBar: number;
  beatPhase: number;
  isDownbeat: boolean;
}

/**
 * Resolve which beat index modulo 4 corresponds to the analyzer's detected downbeats.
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

/**
 * Single authoritative beat & downbeat timeline shared by TrackPlayer,
 * TrackWaveform, and TrackDeck for 0.5x, 1x, and 2x multipliers.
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

  let beats: number[] = [];
  let downbeatPhase = 0;
  let downbeats: number[] = [];

  if (multiplier === 1) {
    beats = baseBeats.slice();
    downbeatPhase = baseDownPhase;
    if (analysis.downbeats.length > 0) {
      downbeats = analysis.downbeats.slice();
    } else {
      for (let i = downbeatPhase; i < beats.length; i += 4) downbeats.push(beats[i]);
    }
  } else if (multiplier === 0.5) {
    // Half-time: keep every 2nd beat aligned so detected downbeats stay on the grid
    const startParity = baseDownPhase % 2;
    const anchorTime = analysis.downbeats[0] ?? baseBeats[baseDownPhase] ?? analysis.beatOffsetSec;
    for (let i = startParity; i < baseBeats.length; i += 2) {
      beats.push(baseBeats[i]);
    }
    if (beats.length > 0) {
      let anchorIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < Math.min(beats.length, 16); i++) {
        const d = Math.abs(beats[i] - anchorTime);
        if (d < bestDist) {
          bestDist = d;
          anchorIdx = i;
        }
      }
      downbeatPhase = anchorIdx % 4;
    }
    for (let i = downbeatPhase; i < beats.length; i += 4) downbeats.push(beats[i]);
  } else {
    // Double-time: subdivide each beat interval in half, anchored to the detected downbeat
    const anchorTime = analysis.downbeats[0] ?? baseBeats[baseDownPhase] ?? analysis.beatOffsetSec;
    for (let i = 0; i < baseBeats.length; i++) {
      const t0 = baseBeats[i];
      beats.push(t0);
      const tNext = i + 1 < baseBeats.length ? baseBeats[i + 1] : t0 + beatPeriod * 2;
      const mid = (t0 + tNext) * 0.5;
      if (mid < duration) beats.push(Number(mid.toFixed(4)));
    }
    if (beats.length > 0) {
      let anchorIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < Math.min(beats.length, 24); i++) {
        const d = Math.abs(beats[i] - anchorTime);
        if (d < bestDist) {
          bestDist = d;
          anchorIdx = i;
        }
      }
      downbeatPhase = anchorIdx % 4;
    }
    for (let i = downbeatPhase; i < beats.length; i += 4) downbeats.push(beats[i]);
  }

  const downbeatSet = new Set<number>();
  if (multiplier === 1 && analysis.downbeats.length > 0 && beats.length > 0) {
    // Match authoritative downbeats against beat indices
    let bi = 0;
    for (let di = 0; di < downbeats.length; di++) {
      const dt = downbeats[di];
      while (bi + 1 < beats.length && Math.abs(beats[bi + 1] - dt) <= Math.abs(beats[bi] - dt)) {
        bi++;
      }
      downbeatSet.add(bi);
    }
  } else {
    for (let i = downbeatPhase; i < beats.length; i += 4) downbeatSet.add(i);
  }

  const firstDownbeatSec = downbeats[0] ?? beats[0] ?? analysis.beatOffsetSec;

  return {
    multiplier,
    effectiveBpm,
    beatPeriod,
    firstDownbeatSec,
    downbeatPhase,
    beats,
    downbeats,
    isDownbeatAt: (beatIdx: number) => downbeatSet.has(beatIdx),
  };
}

/**
 * Compute continuous bar/beat readout strictly from the effective beat grid.
 */
export function getTrackBeatPosition(
  timeline: EffectiveBeatGrid,
  nowSec: number
): TrackBeatPosition {
  const { beats, downbeatPhase, beatPeriod } = timeline;
  if (!beats.length) {
    const rel = Math.max(0, nowSec - timeline.firstDownbeatSec);
    const idx = Math.floor(rel / beatPeriod);
    return {
      beatIndex: idx,
      barNumber: Math.floor(idx / 4) + 1,
      beatInBar: (idx % 4) + 1,
      beatPhase: (rel % beatPeriod) / beatPeriod,
      isDownbeat: idx % 4 === 0,
    };
  }

  // Binary search for largest beat <= nowSec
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
      beatInBar: 1,
      beatPhase: phase,
      isDownbeat: false,
    };
  }

  const t0 = beats[idx];
  const t1 = idx + 1 < beats.length ? beats[idx + 1] : t0 + beatPeriod;
  const span = Math.max(0.01, t1 - t0);
  const beatPhase = Math.max(0, Math.min(0.9999, (nowSec - t0) / span));

  // Align bar numbers so the detected downbeat starts bar 1, beat 1
  const shifted = idx - downbeatPhase;
  const beatInBar = (((shifted % 4) + 4) % 4) + 1;
  const barNumber = shifted >= 0 ? Math.floor(shifted / 4) + 1 : 1;

  return {
    beatIndex: idx,
    barNumber,
    beatInBar,
    beatPhase,
    isDownbeat: timeline.isDownbeatAt(idx),
  };
}
