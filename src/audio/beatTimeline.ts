import type { BeatsPerBar, TrackAnalysis, TrackReactiveSettings, TempoPoint, TrackTempoMode } from '../types';
import { interpolateTempoMap } from './tempoMap';

export interface EffectiveBeatGrid {
  multiplier: TrackReactiveSettings['bpmMultiplier'];
  effectiveBpm: number;
  beatPeriod: number;
  beatsPerBar: BeatsPerBar;
  firstDownbeatSec: number;
  downbeatPhase: number;
  beats: number[];
  downbeats: number[];
  downbeatBeatIndices: number[];
  tempoMap: TempoPoint[];
  isDownbeatAt: (beatIdx: number) => boolean;
}
export interface TrackBeatPosition {
  beatIndex: number;
  barNumber: number;
  beatInBar: number;
  beatsPerBar: number;
  beatPhase: number;
  isDownbeat: boolean;
  effectiveBpm: number;
}

export function resolveDownbeatPhase(analysis: TrackAnalysis): number {
  const { beats, downbeats } = analysis;
  if (!beats.length || !downbeats.length) return 0;
  let bestIdx = 0, bestDist = Infinity;
  for (let i = 0; i < Math.min(beats.length, 16); i++) {
    const distance = Math.abs(beats[i] - downbeats[0]);
    if (distance < bestDist) { bestDist = distance; bestIdx = i; }
  }
  return bestIdx % 4;
}
export function getTempoAtTime(map: TempoPoint[] | undefined, timeSec: number, fallbackBpm: number): number {
  return interpolateTempoMap(map ?? [], timeSec, fallbackBpm);
}
function nearestBeatIndex(beats: number[], target: number): number {
  if (!beats.length) return -1;
  let lo = 0, hi = beats.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(beats[lo - 1] - target) <= Math.abs(beats[lo] - target)) return lo - 1;
  return lo;
}
function createTempoBeatGrid(analysis: TrackAnalysis, tempoMap: TempoPoint[], fallbackBpm: number): number[] {
  const beats: number[] = [];
  let time = Math.max(0, analysis.beatOffsetSec);
  while (time < analysis.durationSec) {
    beats.push(Number(time.toFixed(4)));
    const bpm = Math.max(40, Math.min(240, getTempoAtTime(tempoMap, time, fallbackBpm)));
    time += 60 / bpm;
  }
  return beats;
}
function createFlatBeatGrid(analysis: TrackAnalysis, bpm: number): number[] {
  return createTempoBeatGrid(analysis, [{ timeSec: 0, bpm }], bpm);
}

/** Dynamic consumes the approved map; pending/flat modes use one constant BPM. */
export function buildEffectiveBeatGrid(
  analysis: TrackAnalysis,
  multiplier: TrackReactiveSettings['bpmMultiplier'] = 1,
  beatsPerBarOverride?: BeatsPerBar,
  tempoMode: TrackTempoMode = 'dynamic',
  flatBpm?: number,
  manualFlatTempo = false
): EffectiveBeatGrid {
  const beatsPerBar = beatsPerBarOverride ?? (multiplier === 0.5 ? 2 : multiplier === 2 ? 8 : 4);
  const hasDetectedBeat = analysis.bpmConfidence >= 55 && analysis.bpm > 0 && (analysis.beats?.length ?? 0) >= 6;
  const hasManualFlatClock = tempoMode === 'flat' && manualFlatTempo
    && Number.isFinite(flatBpm) && (flatBpm ?? 0) >= 40 && (flatBpm ?? 0) <= 240;
  if (!hasDetectedBeat && !hasManualFlatClock) {
    return { multiplier, effectiveBpm: 0, beatPeriod: 0, beatsPerBar, firstDownbeatSec: 0,
      downbeatPhase: 0, beats: [], downbeats: [], downbeatBeatIndices: [], tempoMap: [], isDownbeatAt: () => false };
  }
  const useDynamic = tempoMode === 'dynamic' && hasDetectedBeat;
  const flatTempo = Math.max(40, Math.min(240, flatBpm ?? analysis.tempoMap?.[0]?.bpm ?? analysis.bpm));
  const tempoMap = useDynamic && analysis.tempoMap?.length
    ? analysis.tempoMap
    : [{ timeSec: 0, bpm: flatTempo }];
  const baseBpm = getTempoAtTime(tempoMap, 0, analysis.bpm);
  const effectiveBpm = Number((baseBpm * multiplier).toFixed(1));
  const beatPeriod = 60 / Math.max(20, effectiveBpm);
  const duration = Math.max(0, analysis.durationSec);
  const sourceBeats = useDynamic
    ? createTempoBeatGrid(analysis, tempoMap, analysis.bpm)
    : createFlatBeatGrid(analysis, flatTempo);
  const sourceAnchor = analysis.downbeats[0] ?? analysis.beatOffsetSec ?? sourceBeats[0] ?? 0;
  const sourceDownbeatIndex = Math.max(0, nearestBeatIndex(sourceBeats, sourceAnchor));
  let beats: number[] = [];
  if (multiplier === 1) beats = sourceBeats.slice();
  else if (multiplier === 0.5) {
    for (let i = sourceDownbeatIndex % 2; i < sourceBeats.length; i += 2) beats.push(sourceBeats[i]);
  } else {
    for (let i = 0; i < sourceBeats.length; i++) {
      beats.push(sourceBeats[i]);
      const next = sourceBeats[i + 1] ?? sourceBeats[i] + beatPeriod * 2;
      const middle = (sourceBeats[i] + next) * 0.5;
      if (middle < duration) beats.push(Number(middle.toFixed(4)));
    }
  }
  let downbeats: number[] = [];
  {
    // Anchor bars to the analyser's first downbeat, but regenerate later downbeats
    // against the currently approved/edited tempo map.
    const anchor = analysis.downbeats[0] ?? sourceBeats[0] ?? analysis.beatOffsetSec;
    const startIndex = Math.max(0, nearestBeatIndex(beats, anchor));
    for (let i = startIndex; i < beats.length; i += beatsPerBar) downbeats.push(beats[i]);
  }
  const downbeatSet = new Set<number>();
  const downbeatBeatIndices: number[] = [];
  for (const time of downbeats) {
    const index = nearestBeatIndex(beats, time);
    if (index >= 0 && !downbeatSet.has(index)) { downbeatSet.add(index); downbeatBeatIndices.push(index); }
  }
  downbeatBeatIndices.sort((a, b) => a - b);
  const downbeatPhase = downbeatBeatIndices.length ? downbeatBeatIndices[0] % beatsPerBar : 0;
  const firstDownbeatSec = downbeats[0] ?? beats[0] ?? analysis.beatOffsetSec;
  return {
    multiplier, effectiveBpm, beatPeriod, beatsPerBar, firstDownbeatSec, downbeatPhase,
    beats, downbeats, downbeatBeatIndices, tempoMap,
    isDownbeatAt: (index: number) => downbeatSet.has(index),
  };
}

export function getTrackBeatPosition(timeline: EffectiveBeatGrid, nowSec: number): TrackBeatPosition {
  const { beats, downbeatBeatIndices, beatsPerBar } = timeline;
  if (timeline.effectiveBpm <= 0 || (!beats.length && !timeline.tempoMap.length)) {
    return { beatIndex: -1, barNumber: 0, beatInBar: 0, beatsPerBar, beatPhase: 0, isDownbeat: false, effectiveBpm: 0 };
  }
  const effectiveBpm = Number((
    getTempoAtTime(timeline.tempoMap, nowSec, timeline.effectiveBpm / timeline.multiplier) *
    timeline.multiplier
  ).toFixed(1));
  const period = 60 / Math.max(20, effectiveBpm);
  if (!beats.length) {
    const rel = Math.max(0, nowSec - timeline.firstDownbeatSec);
    const index = Math.floor(rel / period);
    return {
      beatIndex: index, barNumber: Math.floor(index / beatsPerBar) + 1,
      beatInBar: (index % beatsPerBar) + 1, beatsPerBar,
      beatPhase: (rel % period) / period,
      isDownbeat: index % beatsPerBar === 0, effectiveBpm,
    };
  }
  let lo = 0, hi = beats.length - 1, index = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid] <= nowSec) { index = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (index < 0) {
    const before = Math.max(0, beats[0] - nowSec);
    return {
      beatIndex: 0, barNumber: 1, beatInBar: 0, beatsPerBar,
      beatPhase: Math.max(0, Math.min(1, 1 - before / Math.max(0.01, period))),
      isDownbeat: false, effectiveBpm,
    };
  }
  const t0 = beats[index];
  const localBpm = getTempoAtTime(timeline.tempoMap, t0, timeline.effectiveBpm / timeline.multiplier) * timeline.multiplier;
  const localPeriod = 60 / Math.max(20, localBpm);
  const t1 = beats[index + 1] ?? t0 + localPeriod;
  const beatPhase = Math.max(0, Math.min(0.9999, (nowSec - t0) / Math.max(0.01, t1 - t0)));
  let dLo = 0, dHi = downbeatBeatIndices.length - 1, dPos = -1;
  while (dLo <= dHi) {
    const mid = (dLo + dHi) >> 1;
    if (downbeatBeatIndices[mid] <= index) { dPos = mid; dLo = mid + 1; } else dHi = mid - 1;
  }
  if (dPos < 0) {
    const first = downbeatBeatIndices[0] ?? 0;
    return {
      beatIndex: index, barNumber: 1,
      beatInBar: Math.max(2, beatsPerBar - (first - index) + 1),
      beatsPerBar, beatPhase, isDownbeat: false, effectiveBpm,
    };
  }
  const barStart = downbeatBeatIndices[dPos];
  return {
    beatIndex: index, barNumber: dPos + 1, beatInBar: index - barStart + 1,
    beatsPerBar, beatPhase, isDownbeat: index === barStart, effectiveBpm,
  };
}
