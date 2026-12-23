import { SyntaxstepAudioEngine } from '../../audio/engine';
import { clonePatch } from '../../data/presets';
import type { StudioPatch } from '../../types';
import { audioOwnership } from './AudioOwnership';
import { computeBoundedDurationSec } from './PreviewTransport';

export interface SeedPreviewOptions {
  excerptBars?: number;
  loop?: boolean;
  tailGraceSec?: number;
  onProgress?: (positionSec: number, durationSec: number) => void;
  onEnded?: () => void;
}

/**
 * Isolated live seed-preview engine that owns its own `SyntaxstepAudioEngine`
 * instance so benchmark playback never touches or mutates the user's working
 * studio patch or transport.
 */
export class SeedPreviewController {
  private engine: SyntaxstepAudioEngine | null = null;
  private activePatch: StudioPatch | null = null;
  private status: 'stopped' | 'playing' | 'paused' | 'ended' = 'stopped';
  private positionSec = 0;
  private durationSec = 16;
  private tailGraceSec = 0.85;
  private loop = false;
  private lastTickMs = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private tailTimerId: ReturnType<typeof setTimeout> | null = null;
  private onProgress?: (positionSec: number, durationSec: number) => void;
  private onEnded?: () => void;

  public loadSnapshot(patch: StudioPatch, opts?: SeedPreviewOptions): void {
    this.stop();
    // Immutable deep clone with live Turing mutation strictly disabled.
    const snapshot = clonePatch(patch);
    snapshot.synth.fx.turingMutation = 0;
    snapshot.arrangement = [];
    this.activePatch = snapshot;
    this.loop = Boolean(opts?.loop);
    this.tailGraceSec = opts?.tailGraceSec ?? 0.85;
    this.onProgress = opts?.onProgress;
    this.onEnded = opts?.onEnded;
    this.durationSec = computeBoundedDurationSec({
      mode: 'excerpt-8bar',
      bpm: snapshot.bpm,
      excerptBars: opts?.excerptBars ?? 8,
    });
    this.positionSec = 0;

    if (typeof window !== 'undefined') {
      if (!this.engine) {
        this.engine = new SyntaxstepAudioEngine(snapshot);
      } else {
        this.engine.updatePatch(snapshot);
        this.engine.resetSeed(snapshot.seed);
      }
    }
  }

  public setLoop(loop: boolean): void {
    this.loop = loop;
  }

  public play(fromStart = false): void {
    if (!this.activePatch) return;
    audioOwnership.claim('comparison');
    this.clearTimers();

    if (fromStart || this.status === 'ended' || this.positionSec >= this.durationSec) {
      this.positionSec = 0;
      this.engine?.resetSeed(this.activePatch.seed);
    }

    this.status = 'playing';
    this.lastTickMs = Date.now();
    this.engine?.start(fromStart || this.positionSec === 0);

    this.timerId = setInterval(() => this.tick(), 50);
  }

  public pause(): void {
    if (this.status !== 'playing') return;
    this.clearTimers();
    this.status = 'paused';
    this.engine?.pause();
    audioOwnership.release('comparison');
  }

  public stop(): void {
    this.clearTimers();
    this.status = 'stopped';
    this.positionSec = 0;
    this.engine?.stop();
    audioOwnership.release('comparison');
    this.onProgress?.(0, this.durationSec);
  }

  public restart(): void {
    this.play(true);
  }

  public getStatus(): 'stopped' | 'playing' | 'paused' | 'ended' {
    return this.status;
  }

  public getPositionSec(): number {
    return this.positionSec;
  }

  public getDurationSec(): number {
    return this.durationSec;
  }

  public getSnapshotPatch(): StudioPatch | null {
    return this.activePatch ? clonePatch(this.activePatch) : null;
  }

  private tick(): void {
    if (this.status !== 'playing') return;
    const now = Date.now();
    const dt = Math.max(0, (now - this.lastTickMs) / 1000);
    this.lastTickMs = now;
    this.positionSec += dt;

    if (this.positionSec >= this.durationSec) {
      if (this.loop) {
        this.positionSec = this.positionSec % this.durationSec;
        if (this.activePatch) {
          this.engine?.resetSeed(this.activePatch.seed);
          this.engine?.start(true);
        }
        this.onProgress?.(this.positionSec, this.durationSec);
        return;
      }

      // Stop scheduling new notes at the boundary while allowing tails to decay naturally.
      this.positionSec = this.durationSec;
      this.clearTickOnly();
      this.status = 'ended';
      this.onProgress?.(this.durationSec, this.durationSec);
      this.tailTimerId = setTimeout(() => {
        this.engine?.stop();
        audioOwnership.release('comparison');
        this.onEnded?.();
      }, Math.round(this.tailGraceSec * 1000));
      return;
    }

    this.onProgress?.(this.positionSec, this.durationSec);
  }

  private clearTickOnly(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private clearTimers(): void {
    this.clearTickOnly();
    if (this.tailTimerId !== null) {
      clearTimeout(this.tailTimerId);
      this.tailTimerId = null;
    }
  }

  public dispose(): void {
    this.stop();
    this.engine?.dispose();
    this.engine = null;
    this.activePatch = null;
  }
}
