import type { SyntaxstepAudioEngine } from './engine';
import type { FullSongBundle } from '../composer/arrangement';
import { PPQ } from '../composer/types';
import type { OfflineRenderResult } from './render/offlineRenderer';
import type { TrackBeatState } from '../types';
import type { CompiledArrangementTimeline } from '../composer/arrangement/types';

export interface CompositionSectionInfo {
  id: string;
  name: string;
  role: string;
  startBar: number;
  bars: number;
  energy: number;
}

export interface CompositionPlayerInfo {
  genreId: string;
  seed: string;
  bpm: number;
  beatsPerBar: number;
  secondsPerBar: number;
  totalBars: number;
  durationSec: number;
  sections: CompositionSectionInfo[];
}

export function createCompositionBeatState(
  timeline: CompiledArrangementTimeline,
  positionSec: number
): TrackBeatState {
  const safeTime = Math.max(0, Math.min(timeline.totalDurationSec, positionSec));
  const ticksPerSecond = (PPQ * timeline.bpm) / 60;
  const tick = Math.min(timeline.totalTicks, safeTime * ticksPerSecond);
  const ticksPerBeat = timeline.barTicks / Math.max(1, timeline.meter.beatsPerBar);
  const beatIndex = Math.max(0, Math.floor(tick / ticksPerBeat));
  const barOffset = tick % timeline.barTicks;
  const beatInBar = Math.min(
    timeline.meter.beatsPerBar,
    Math.floor(barOffset / ticksPerBeat) + 1
  );
  const beatPhase = (tick % ticksPerBeat) / ticksPerBeat;
  const barNumber = Math.min(
    timeline.totalBars,
    Math.floor(tick / timeline.barTicks) + 1
  );
  const section = timeline.sections.find(
    (item) => barNumber - 1 >= item.startBar && barNumber - 1 < item.startBar + item.bars
  ) ?? timeline.sections[timeline.sections.length - 1] ?? null;

  return {
    currentTime: safeTime,
    durationSec: timeline.totalDurationSec,
    beatIndex,
    barNumber: Math.max(1, barNumber),
    beatInBar,
    beatsPerBar: timeline.meter.beatsPerBar,
    beatPhase,
    isDownbeat: beatInBar === 1 && beatPhase < 0.12,
    isDropActive: Boolean(section && (section.role === 'climax' || section.energy >= 0.84)),
    effectiveBpm: timeline.bpm,
  };
}

/**
 * Plays a rendered FullSongBundle through the studio audio engine's shared
 * limiter, analyser and recording destination. The composition remains a
 * deterministic compiled timeline; this class only owns its audio transport.
 */
export class CompositionAudioPlayer {
  private readonly audioEngine: SyntaxstepAudioEngine;
  private song: FullSongBundle | null = null;
  private buffer: AudioBuffer | null = null;
  private gainNode: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private isPlaying = false;
  private startedAtCtxTime = 0;
  private startOffsetSec = 0;
  private pausedOffsetSec = 0;
  private loopEnabled = false;
  private lastBeatIndex = -1;
  private lastProcessedTick = -1;
  private eventCursor = 0;
  private onEnded?: () => void;

  constructor(audioEngine: SyntaxstepAudioEngine) {
    this.audioEngine = audioEngine;
  }

  public setOnEnded(callback?: () => void): void {
    this.onEnded = callback;
  }

  public hasComposition(): boolean {
    return Boolean(this.song && this.buffer);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getInfo(): CompositionPlayerInfo | null {
    if (!this.song || !this.buffer) return null;
    return {
      genreId: this.song.timeline.genreId,
      seed: this.song.arrangement.seed,
      bpm: this.song.timeline.bpm,
      beatsPerBar: this.song.timeline.meter.beatsPerBar,
      secondsPerBar: (60 / this.song.timeline.bpm) * this.song.timeline.meter.beatsPerBar,
      totalBars: this.song.timeline.totalBars,
      durationSec: this.song.timeline.totalDurationSec,
      sections: this.song.timeline.sections.map((section) => ({
        id: section.id,
        name: section.name,
        role: section.role,
        startBar: section.startBar,
        bars: section.bars,
        energy: section.energy,
      })),
    };
  }

  public getTimeline(): CompiledArrangementTimeline | null {
    return this.song?.timeline ?? null;
  }

  public getDurationSec(): number {
    return this.buffer?.duration ?? 0;
  }

  public getCurrentTime(): number {
    if (!this.buffer) return 0;
    if (!this.isPlaying) return this.pausedOffsetSec;
    const { ctx } = this.audioEngine.getTrackRouting();
    const raw = this.startOffsetSec + Math.max(0, ctx.currentTime - this.startedAtCtxTime);
    if (this.loopEnabled) {
      const loopEnd = Math.max(0.01, this.getLoopEndSec());
      return raw % loopEnd;
    }
    return Math.min(this.buffer.duration, raw);
  }

  public load(song: FullSongBundle, rendered: OfflineRenderResult, masterGain = 0.65): void {
    if (rendered.cancelled) throw new Error('Composition render was cancelled.');
    if (rendered.left.length === 0 || rendered.right.length === 0) {
      throw new Error('Composition render returned an empty audio buffer.');
    }

    this.stop();
    const { ctx, dest } = this.audioEngine.getTrackRouting();
    const buffer = ctx.createBuffer(2, rendered.left.length, rendered.sampleRate);
    buffer.getChannelData(0).set(rendered.left);
    buffer.getChannelData(1).set(rendered.right);

    if (!this.gainNode) {
      this.gainNode = ctx.createGain();
      this.gainNode.connect(dest);
    }
    this.gainNode.gain.setTargetAtTime(
      Math.max(0, Math.min(1.5, masterGain)),
      ctx.currentTime,
      0.02
    );
    this.buffer = buffer;
    this.song = song;
    this.pausedOffsetSec = 0;
    this.resetReactiveCursors(0);
  }

  public setMasterGain(gain: number): void {
    if (!this.gainNode) return;
    const { ctx } = this.audioEngine.getTrackRouting();
    this.gainNode.gain.setTargetAtTime(Math.max(0, Math.min(1.5, gain)), ctx.currentTime, 0.02);
  }

  public setLoop(enabled: boolean): void {
    this.loopEnabled = enabled;
    if (this.source) {
      this.source.loop = enabled;
      this.source.loopStart = 0;
      this.source.loopEnd = this.getLoopEndSec();
    }
  }

  public play(fromSec?: number): void {
    if (!this.buffer || !this.song) return;
    this.stopSourceNode();
    const { ctx } = this.audioEngine.getTrackRouting();
    if (ctx.state === 'suspended') void ctx.resume();

    const duration = this.buffer.duration;
    let offset = fromSec ?? this.pausedOffsetSec;
    if (this.loopEnabled) {
      offset = offset % Math.max(0.01, this.getLoopEndSec());
    } else if (offset < 0 || offset >= duration - 0.02) {
      offset = 0;
    }
    if (!this.gainNode) {
      const routing = this.audioEngine.getTrackRouting();
      this.gainNode = routing.ctx.createGain();
      this.gainNode.connect(routing.dest);
    }

    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = this.loopEnabled;
    source.loopStart = 0;
    source.loopEnd = this.getLoopEndSec();
    source.connect(this.gainNode);
    source.onended = () => {
      if (this.source !== source || this.loopEnabled) return;
      this.source = null;
      this.isPlaying = false;
      this.pausedOffsetSec = 0;
      this.audioEngine.setTrackPlaying(false);
      this.onEnded?.();
    };

    source.start(0, Math.max(0, Math.min(duration - 0.005, offset)));
    this.source = source;
    this.startedAtCtxTime = ctx.currentTime;
    this.startOffsetSec = offset;
    this.pausedOffsetSec = offset;
    this.isPlaying = true;
    this.audioEngine.setTrackPlaying(true);
    this.resetReactiveCursors(offset);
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
    this.audioEngine.setTrackPlaying(false);
    this.resetReactiveCursors(0);
  }

  public seek(positionSec: number): void {
    if (!this.buffer) return;
    const maxPosition = this.loopEnabled ? this.getLoopEndSec() : this.buffer.duration;
    const clamped = Math.max(0, Math.min(maxPosition, positionSec));
    this.pausedOffsetSec = clamped >= maxPosition ? 0 : clamped;
    if (this.isPlaying) this.play(this.pausedOffsetSec);
    else this.resetReactiveCursors(this.pausedOffsetSec);
  }

  /** Supplies beat/section timing and note-trigger pulses to the studio visual engine. */
  public syncReactivePulses(_nowMs?: number): TrackBeatState | null {
    if (!this.song || !this.buffer) return null;
    const positionSec = this.getCurrentTime();
    const timeline = this.song.timeline;
    const state = createCompositionBeatState(timeline, positionSec);
    if (!this.isPlaying) return state;

    const currentTick = Math.min(
      timeline.totalTicks,
      positionSec * (PPQ * timeline.bpm) / 60
    );
    if (currentTick + 1 < this.lastProcessedTick) {
      this.resetReactiveCursors(positionSec);
    }

    if (state.beatIndex !== this.lastBeatIndex) {
      this.lastBeatIndex = state.beatIndex;
      this.audioEngine.injectPulse('sub', state.isDownbeat ? 0.98 : 0.66);
      if (state.isDownbeat) this.audioEngine.injectPulse('byte', 0.42);
    }

    const events = timeline.events;
    while (this.eventCursor < events.length && events[this.eventCursor].startTick <= currentTick) {
      const event = events[this.eventCursor];
      if (event.startTick > this.lastProcessedTick) {
        this.audioEngine.injectPulse(event.channel, Math.max(0.12, Math.min(1, event.velocity)));
      }
      this.eventCursor += 1;
    }
    this.lastProcessedTick = currentTick;
    return state;
  }

  private getLoopEndSec(): number {
    return this.song?.timeline.totalDurationSec ?? this.buffer?.duration ?? 0;
  }

  private resetReactiveCursors(positionSec: number): void {
    if (!this.song) {
      this.lastBeatIndex = -1;
      this.lastProcessedTick = -1;
      this.eventCursor = 0;
      return;
    }
    const timeline = this.song.timeline;
    const tick = Math.min(
      timeline.totalTicks,
      Math.max(0, positionSec) * (PPQ * timeline.bpm) / 60
    );
    this.lastBeatIndex = Math.floor(
      tick / (timeline.barTicks / Math.max(1, timeline.meter.beatsPerBar))
    );
    this.lastProcessedTick = tick;
    this.eventCursor = 0;
    while (
      this.eventCursor < timeline.events.length &&
      timeline.events[this.eventCursor].startTick <= tick
    ) {
      this.eventCursor += 1;
    }
  }

  private stopSourceNode(): void {
    if (!this.source) return;
    const source = this.source;
    this.source = null;
    source.onended = null;
    try {
      source.stop();
      source.disconnect();
    } catch {
      // Source may already have ended.
    }
  }

  public dispose(): void {
    this.stop();
    try {
      this.gainNode?.disconnect();
    } catch {
      // no-op
    }
    this.gainNode = null;
    this.buffer = null;
    this.song = null;
    this.onEnded = undefined;
  }
}
