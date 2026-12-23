import type { CandidateSlot, PreviewPlaybackMode } from '../audio/types';

export interface BoundedPlaybackSpec {
  mode: PreviewPlaybackMode;
  bpm: number;
  beatsPerBar?: number;
  excerptBars?: number;
  totalBars?: number;
  sectionBars?: number;
  tailSec?: number;
}

/**
 * Computes exact bounded duration (seconds) for an excerpt, section, or full
 * arrangement: T = bars * beatsPerBar * (60 / BPM).
 */
export function computeBoundedDurationSec(spec: BoundedPlaybackSpec): number {
  const bpm = Math.max(40, Math.min(240, spec.bpm || 120));
  const beatsPerBar = spec.beatsPerBar ?? 4;
  const bars =
    spec.mode === 'excerpt-8bar'
      ? Math.max(1, spec.excerptBars ?? 8)
      : spec.mode === 'section'
      ? Math.max(1, spec.sectionBars ?? 4)
      : Math.max(1, spec.totalBars ?? 16);
  const bodySec = bars * beatsPerBar * (60 / bpm);
  return Number(bodySec.toFixed(4));
}

export function barToSeconds(barIndex: number, bpm: number, beatsPerBar = 4): number {
  const safeBpm = Math.max(40, Math.min(240, bpm || 120));
  return Math.max(0, barIndex) * beatsPerBar * (60 / safeBpm);
}

export function secondsToBar(seconds: number, bpm: number, beatsPerBar = 4): number {
  const safeBpm = Math.max(40, Math.min(240, bpm || 120));
  const secPerBar = beatsPerBar * (60 / safeBpm);
  return Math.max(0, seconds) / secPerBar;
}

export function formatPlaybackTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export interface PreviewTransportState {
  activeSlot: CandidateSlot;
  status: 'stopped' | 'playing' | 'paused' | 'ended';
  positionSec: number;
  durationSec: number;
  loop: boolean;
}

/**
 * Pure state machine governing A/B preview transport transitions so tests and
 * live playback share identical rules (single active slot, no overlap, safe seek).
 */
export class PreviewTransportStateMachine {
  private state: PreviewTransportState;

  constructor(durationSec = 16) {
    this.state = {
      activeSlot: 'A',
      status: 'stopped',
      positionSec: 0,
      durationSec: Math.max(0.1, durationSec),
      loop: false,
    };
  }

  public getState(): PreviewTransportState {
    return { ...this.state };
  }

  public setDuration(durationSec: number): void {
    this.state.durationSec = Math.max(0.1, durationSec);
    if (this.state.positionSec > this.state.durationSec) {
      this.state.positionSec = this.state.durationSec;
    }
  }

  public setLoop(loop: boolean): void {
    this.state.loop = loop;
  }

  public play(slot: CandidateSlot, startSec?: number): PreviewTransportState {
    if (slot !== this.state.activeSlot) {
      this.state.activeSlot = slot;
    }
    if (typeof startSec === 'number') {
      this.state.positionSec = Math.max(0, Math.min(this.state.durationSec, startSec));
    } else if (this.state.status === 'ended' || this.state.positionSec >= this.state.durationSec) {
      this.state.positionSec = 0;
    }
    this.state.status = 'playing';
    return this.getState();
  }

  public pause(): PreviewTransportState {
    if (this.state.status === 'playing') {
      this.state.status = 'paused';
    }
    return this.getState();
  }

  public resume(): PreviewTransportState {
    if (this.state.status === 'paused' || this.state.status === 'stopped') {
      this.state.status = 'playing';
    } else if (this.state.status === 'ended') {
      this.state.positionSec = 0;
      this.state.status = 'playing';
    }
    return this.getState();
  }

  public stop(): PreviewTransportState {
    this.state.status = 'stopped';
    this.state.positionSec = 0;
    return this.getState();
  }

  public restart(slot?: CandidateSlot): PreviewTransportState {
    if (slot) this.state.activeSlot = slot;
    this.state.positionSec = 0;
    this.state.status = 'playing';
    return this.getState();
  }

  public seek(positionSec: number): PreviewTransportState {
    this.state.positionSec = Math.max(0, Math.min(this.state.durationSec, positionSec));
    if (this.state.status === 'ended' && this.state.positionSec < this.state.durationSec) {
      this.state.status = 'paused';
    }
    return this.getState();
  }

  /** Switches candidate at the equivalent musical position without overlap. */
  public switchSlot(nextSlot: CandidateSlot, nextDurationSec?: number): PreviewTransportState {
    const prevDuration = Math.max(0.1, this.state.durationSec);
    const ratio = this.state.positionSec / prevDuration;
    this.state.activeSlot = nextSlot;
    if (typeof nextDurationSec === 'number') {
      this.state.durationSec = Math.max(0.1, nextDurationSec);
    }
    this.state.positionSec = Math.max(0, Math.min(this.state.durationSec, ratio * this.state.durationSec));
    return this.getState();
  }

  /** Advances monotonic playhead; returns true if the excerpt ended naturally. */
  public tick(deltaSec: number): { ended: boolean; looped: boolean } {
    if (this.state.status !== 'playing' || deltaSec <= 0) {
      return { ended: false, looped: false };
    }
    this.state.positionSec += deltaSec;
    if (this.state.positionSec >= this.state.durationSec) {
      if (this.state.loop) {
        this.state.positionSec = this.state.positionSec % this.state.durationSec;
        return { ended: false, looped: true };
      }
      this.state.positionSec = this.state.durationSec;
      this.state.status = 'ended';
      return { ended: true, looped: false };
    }
    return { ended: false, looped: false };
  }
}
