import { TrackAnalysis, TrackBeatState, TrackReactiveSettings } from '../types';
import {
  EffectiveBeatGrid,
  buildEffectiveBeatGrid,
  getTrackBeatPosition,
  getTempoAtTime,
} from './beatTimeline';
import { SyntaxstepAudioEngine } from './engine';
import { analyzeAudioBuffer } from './trackAnalyzer';
import { buildMusicalChoreography, getMusicalChoreographyAt, type MusicalChoreographyTimeline } from './musicalChoreography';
import { calculateTrackBandPulseDrives } from './trackBandPulses';
import { createDropBuildTimeline, getDropBuildValue, type DropBuildWindow } from './dropBuild';

export interface ReactiveAudioPlayer {
  getIsPlaying(): boolean;
  getCurrentTime?(): number;
  syncReactivePulses(nowMs?: number): TrackBeatState | null;
}

export const DEFAULT_TRACK_SETTINGS: TrackReactiveSettings = {
  gain: 0.95,
  sensitivity: 1.15,
  loopEnabled: true,
  bpmMultiplier: 1,
  tempoMode: 'flat',
  flatBpm: 120,
  manualFlatTempo: false,
};

function makeAbortError(): Error {
  const err = new Error('Track load cancelled.');
  err.name = 'AbortError';
  return err;
}

/**
 * Playback & real-time beat/onset/drop pulse bridge for uploaded audio files.
 * Routes decoded audio straight through SyntaxstepAudioEngine's master limiter,
 * stereo L/R analysers, and video export recordDest stream.
 */
export class SyntaxstepTrackPlayer {
  private audioEngine: SyntaxstepAudioEngine;
  private buffer: AudioBuffer | null = null;
  private analysis: TrackAnalysis | null = null;
  private timeline: EffectiveBeatGrid | null = null;
  private choreography: MusicalChoreographyTimeline | null = null;
  private settings: TrackReactiveSettings = { ...DEFAULT_TRACK_SETTINGS };

  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;

  private isPlaying = false;
  private startedAtCtxTime = 0;
  private startOffsetSec = 0;
  private pausedOffsetSec = 0;

  private lastBeatIdx = -1;
  private lastOnsetIdx = -1;
  private lastDropIdx = -1;
  private dropTimes: number[] = [];
  private dropBuildWindows: DropBuildWindow[] = [];
  private lastFrameIdx = -1;
  private dropFlashTimer = 0;
  private lastSyncNowMs = 0;

  private onEnded?: () => void;

  constructor(audioEngine: SyntaxstepAudioEngine) {
    this.audioEngine = audioEngine;
  }

  public setOnEnded(cb?: () => void): void {
    this.onEnded = cb;
  }

  public getAnalysis(): TrackAnalysis | null {
    return this.analysis;
  }

  private rebuildChoreography(): void {
    this.choreography = this.analysis && this.timeline
      ? buildMusicalChoreography(this.analysis, this.timeline)
      : null;
    this.rebuildDropTimeline();
  }

  private rebuildDropTimeline(): void {
    const analysis = this.analysis;
    if (!analysis) {
      this.dropTimes = [];
      this.dropBuildWindows = [];
      return;
    }

    const dropTimeline = createDropBuildTimeline(analysis.drops, analysis.downbeats);
    this.dropBuildWindows = dropTimeline.windows;
    const hasDownbeats = analysis.downbeats.some((time) => Number.isFinite(time));
    this.dropTimes = hasDownbeats
      ? dropTimeline.snappedDropTimes
      : analysis.drops.filter((time) => Number.isFinite(time)).sort((a, b) => a - b);
  }

  public updateTempoMap(tempoMap: TrackAnalysis['tempoMap']): void {
    if (!this.analysis) return;
    this.analysis = { ...this.analysis, tempoMap: tempoMap.map((point) => ({ ...point })) };
    this.timeline = buildEffectiveBeatGrid(
      this.analysis,
      this.settings.bpmMultiplier,
      this.settings.beatsPerBar,
      this.settings.tempoMode ?? 'flat',
      this.settings.flatBpm,
      this.settings.manualFlatTempo
    );
    this.rebuildChoreography();
    this.resetEventCursors(this.getCurrentTime());
  }

  public getTimeline(): EffectiveBeatGrid | null {
    return this.timeline;
  }

  public hasTrack(): boolean {
    return Boolean(this.buffer && this.analysis);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getSettings(): TrackReactiveSettings {
    return this.settings;
  }

  public updateSettings(next: Partial<TrackReactiveSettings>): void {
    const multiplierChanged = next.bpmMultiplier !== undefined && next.bpmMultiplier !== this.settings.bpmMultiplier;
    const meterChanged = Object.prototype.hasOwnProperty.call(next, 'beatsPerBar') && next.beatsPerBar !== this.settings.beatsPerBar;
    const tempoModeChanged = next.tempoMode !== undefined && next.tempoMode !== this.settings.tempoMode;
    const flatBpmChanged = next.flatBpm !== undefined && next.flatBpm !== this.settings.flatBpm;
    const manualFlatChanged = next.manualFlatTempo !== undefined && next.manualFlatTempo !== this.settings.manualFlatTempo;
    this.settings = { ...this.settings, ...next };
    if ((multiplierChanged || meterChanged || tempoModeChanged || flatBpmChanged || manualFlatChanged) && this.analysis) {
      this.timeline = buildEffectiveBeatGrid(this.analysis, this.settings.bpmMultiplier, this.settings.beatsPerBar, this.settings.tempoMode ?? 'flat', this.settings.flatBpm, this.settings.manualFlatTempo);
      this.rebuildChoreography();
      this.resetEventCursors(this.getCurrentTime());
    }
    if (this.gainNode) {
      try {
        const { ctx } = this.audioEngine.getTrackRouting();
        this.gainNode.gain.setTargetAtTime(this.settings.gain, ctx.currentTime, 0.02);
      } catch {
        // ignore if context unavailable
      }
    }
    if (this.source) {
      this.source.loop = this.settings.loopEnabled;
    }
  }

  public async loadFile(
    file: File,
    onProgress?: (pct: number, stage: string) => void,
    signal?: AbortSignal
  ): Promise<TrackAnalysis> {
    if (signal?.aborted) throw makeAbortError();
    onProgress?.(5, 'Reading file');
    const arrayBuffer = await file.arrayBuffer();
    if (signal?.aborted) throw makeAbortError();

    const { ctx } = this.audioEngine.getTrackRouting();
    onProgress?.(12, 'Decoding audio');
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (signal?.aborted) throw makeAbortError();

    const analysis = await analyzeAudioBuffer(decoded, file.name, onProgress, signal);
    if (signal?.aborted) throw makeAbortError();

    this.stop();
    this.buffer = decoded;
    this.analysis = analysis;
    this.timeline = buildEffectiveBeatGrid(analysis, this.settings.bpmMultiplier, this.settings.beatsPerBar, this.settings.tempoMode ?? 'flat', this.settings.flatBpm, this.settings.manualFlatTempo);
    this.rebuildChoreography();
    this.pausedOffsetSec = 0;
    this.resetEventCursors(0);
    return analysis;
  }

  /** Restore already-analyzed project audio without running the analyzer again. */
  public async restoreFile(file: File, analysis: TrackAnalysis, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) throw makeAbortError();
    const arrayBuffer = await file.arrayBuffer();
    const { ctx } = this.audioEngine.getTrackRouting();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (signal?.aborted) throw makeAbortError();
    if (Math.abs(decoded.duration - analysis.durationSec) > 0.25) {
      throw new Error('The embedded audio duration does not match its saved analysis.');
    }

    this.stop();
    this.buffer = decoded;
    this.analysis = analysis;
    this.timeline = buildEffectiveBeatGrid(
      analysis,
      this.settings.bpmMultiplier,
      this.settings.beatsPerBar,
      this.settings.tempoMode ?? 'flat',
      this.settings.flatBpm,
      this.settings.manualFlatTempo
    );
    this.rebuildChoreography();
    this.pausedOffsetSec = 0;
    this.resetEventCursors(0);
  }

  public clear(): void {
    this.stop();
    this.buffer = null;
    this.analysis = null;
    this.timeline = null;
    this.choreography = null;
    this.dropTimes = [];
    this.dropBuildWindows = [];
    this.pausedOffsetSec = 0;
    this.resetEventCursors(0);
  }

  private resetEventCursors(timeSec: number): void {
    this.lastBeatIdx = -1;
    this.lastOnsetIdx = -1;
    this.lastDropIdx = -1;
    this.lastFrameIdx = -1;
    this.dropFlashTimer = 0;
    if (!this.analysis) return;

    const a = this.analysis;
    const beats = this.timeline?.beats ?? a.beats;
    for (let i = 0; i < beats.length; i++) {
      if (beats[i] <= timeSec) this.lastBeatIdx = i;
      else break;
    }
    for (let i = 0; i < a.onsets.length; i++) {
      if (a.onsets[i] <= timeSec) this.lastOnsetIdx = i;
      else break;
    }
    for (let i = 0; i < this.dropTimes.length; i++) {
      if (this.dropTimes[i] <= timeSec) this.lastDropIdx = i;
      else break;
    }
  }

  public play(fromSec?: number): void {
    if (!this.buffer || !this.analysis) return;
    this.stopSourceNode();

    const { ctx, dest } = this.audioEngine.getTrackRouting();
    if (ctx.state === 'suspended') void ctx.resume();

    const duration = this.buffer.duration;
    let offset = fromSec !== undefined ? fromSec : this.pausedOffsetSec;
    if (offset < 0 || offset >= duration - 0.02) offset = 0;

    if (!this.gainNode) {
      this.gainNode = ctx.createGain();
      this.gainNode.connect(dest);
    }
    this.gainNode.gain.setValueAtTime(this.settings.gain, ctx.currentTime);

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = this.settings.loopEnabled;
    src.connect(this.gainNode);
    src.onended = () => {
      if (this.source === src && !this.settings.loopEnabled) {
        this.isPlaying = false;
        this.pausedOffsetSec = 0;
        this.source = null;
        this.audioEngine.setTrackPlaying(false);
        this.onEnded?.();
      }
    };

    src.start(0, offset);
    this.source = src;
    this.startedAtCtxTime = ctx.currentTime;
    this.startOffsetSec = offset;
    this.pausedOffsetSec = offset;
    this.isPlaying = true;
    this.lastSyncNowMs = 0;
    this.audioEngine.setTrackPlaying(true);
    this.resetEventCursors(offset);
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.pausedOffsetSec = this.getCurrentTime();
    this.stopSourceNode();
    this.isPlaying = false;
    this.audioEngine.setTrackPlaying(false);
  }

  public stop(): void {
    this.stopSourceNode();
    this.isPlaying = false;
    this.pausedOffsetSec = 0;
    this.lastSyncNowMs = 0;
    this.resetEventCursors(0);
    this.audioEngine.setTrackPlaying(false);
  }

  public seek(sec: number): void {
    if (!this.buffer) return;
    const clamped = Math.max(0, Math.min(this.buffer.duration - 0.01, sec));
    this.pausedOffsetSec = clamped;
    if (this.isPlaying) {
      this.play(clamped);
    } else {
      this.resetEventCursors(clamped);
    }
  }

  private stopSourceNode(): void {
    if (this.source) {
      try {
        this.source.onended = null;
        this.source.stop();
        this.source.disconnect();
      } catch {
        // noop
      }
      this.source = null;
    }
  }

  public getCurrentTime(): number {
    if (!this.buffer) return 0;
    const dur = this.buffer.duration;
    if (!this.isPlaying) return this.pausedOffsetSec;
    const { ctx } = this.audioEngine.getTrackRouting();
    const raw = this.startOffsetSec + Math.max(0, ctx.currentTime - this.startedAtCtxTime);
    return this.settings.loopEnabled ? raw % Math.max(0.01, dur) : Math.min(dur, raw);
  }

  public getEffectiveBpm(): number {
    if (!this.analysis) return 120;
    if (this.timeline?.effectiveBpm === 0 && !this.settings.manualFlatTempo) return 0;
    const baseBpm = getTempoAtTime(this.timeline?.tempoMap ?? this.analysis.tempoMap, this.getCurrentTime(), this.settings.flatBpm ?? this.analysis.bpm);
    return Number((baseBpm * this.settings.bpmMultiplier).toFixed(1));
  }

  /**
   * Called each animation frame to inject exact beat-grid, onset, drop,
   * and multi-band transient pulses from the single effective beat timeline.
   */
  public syncReactivePulses(nowMs?: number): TrackBeatState | null {
    const a = this.analysis;
    if (!a || !this.buffer) return null;
    if (!this.timeline) {
      this.timeline = buildEffectiveBeatGrid(a, this.settings.bpmMultiplier, this.settings.beatsPerBar, this.settings.tempoMode ?? 'flat', this.settings.flatBpm, this.settings.manualFlatTempo);
    }
    const timeline = this.timeline;
    if (!this.choreography) this.rebuildChoreography();

    const nowSec = this.getCurrentTime();
    const pos = getTrackBeatPosition(timeline, nowSec);

    const frameIdx = Math.min(a.frameLow.length - 1, Math.max(0, Math.floor(nowSec / a.hopSec)));
    if (this.isPlaying && frameIdx + 20 < this.lastFrameIdx) {
      this.resetEventCursors(Math.max(0, nowSec - 0.02));
    }

    if (this.isPlaying) {
      const sens = this.settings.sensitivity;

      // 1) Authoritative effective beat-grid & downbeat pulses (honours 0.5× / 1× / 2×)
      const beatTimes = timeline.beats;
      let curBeat = this.lastBeatIdx;
      while (curBeat + 1 < beatTimes.length && beatTimes[curBeat + 1] <= nowSec) {
        curBeat++;
        const isDown = timeline.isDownbeatAt(curBeat);
        this.audioEngine.injectPulse('sub', (isDown ? 0.98 : 0.78) * sens);
        if (isDown) this.audioEngine.injectPulse('byte', 0.62 * sens);
      }
      this.lastBeatIdx = curBeat;

      // 2) Adaptive-threshold onset/transient pulses
      let curOnset = this.lastOnsetIdx;
      while (curOnset + 1 < a.onsets.length && a.onsets[curOnset + 1] <= nowSec) {
        curOnset++;
        const flux = a.frameFlux[frameIdx] ?? 0.6;
        this.audioEngine.injectPulse('click', Math.min(1, (0.45 + flux * 0.55) * sens));
      }
      this.lastOnsetIdx = curOnset;

      // 3) Drop surges -> explosive flash & bytebeat burst
      let curDrop = this.lastDropIdx;
      while (curDrop + 1 < this.dropTimes.length && this.dropTimes[curDrop + 1] <= nowSec) {
        curDrop++;
        this.dropFlashTimer = 1.6;
        this.audioEngine.injectPulse('sub', 1);
        this.audioEngine.injectPulse('click', 1);
        this.audioEngine.injectPulse('byte', 1);
        this.audioEngine.injectPulse('noise', 0.95);
      }
      this.lastDropIdx = curDrop;

      // 4) Continuous multi-band energy followers (sub/mid/high)
      const low = a.frameLow[frameIdx] ?? 0;
      const mid = a.frameMid[frameIdx] ?? 0;
      const high = a.frameHigh[frameIdx] ?? 0;
      const prevIdx = Math.max(0, frameIdx - 1);
      const dLow = Math.max(0, low - (a.frameLow[prevIdx] ?? 0));
      const dMid = Math.max(0, mid - (a.frameMid[prevIdx] ?? 0));
      const dHigh = Math.max(0, high - (a.frameHigh[prevIdx] ?? 0));

      const flux = a.frameFlux[frameIdx] ?? 0;
      // Feed continuous band energy as well as rising edges. The previous
      // threshold-only path missed sustained notes and quieter spectral layers.
      const drives = calculateTrackBandPulseDrives({
        low, mid, high, lowRise: dLow, midRise: dMid, highRise: dHigh, flux, sensitivity: sens,
      });
      if (drives.sub > 0) this.audioEngine.injectPulse('sub', drives.sub);
      if (drives.tone > 0) this.audioEngine.injectPulse('tone', drives.tone);
      if (drives.grain > 0) this.audioEngine.injectPulse('grain', drives.grain);
      if (drives.noise > 0) this.audioEngine.injectPulse('noise', drives.noise);
      if (flux > 0.035) {
        const changeDrive = Math.min(1, (Math.sqrt(flux) * 0.52 + flux * 1.35) * sens);
        this.audioEngine.injectPulse('click', changeDrive);
        this.audioEngine.injectPulse('byte', Math.min(1, changeDrive * 0.78));
      }

      this.lastFrameIdx = frameIdx;
    }

    const clockMs = nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0);
    const dtSec = this.lastSyncNowMs > 0 ? Math.min(0.1, Math.max(0, (clockMs - this.lastSyncNowMs) / 1000)) : 1 / 60;
    this.lastSyncNowMs = clockMs;
    if (this.dropFlashTimer > 0) this.dropFlashTimer = Math.max(0, this.dropFlashTimer - dtSec);

    return {
      currentTime: nowSec,
      durationSec: a.durationSec,
      beatIndex: Math.max(0, pos.beatIndex),
      barNumber: Math.max(1, pos.barNumber),
      beatInBar: pos.beatInBar,
      beatsPerBar: pos.beatsPerBar,
      beatPhase: pos.beatPhase,
      isDownbeat: pos.isDownbeat,
      isDropActive: this.dropFlashTimer > 0.1,
      build: getDropBuildValue(nowSec, this.dropBuildWindows),
      effectiveBpm: pos.effectiveBpm,
      choreography: this.choreography ? getMusicalChoreographyAt(this.choreography, nowSec) : undefined,
    };
  }

  public dispose(): void {
    this.stop();
    try {
      this.gainNode?.disconnect();
    } catch {
      // noop
    }
    this.gainNode = null;
  }
}
