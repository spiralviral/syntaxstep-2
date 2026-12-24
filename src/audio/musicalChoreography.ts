import type { MusicalChoreographyFrame, MusicalPhraseKind, TrackAnalysis } from '../types';
import type { EffectiveBeatGrid } from './beatTimeline';

interface PhraseMetrics {
  startSec: number;
  endSec: number;
  phraseIndex: number;
  kind: MusicalPhraseKind;
  intensity: number;
  low: number;
  mid: number;
  high: number;
  flux: number;
  tension: number;
  contrast: number;
  transientDensity: number;
}

export interface MusicalChoreographyTimeline {
  durationSec: number;
  phrases: PhraseMetrics[];
}

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

function meanInRange(values: Float32Array, start: number, end: number): number {
  if (!values.length) return 0;
  let sum = 0;
  let count = 0;
  const first = Math.max(0, Math.min(values.length, Math.floor(start)));
  const last = Math.max(first, Math.min(values.length, Math.ceil(end)));
  for (let i = first; i < last; i++) {
    const value = values[i];
    if (Number.isFinite(value)) {
      sum += value;
      count++;
    }
  }
  return count ? clamp(sum / count) : 0;
}

function phraseBandMeans(
  analysis: TrackAnalysis,
  startSec: number,
  endSec: number
): { low: number; mid: number; high: number; flux: number; first: number; second: number } {
  const hop = Math.max(0.001, Number.isFinite(analysis.hopSec) ? analysis.hopSec : 0.01);
  const start = startSec / hop;
  const end = endSec / hop;
  const midpoint = (start + end) * 0.5;
  const low = meanInRange(analysis.frameLow, start, end);
  const mid = meanInRange(analysis.frameMid, start, end);
  const high = meanInRange(analysis.frameHigh, start, end);
  const flux = meanInRange(analysis.frameFlux, start, end);
  const firstIntensity =
    meanInRange(analysis.frameLow, start, midpoint) * 0.22 +
    meanInRange(analysis.frameMid, start, midpoint) * 0.30 +
    meanInRange(analysis.frameHigh, start, midpoint) * 0.22 +
    meanInRange(analysis.frameFlux, start, midpoint) * 0.16;
  const secondIntensity =
    meanInRange(analysis.frameLow, midpoint, end) * 0.22 +
    meanInRange(analysis.frameMid, midpoint, end) * 0.30 +
    meanInRange(analysis.frameHigh, midpoint, end) * 0.22 +
    meanInRange(analysis.frameFlux, midpoint, end) * 0.16;
  return { low, mid, high, flux, first: clamp(firstIntensity), second: clamp(secondIntensity) };
}

function countEvents(events: number[], start: number, end: number): number {
  let count = 0;
  for (const event of events) {
    if (Number.isFinite(event) && event >= start && event < end) count++;
  }
  return count;
}

function classifyPhrase(
  index: number,
  total: number,
  intensity: number,
  trend: number,
  previousIntensity: number,
  hasDrop: boolean
): MusicalPhraseKind {
  if (hasDrop) return 'drop';
  if (trend > 0.11 && intensity > 0.24) return 'build';
  if (intensity > 0.72) return 'peak';
  if (trend < -0.13 && previousIntensity > 0.38) return 'release';
  if (intensity < 0.24 && previousIntensity > 0.42) return 'breakdown';
  if (index === 0 && intensity < 0.52) return 'intro';
  if (index === total - 1 && trend < -0.045) return 'outro';
  return 'steady';
}

/**
 * Derive four-bar musical passages from the effective beat grid and existing
 * track-analysis arrays. Labels are heuristic descriptions of detected energy
 * movement, not composer-authored or guaranteed song-section annotations.
 */
export function buildMusicalChoreography(
  analysis: TrackAnalysis,
  timeline: EffectiveBeatGrid,
  barsPerPhrase = 4
): MusicalChoreographyTimeline {
  const durationSec = Math.max(0, Number.isFinite(analysis.durationSec) ? analysis.durationSec : 0);
  if (durationSec <= 0) return { durationSec: 0, phrases: [] };

  const phraseBeatCount = Math.max(1, Math.round(timeline.beatsPerBar * barsPerPhrase));
  const anchorBeatIndex = timeline.downbeatBeatIndices[0] ?? 0;
  const boundaries = [0];
  for (let beatIndex = anchorBeatIndex + phraseBeatCount; beatIndex < timeline.beats.length; beatIndex += phraseBeatCount) {
    const time = timeline.beats[beatIndex];
    if (Number.isFinite(time) && time > boundaries[boundaries.length - 1] + 0.05 && time < durationSec - 0.05) {
      boundaries.push(time);
    }
  }

  const raw = boundaries.map((startSec, phraseIndex) => {
    const endSec = boundaries[phraseIndex + 1] ?? durationSec;
    const bands = phraseBandMeans(analysis, startSec, endSec);
    const intensity = clamp(bands.low * 0.22 + bands.mid * 0.30 + bands.high * 0.22 + bands.flux * 0.16);
    const duration = Math.max(0.001, endSec - startSec);
    const onsetCount = countEvents(analysis.onsets ?? [], startSec, endSec);
    const dropCount = countEvents(analysis.drops ?? [], startSec, endSec);
    const transientDensity = clamp(onsetCount / (duration * 2.5));
    const trend = bands.second - bands.first;
    return {
      startSec,
      endSec,
      phraseIndex,
      intensity,
      low: bands.low,
      mid: bands.mid,
      high: bands.high,
      flux: bands.flux,
      trend,
      transientDensity,
      hasDrop: dropCount > 0,
    };
  });

  const phrases: PhraseMetrics[] = raw.map((phrase, index) => {
    const previous = raw[Math.max(0, index - 1)];
    const kind = classifyPhrase(
      index,
      raw.length,
      phrase.intensity,
      phrase.trend,
      previous.intensity,
      phrase.hasDrop
    );
    const contrast = index === 0 ? 0 : clamp(Math.abs(phrase.intensity - previous.intensity));
    const tension = clamp(
      phrase.intensity * 0.56 +
      phrase.flux * 0.20 +
      phrase.transientDensity * 0.14 +
      Math.max(0, phrase.trend) * 0.20
    );
    return {
      startSec: phrase.startSec,
      endSec: phrase.endSec,
      phraseIndex: phrase.phraseIndex,
      kind,
      intensity: phrase.intensity,
      low: phrase.low,
      mid: phrase.mid,
      high: phrase.high,
      flux: phrase.flux,
      tension,
      contrast,
      transientDensity: phrase.transientDensity,
    };
  });

  return { durationSec, phrases };
}

/** Return a compact, serialisable snapshot for live preview and offline replay. */
export function getMusicalChoreographyAt(
  timeline: MusicalChoreographyTimeline,
  timeSec: number
): MusicalChoreographyFrame | undefined {
  const phrases = timeline.phrases;
  if (!phrases.length) return undefined;
  const time = clamp(timeSec, 0, timeline.durationSec);
  let low = 0;
  let high = phrases.length - 1;
  let selected = high;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const phrase = phrases[middle];
    if (time < phrase.startSec) high = middle - 1;
    else if (time >= phrase.endSec && middle < phrases.length - 1) low = middle + 1;
    else {
      selected = middle;
      break;
    }
  }
  const phrase = phrases[selected];
  const duration = Math.max(0.001, phrase.endSec - phrase.startSec);
  const phrasePhase = clamp((time - phrase.startSec) / duration);
  const boundary = phrasePhase < 0.14 ? 1 - phrasePhase / 0.14 : 0;
  return {
    phraseIndex: phrase.phraseIndex,
    phrasePhase,
    kind: phrase.kind,
    intensity: phrase.intensity,
    low: phrase.low,
    mid: phrase.mid,
    high: phrase.high,
    flux: phrase.flux,
    tension: phrase.tension,
    contrast: phrase.contrast,
    transientDensity: phrase.transientDensity,
    boundary: clamp(boundary),
  };
}
