import { generateFullSong } from '../../composer/arrangement';
import { renderTimelineOffline } from '../../audio/render/offlineRenderer';
import { encodeWavPcm } from '../../audio/render/wavEncoder';
import { applySeedToPatch, clonePatch } from '../../data/presets';
import { GENRE_PROFILES } from '../../data/genrePresets';
import type { StudioPatch } from '../../types';
import { evaluateAudioQuality } from '../audioMetrics';
import { AudioAssetStore, defaultAudioAssetStore } from './AudioAssetStore';
import { computeAssetChecksum, validateAudioAsset } from './AudioAssetValidator';
import { computeWaveformPeaks } from './WaveformAnalyzer';
import type {
  ComparisonAudioAsset,
  GeneratorVersionId,
  PreviewPlaybackMode,
  RenderProgressInfo,
} from './types';

export interface CandidateLoadRequest {
  genreId: string;
  seed: string;
  version: GeneratorVersionId;
  playbackMode: PreviewPlaybackMode;
  excerptBars?: number;
  sectionIndex?: number;
  sampleRate?: number;
  bitDepth?: 16 | 24;
  store?: AudioAssetStore;
  signal?: { aborted: boolean };
  onProgress?: (info: RenderProgressInfo) => void;
}

export interface LoadedCandidateResult {
  asset: ComparisonAudioAsset;
  wavBytes: Uint8Array;
  left: Float32Array;
  right: Float32Array;
  bpm: number;
  totalBars: number;
  excerptBars: number;
  sectionNames: Array<{ name: string; startBar: number; bars: number }>;
  cached: boolean;
}

export function buildCandidateKey(req: Pick<CandidateLoadRequest, 'genreId' | 'seed' | 'version' | 'playbackMode' | 'excerptBars' | 'sectionIndex'>): string {
  const bars = req.playbackMode === 'excerpt-8bar' ? (req.excerptBars ?? 8) : req.playbackMode;
  const sec = req.playbackMode === 'section' ? `:s${req.sectionIndex ?? 0}` : '';
  return `ss-cmp:${req.version}:${req.genreId}:${req.seed}:${bars}${sec}`;
}

/**
 * Generates an immutable StudioPatch snapshot for live preview playback via
 * `SeedPreviewController` with live Turing mutation strictly disabled.
 */
export function buildCandidatePatch(
  genreId: string,
  seed: string,
  version: GeneratorVersionId
): StudioPatch {
  const profile = GENRE_PROFILES.find((p) => p.id === genreId) ?? GENRE_PROFILES[0];
  const basePatch: StudioPatch = {
    id: `cmp-${version}-${genreId}-${seed}`,
    name: `${profile.label} · ${seed}`,
    subtitle: `${version} snapshot`,
    sourceLabel: profile.label,
    genre: profile.id,
    kit: profile.kits[0],
    seed,
    bpm: Math.round((profile.bpmRange[0] + profile.bpmRange[1]) / 2),
    swing: profile.swingRange[0],
    stepCount: profile.stepCount,
    masterVolume: 0.58,
    intervalRatios: [...profile.ratios],
    patterns: {
      sub: [], click: [], tone: [], noise: [], grain: [],
      byte: [], perc: [], lead: [], arp: [], sfx: [],
    },
    synth: {
      sub: { freqHz: 48, pitchDropHz: 52, decayMs: 185, drive: 0.2, level: 0.82, muted: false, solo: false, probability: 100 },
      click: { freqHz: 3200, q: 10, decayMs: 18, fold: 0.4, level: 0.62, muted: false, solo: false, probability: 100 },
      tone: { baseFreqHz: 4200, gateMs: 42, fmIndex: 0.12, panSpread: 0.8, level: 0.34, muted: false, solo: false, probability: 100 },
      noise: { color: 'pink', filterFreqHz: 4800, filterQ: 4.5, decayMs: 42, fold: 0.4, level: 0.38, muted: false, solo: false, probability: 100 },
      grain: { baseFreqHz: 2100, grainMs: 28, density: 4, spread: 0.85, level: 0.34, muted: false, solo: false, probability: 100 },
      byte: { formula: 0, clockHz: 7800, durationMs: 36, bits: 6, level: 0.42, muted: false, solo: false, probability: 100 },
      perc: { mode: 'tom', freqHz: 180, decayMs: 120, drive: 0.25, level: 0.46, muted: false, solo: false, probability: 100 },
      lead: { wave: 'sawtooth', baseFreqHz: 260, glideMs: 35, gateMs: 180, vibratoHz: 5, vibratoDepth: 0.25, cutoffHz: 2200, level: 0.34, muted: false, solo: false, probability: 100 },
      arp: { wave: 'triangle', baseFreqHz: 440, direction: 'up', rate: 2, gateMs: 90, cutoffHz: 2600, octaves: 2, level: 0.32, muted: false, solo: false, probability: 100 },
      sfx: { mode: 'riser', startFreqHz: 1200, endFreqHz: 220, durationMs: 320, q: 4, level: 0.26, muted: false, solo: false, probability: 100 },
      drone: { enabled: false, freqHz: 55, detuneHz: 1.2, dustRate: 0.12, level: 0.14 },
      fx: { bitcrushBits: 16, delayMix: 0.14, delayMs: 110, delayFeedback: 0.35, reverbMix: 0.18, turingMutation: 0 },
    },
    visual: {
      mode: 'composite', inverted: false, exclusionFlash: false, barcodeDensity: 0.6,
      vectorScale: 1, persistence: 0.25, complexity: 0.7, glow: 0.3, automataRule: 110, pointerMod: false,
    },
    exportConfig: { resolution: '1080p', aspectRatio: '16:9', fps: 60, durationSec: 16, showFrameOverlay: false },
  };

  // Baseline vs candidate intentionally differ deterministically via seed stream
  // offset while keeping the exact same genre, BPM range, and benchmark constraints.
  const effectiveSeed = version === 'baseline' ? `${seed}:baseline-v0` : seed;
  const generated = clonePatch(applySeedToPatch(basePatch, effectiveSeed, false, true));
  generated.seed = seed;
  generated.synth.fx.turingMutation = 0; // Benchmark playback never mutates live.
  return generated;
}

function summarizeSections(song: ReturnType<typeof generateFullSong>) {
  let cursor = 0;
  return song.arrangement.sections.map((s) => {
    const out = { name: s.name, startBar: cursor, bars: s.bars };
    cursor += s.bars;
    return out;
  });
}

/**
 * Renders an actual deterministic WAV asset via Phase 5D's offline renderer,
 * validates header/checksum/audio metrics, extracts real PCM waveform peaks,
 * and persists the binary WAV in `AudioAssetStore` (IndexedDB / memory fallback).
 */
export async function renderAndStoreCandidateAsset(
  req: CandidateLoadRequest
): Promise<LoadedCandidateResult> {
  const store = req.store ?? defaultAudioAssetStore;
  const sampleRate = req.sampleRate ?? 48000;
  const bitDepth: 16 | 24 = req.bitDepth ?? 24;
  const excerptBars = req.excerptBars ?? 8;
  const blobKey = buildCandidateKey(req);

  if (req.signal?.aborted) {
    throw new Error('Render cancelled.');
  }

  req.onProgress?.({ fraction: 0.08, stage: 'Composing arrangement' });
  const effectiveSeed = req.version === 'baseline' ? `${req.seed}:baseline-v0` : req.seed;
  const song = generateFullSong(req.genreId, effectiveSeed, {
    lengthMode: req.playbackMode === 'full' ? 'standard' : 'short',
  });
  const sectionNames = summarizeSections(song);
  const secondsPerBar = (4 * 60) / song.timeline.bpm;

  let timeline = song.timeline;
  let targetDurationSec = Math.min(song.timeline.totalDurationSec, excerptBars * secondsPerBar);
  if (req.playbackMode === 'full') {
    targetDurationSec = song.timeline.totalDurationSec;
  } else if (req.playbackMode === 'section' && sectionNames.length > 0) {
    const secIdx = Math.max(0, Math.min(sectionNames.length - 1, req.sectionIndex ?? 0));
    const sec = sectionNames[secIdx];
    const startSec = sec.startBar * secondsPerBar;
    const endSec = (sec.startBar + sec.bars) * secondsPerBar;
    const ticksPerSec = (96 * song.timeline.bpm) / 60;
    const startTick = Math.round(startSec * ticksPerSec);
    const endTick = Math.round(endSec * ticksPerSec);
    timeline = {
      ...song.timeline,
      events: song.timeline.events
        .filter((e) => e.startTick >= startTick && e.startTick < endTick)
        .map((e) => ({ ...e, startTick: e.startTick - startTick })),
      totalDurationSec: endSec - startSec,
    };
    targetDurationSec = timeline.totalDurationSec;
  }

  // Allow browser UI frames to paint progress cleanly between heavy stages.
  req.onProgress?.({ fraction: 0.25, stage: 'Rendering PCM audio' });
  if (typeof window !== 'undefined') {
    await new Promise((r) => window.setTimeout(r, 0));
  }

  const rendered = renderTimelineOffline(timeline, {
    sampleRate,
    maxDurationSec: targetDurationSec,
    tailSec: 0.9,
    seed: effectiveSeed,
    signal: req.signal,
    onProgress: (f) => req.onProgress?.({ fraction: 0.25 + f * 0.5, stage: 'Rendering PCM audio' }),
  });

  if (rendered.cancelled || req.signal?.aborted) {
    throw new Error('Render cancelled.');
  }

  req.onProgress?.({ fraction: 0.8, stage: 'Measuring audio & waveform' });
  const quality = evaluateAudioQuality(rendered.left, rendered.right, sampleRate, {
    maxTruePeakDbtp: -0.5,
  });
  if (quality.nonFiniteSamples > 0 || quality.metering.clippingSamples > 0) {
    throw new Error(`Audio render failed technical check: ${quality.failures.join(' ')}`);
  }

  const waveformPeaks = computeWaveformPeaks(rendered.left, rendered.right, 160);
  const wavBytes = encodeWavPcm(rendered.left, rendered.right, { sampleRate, bitDepth });
  const checksum = computeAssetChecksum(wavBytes);

  const asset: ComparisonAudioAsset = {
    id: `asset-${checksum}`,
    candidateId: blobKey,
    format: 'wav',
    sampleRate,
    channels: 2,
    bitDepth,
    durationSeconds: Number(rendered.durationSec.toFixed(3)),
    audioBlobKey: blobKey,
    checksum,
    waveformPeaks,
    integratedLoudness: quality.integratedLufs,
    truePeak: quality.metering.truePeakDbfs,
    createdAt: new Date().toISOString(),
  };

  const validation = validateAudioAsset(asset, wavBytes);
  if (!validation.valid) {
    throw new Error(`Invalid rendered asset: ${validation.errors.join(' ')}`);
  }

  req.onProgress?.({ fraction: 0.92, stage: 'Saving audio asset' });
  await store.put(asset, wavBytes);
  req.onProgress?.({ fraction: 1, stage: 'Audio ready' });

  return {
    asset,
    wavBytes,
    left: rendered.left,
    right: rendered.right,
    bpm: song.timeline.bpm,
    totalBars: song.arrangement.totalBars,
    excerptBars,
    sectionNames,
    cached: false,
  };
}
