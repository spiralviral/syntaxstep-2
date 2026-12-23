import { computeLoudnessMatchPlan, type LoudnessMatchPlan } from '../audio/LoudnessMatcher';
import type { CandidateSlot, ComparisonReviewMode } from '../audio/types';
import { audioOwnership } from './AudioOwnership';
import { PreviewTransportStateMachine, type PreviewTransportState } from './PreviewTransport';

export interface ComparisonPlaybackSnapshot extends PreviewTransportState {
  reviewMode: ComparisonReviewMode;
  volume: number;
  meterRms: number;
  meterPeak: number;
  matchPlan: LoudnessMatchPlan;
  hasA: boolean;
  hasB: boolean;
}

export interface DecodedSlotBuffer {
  audioBuffer: AudioBuffer;
  durationSec: number;
  lufs?: number;
  truePeak?: number;
}

/**
 * Shared single-source A/B comparison playback engine.
 * Guarantees only one `AudioBufferSourceNode` is active at any time so A and B
 * can never overlap, supports exact position-matched A/B switching, click/drag
 * scrubbing, bounded looping, loudness matching, user volume, and output metering.
 */
export class ComparisonPlayback {
  private ctx: AudioContext | null = null;
  private matchGainNode: GainNode | null = null;
  private userGainNode: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private timeBuf: Float32Array<ArrayBuffer> | null = null;

  private buffers: Record<CandidateSlot, DecodedSlotBuffer | null> = { A: null, B: null };
  private transport = new PreviewTransportStateMachine(16);
  private reviewMode: ComparisonReviewMode = 'composition';
  private volume = 0.85;
  private playStartedAtCtxTime = 0;
  private playOffsetSec = 0;
  private rafId: ReturnType<typeof setInterval> | null = null;
  private lastSampledSec = 0;
  private meterRms = 0;
  private meterPeak = 0;
  private listeners = new Set<(snap: ComparisonPlaybackSnapshot) => void>();
  private segmentListeners = new Set<(slot: CandidateSlot, startSec: number, endSec: number, completed: boolean) => void>();

  public subscribe(listener: (snap: ComparisonPlaybackSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  public onHeardSegment(listener: (slot: CandidateSlot, startSec: number, endSec: number, completed: boolean) => void): () => void {
    this.segmentListeners.add(listener);
    return () => this.segmentListeners.delete(listener);
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const matchGain = ctx.createGain();
    const userGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    userGain.gain.value = this.volume;

    matchGain.connect(userGain);
    userGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.matchGainNode = matchGain;
    this.userGainNode = userGain;
    this.analyser = analyser;
    this.timeBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    return ctx;
  }

  public async loadSlotWav(
    slot: CandidateSlot,
    wavBytes: Uint8Array,
    meta?: { lufs?: number; truePeak?: number }
  ): Promise<void> {
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const arrayBuf = wavBytes.buffer.slice(
      wavBytes.byteOffset,
      wavBytes.byteOffset + wavBytes.byteLength
    ) as ArrayBuffer;
    const decoded = await ctx.decodeAudioData(arrayBuf);
    this.buffers[slot] = {
      audioBuffer: decoded,
      durationSec: decoded.duration,
      lufs: meta?.lufs,
      truePeak: meta?.truePeak,
    };
    if (this.transport.getState().activeSlot === slot) {
      this.transport.setDuration(decoded.duration);
    }
    this.syncMatchGain();
    this.emit();
  }

  public clearSlot(slot: CandidateSlot): void {
    if (this.transport.getState().activeSlot === slot) {
      this.stop();
    }
    this.buffers[slot] = null;
    this.emit();
  }

  public getMatchPlan(): LoudnessMatchPlan {
    return computeLoudnessMatchPlan({
      mode: this.reviewMode,
      lufsA: this.buffers.A?.lufs,
      lufsB: this.buffers.B?.lufs,
      truePeakA: this.buffers.A?.truePeak,
      truePeakB: this.buffers.B?.truePeak,
    });
  }

  private syncMatchGain(): void {
    if (!this.ctx || !this.matchGainNode) return;
    const plan = this.getMatchPlan();
    const slot = this.transport.getState().activeSlot;
    const target = slot === 'A' ? plan.linearA : plan.linearB;
    this.matchGainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
  }

  public setReviewMode(mode: ComparisonReviewMode): void {
    this.reviewMode = mode;
    this.syncMatchGain();
    this.emit();
  }

  public setVolume(volume01: number): void {
    this.volume = Math.max(0, Math.min(1, volume01));
    if (this.ctx && this.userGainNode) {
      this.userGainNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
    this.emit();
  }

  public setLoop(loop: boolean): void {
    this.transport.setLoop(loop);
    if (this.activeSource) {
      this.activeSource.loop = loop;
    }
    this.emit();
  }

  public play(slot: CandidateSlot, startSec?: number): void {
    const entry = this.buffers[slot];
    if (!entry) return;
    audioOwnership.claim('comparison');
    this.stopSourceNode();

    this.transport.setDuration(entry.durationSec);
    const st = this.transport.play(slot, startSec);
    this.startSourceNode(entry, st.positionSec, st.loop);
    this.emit();
  }

  public pause(): void {
    this.captureElapsed();
    this.stopSourceNode();
    this.transport.pause();
    audioOwnership.release('comparison');
    this.meterRms = 0;
    this.meterPeak = 0;
    this.emit();
  }

  public resume(): void {
    const st = this.transport.getState();
    const entry = this.buffers[st.activeSlot];
    if (!entry) return;
    audioOwnership.claim('comparison');
    this.stopSourceNode();
    const next = this.transport.resume();
    this.startSourceNode(entry, next.positionSec, next.loop);
    this.emit();
  }

  public stop(): void {
    this.captureElapsed();
    this.stopSourceNode();
    this.transport.stop();
    audioOwnership.release('comparison');
    this.meterRms = 0;
    this.meterPeak = 0;
    this.emit();
  }

  public restart(slot?: CandidateSlot): void {
    const targetSlot = slot ?? this.transport.getState().activeSlot;
    this.play(targetSlot, 0);
  }

  public seek(positionSec: number): void {
    const st = this.transport.getState();
    const entry = this.buffers[st.activeSlot];
    if (!entry) return;
    const clamped = Math.max(0, Math.min(entry.durationSec, positionSec));
    this.transport.seek(clamped);
    this.lastSampledSec = clamped;
    if (st.status === 'playing') {
      this.stopSourceNode();
      this.startSourceNode(entry, clamped, st.loop);
    }
    this.emit();
  }

  /** Instant, zero-overlap switch to the opposite candidate at the equivalent musical position. */
  public switchSlot(nextSlot: CandidateSlot): void {
    const entry = this.buffers[nextSlot];
    if (!entry) return;
    this.captureElapsed();
    const wasPlaying = this.transport.getState().status === 'playing';
    this.stopSourceNode();
    const switched = this.transport.switchSlot(nextSlot, entry.durationSec);
    this.lastSampledSec = switched.positionSec;
    if (wasPlaying) {
      audioOwnership.claim('comparison');
      this.startSourceNode(entry, switched.positionSec, switched.loop);
    }
    this.emit();
  }

  private startSourceNode(entry: DecodedSlotBuffer, offsetSec: number, loop: boolean): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.matchGainNode) return;
    this.syncMatchGain();

    const src = ctx.createBufferSource();
    src.buffer = entry.audioBuffer;
    src.loop = loop;
    src.loopStart = 0;
    src.loopEnd = entry.durationSec;
    src.connect(this.matchGainNode);

    const safeOffset = Math.max(0, Math.min(entry.durationSec - 0.005, offsetSec));
    src.start(0, safeOffset);

    this.activeSource = src;
    this.playStartedAtCtxTime = ctx.currentTime;
    this.playOffsetSec = safeOffset;
    this.lastSampledSec = safeOffset;

    if (this.rafId === null) {
      this.rafId = setInterval(() => this.poll(), 40);
    }
  }

  private stopSourceNode(): void {
    if (this.rafId !== null) {
      clearInterval(this.rafId);
      this.rafId = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // noop
      }
      this.activeSource = null;
    }
  }

  private captureElapsed(): void {
    if (!this.ctx || !this.activeSource) return;
    const st = this.transport.getState();
    const elapsed = Math.max(0, this.ctx.currentTime - this.playStartedAtCtxTime);
    const rawPos = this.playOffsetSec + elapsed;
    if (st.loop && st.durationSec > 0) {
      const wrapped = rawPos % st.durationSec;
      this.notifySegment(st.activeSlot, this.lastSampledSec, wrapped, wrapped < this.lastSampledSec);
      this.transport.seek(wrapped);
      this.lastSampledSec = wrapped;
    } else {
      const clamped = Math.min(st.durationSec, rawPos);
      this.notifySegment(st.activeSlot, this.lastSampledSec, clamped, clamped >= st.durationSec - 0.08);
      this.transport.seek(clamped);
      this.lastSampledSec = clamped;
    }
  }

  private poll(): void {
    if (!this.ctx || !this.activeSource) return;
    const st = this.transport.getState();
    if (st.status !== 'playing') return;

    const elapsed = Math.max(0, this.ctx.currentTime - this.playStartedAtCtxTime);
    const rawPos = this.playOffsetSec + elapsed;
    const prev = this.lastSampledSec;

    if (st.loop && st.durationSec > 0) {
      const wrapped = rawPos % st.durationSec;
      if (wrapped < prev) {
        this.notifySegment(st.activeSlot, prev, st.durationSec, true);
        this.notifySegment(st.activeSlot, 0, wrapped, false);
      } else {
        this.notifySegment(st.activeSlot, prev, wrapped, false);
      }
      this.transport.seek(wrapped);
      this.lastSampledSec = wrapped;
    } else if (rawPos >= st.durationSec) {
      this.notifySegment(st.activeSlot, prev, st.durationSec, true);
      this.stopSourceNode();
      this.transport.seek(st.durationSec);
      this.transport.tick(0.01);
      audioOwnership.release('comparison');
      this.meterRms = 0;
      this.meterPeak = 0;
      this.emit();
      return;
    } else {
      this.notifySegment(st.activeSlot, prev, rawPos, false);
      this.transport.seek(rawPos);
      this.lastSampledSec = rawPos;
    }

    this.sampleMeter();
    this.emit();
  }

  private notifySegment(slot: CandidateSlot, startSec: number, endSec: number, completed: boolean): void {
    if (endSec < startSec && !completed) return;
    for (const cb of this.segmentListeners) {
      cb(slot, startSec, endSec, completed);
    }
  }

  private sampleMeter(): void {
    if (!this.analyser || !this.timeBuf) {
      this.meterRms = 0;
      this.meterPeak = 0;
      return;
    }
    this.analyser.getFloatTimeDomainData(this.timeBuf);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < this.timeBuf.length; i++) {
      const v = this.timeBuf[i];
      sum += v * v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    this.meterRms = Math.min(1, Math.sqrt(sum / Math.max(1, this.timeBuf.length)) * 1.8);
    this.meterPeak = Math.min(1, peak);
  }

  public getSnapshot(): ComparisonPlaybackSnapshot {
    return {
      ...this.transport.getState(),
      reviewMode: this.reviewMode,
      volume: this.volume,
      meterRms: this.meterRms,
      meterPeak: this.meterPeak,
      matchPlan: this.getMatchPlan(),
      hasA: this.buffers.A !== null,
      hasB: this.buffers.B !== null,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public dispose(): void {
    this.stop();
    this.buffers.A = null;
    this.buffers.B = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.matchGainNode = null;
      this.userGainNode = null;
      this.analyser = null;
      this.timeBuf = null;
    }
    this.listeners.clear();
    this.segmentListeners.clear();
  }
}
