import type { AudioSourceMode } from '../types';

export interface TransportEnginePort {
  getIsPlaying(): boolean;
  start(resetToStart?: boolean): void;
  pause(): void;
  stop(): void;
}

export interface TransportTrackPort {
  hasTrack(): boolean;
  getIsPlaying(): boolean;
  getCurrentTime(): number;
  play(fromSec?: number): void;
  pause(): void;
  stop(): void;
}

export interface TransportCompositionPort {
  hasComposition(): boolean;
  getIsPlaying(): boolean;
  getCurrentTime(): number;
  play(fromSec?: number): void;
  pause(): void;
  stop(): void;
  seek(positionSec: number): void;
  setOnEnded?(callback?: () => void): void;
}

export interface TransportSnapshot {
  sourceMode: AudioSourceMode;
  /** Active generated source: legacy synth or full composition. */
  isPlaying: boolean;
  /** Uploaded audio file playback state. */
  isTrackPlaying: boolean;
}

/**
 * Owns the single studio transport across the legacy synth, generated
 * composition timeline, uploaded audio, and legacy synth+track hybrid.
 */
export class AudioTransportController {
  private snapshot: TransportSnapshot;
  private listeners = new Set<() => void>();

  constructor(
    private readonly engine: TransportEnginePort,
    private readonly track: TransportTrackPort,
    private readonly composition?: TransportCompositionPort,
    initialSourceMode: AudioSourceMode = 'synth'
  ) {
    this.snapshot = {
      sourceMode: initialSourceMode,
      isPlaying: false,
      isTrackPlaying: false,
    };
    this.composition?.setOnEnded?.(() => this.handleCompositionEnded());
  }

  getSnapshot = (): TransportSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(next: TransportSnapshot): void {
    const current = this.snapshot;
    if (
      current.sourceMode === next.sourceMode &&
      current.isPlaying === next.isPlaying &&
      current.isTrackPlaying === next.isTrackPlaying
    ) return;

    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  }

  private compositionIsPlaying(): boolean {
    return this.composition?.getIsPlaying() ?? false;
  }

  private primaryIsPlaying(): boolean {
    return this.engine.getIsPlaying() || this.compositionIsPlaying();
  }

  setSourceMode = (nextMode: AudioSourceMode): void => {
    const wasSynthPlaying = this.engine.getIsPlaying();
    const wasCompositionPlaying = this.compositionIsPlaying();
    const wasTrackPlaying = this.track.getIsPlaying();
    const wasAnyPlaying = wasSynthPlaying || wasCompositionPlaying || wasTrackPlaying;
    const trackPosition = this.track.getCurrentTime();
    const compositionPosition = this.composition?.getCurrentTime() ?? 0;

    if (nextMode === 'synth') {
      if (wasCompositionPlaying) this.composition?.pause();
      if (wasTrackPlaying) this.track.pause();
      if (wasAnyPlaying && !wasSynthPlaying) this.engine.start();
      this.publish({
        sourceMode: 'synth',
        isPlaying: this.engine.getIsPlaying(),
        isTrackPlaying: false,
      });
      return;
    }

    if (nextMode === 'composition') {
      if (wasSynthPlaying) this.engine.stop();
      if (wasTrackPlaying) this.track.pause();
      if (wasAnyPlaying && this.composition?.hasComposition()) {
        this.composition.play(compositionPosition);
      }
      this.publish({
        sourceMode: 'composition',
        isPlaying: this.compositionIsPlaying(),
        isTrackPlaying: false,
      });
      return;
    }

    if (nextMode === 'track') {
      if (wasSynthPlaying) this.engine.stop();
      if (wasCompositionPlaying) this.composition?.pause();
      if (this.track.hasTrack() && wasAnyPlaying) {
        if (!wasTrackPlaying) this.track.play(trackPosition);
        this.publish({ sourceMode: 'track', isPlaying: true, isTrackPlaying: true });
      } else {
        this.publish({ sourceMode: 'track', isPlaying: false, isTrackPlaying: false });
      }
      return;
    }

    // Hybrid remains the original live synth + uploaded-track combination.
    if (wasCompositionPlaying) this.composition?.pause();
    if (wasAnyPlaying) {
      if (!wasSynthPlaying) this.engine.start();
      if (this.track.hasTrack() && !wasTrackPlaying) this.track.play(trackPosition);
      this.publish({
        sourceMode: 'hybrid',
        isPlaying: this.engine.getIsPlaying(),
        isTrackPlaying: this.track.hasTrack() && (wasTrackPlaying || this.track.getIsPlaying()),
      });
    } else {
      this.publish({ sourceMode: 'hybrid', isPlaying: false, isTrackPlaying: false });
    }
  };

  playPlayback = (): void => {
    const { sourceMode } = this.snapshot;
    if (sourceMode === 'synth') {
      if (!this.engine.getIsPlaying()) this.engine.start();
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: false });
      return;
    }
    if (sourceMode === 'composition') {
      if (!this.composition?.hasComposition()) return;
      if (!this.composition.getIsPlaying()) this.composition.play();
      this.publish({ ...this.snapshot, isPlaying: this.compositionIsPlaying(), isTrackPlaying: false });
      return;
    }
    if (sourceMode === 'track') {
      if (!this.track.hasTrack()) return;
      if (!this.track.getIsPlaying()) this.track.play();
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: true });
      return;
    }
    if (!this.engine.getIsPlaying()) this.engine.start();
    const hasTrack = this.track.hasTrack();
    if (hasTrack && !this.track.getIsPlaying()) this.track.play();
    this.publish({
      ...this.snapshot,
      isPlaying: this.engine.getIsPlaying(),
      isTrackPlaying: hasTrack,
    });
  };

  pausePlayback = (): void => {
    const { sourceMode } = this.snapshot;
    if (sourceMode === 'composition') {
      this.composition?.pause();
    } else if (sourceMode === 'synth') {
      this.engine.pause();
    } else if (sourceMode === 'track') {
      this.track.pause();
    } else {
      if (this.engine.getIsPlaying()) this.engine.pause();
      if (this.track.getIsPlaying()) this.track.pause();
    }
    this.publish({ ...this.snapshot, isPlaying: false, isTrackPlaying: false });
  };

  stopPlayback = (): void => {
    this.engine.stop();
    this.track.stop();
    this.composition?.stop();
    this.publish({ ...this.snapshot, isPlaying: false, isTrackPlaying: false });
  };

  togglePlay = (): void => {
    if (this.primaryIsPlaying() || this.track.getIsPlaying()) this.pausePlayback();
    else this.playPlayback();
  };

  startForExport = (): void => {
    const { sourceMode } = this.snapshot;
    if (sourceMode === 'composition') {
      this.engine.stop();
      this.track.pause();
      if (this.composition?.hasComposition()) this.composition.play(0);
      this.publish({
        ...this.snapshot,
        isPlaying: this.compositionIsPlaying(),
        isTrackPlaying: false,
      });
      return;
    }

    if (sourceMode === 'track' && this.track.hasTrack()) {
      if (this.engine.getIsPlaying()) this.engine.stop();
      this.composition?.pause();
      if (!this.track.getIsPlaying()) this.track.play(0);
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: true });
      return;
    }

    if (sourceMode === 'hybrid') {
      this.composition?.pause();
      if (!this.engine.getIsPlaying()) this.engine.start(true);
      const hasTrack = this.track.hasTrack();
      if (hasTrack && !this.track.getIsPlaying()) this.track.play(0);
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: hasTrack });
      return;
    }

    if (this.track.getIsPlaying()) this.track.pause();
    this.composition?.pause();
    if (!this.engine.getIsPlaying()) this.engine.start(true);
    this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: false });
  };

  startSynthForStudy = (): void => {
    this.setSourceMode('synth');
    if (!this.engine.getIsPlaying()) this.engine.start(true);
    this.publish({ sourceMode: 'synth', isPlaying: true, isTrackPlaying: false });
  };

  handleTrackLoaded = (): void => {
    this.engine.stop();
    this.composition?.pause();
    this.track.play(0);
    this.publish({ sourceMode: 'track', isPlaying: true, isTrackPlaying: true });
  };

  toggleTrackPlayback = (): void => {
    if (!this.track.hasTrack()) return;
    if (this.track.getIsPlaying()) {
      this.track.pause();
      this.publish({
        ...this.snapshot,
        isPlaying: this.snapshot.sourceMode === 'track' ? false : this.snapshot.isPlaying,
        isTrackPlaying: false,
      });
      return;
    }

    if (this.snapshot.sourceMode === 'track') this.engine.stop();
    if (this.snapshot.sourceMode === 'composition') {
      this.composition?.pause();
      this.publish({ sourceMode: 'track', isPlaying: false, isTrackPlaying: false });
    }
    this.track.play();
    this.publish({
      ...this.snapshot,
      isPlaying: this.snapshot.sourceMode === 'track' ? true : this.snapshot.sourceMode === 'hybrid' ? this.engine.getIsPlaying() : this.snapshot.isPlaying,
      isTrackPlaying: true,
    });
  };

  stopTrack = (): void => {
    this.track.stop();
    this.publish({
      ...this.snapshot,
      isPlaying: this.snapshot.sourceMode === 'track' ? false : this.snapshot.isPlaying,
      isTrackPlaying: false,
    });
  };

  handleTrackEnded = (): void => {
    this.publish({
      ...this.snapshot,
      isPlaying: this.snapshot.sourceMode === 'track' ? false : this.snapshot.isPlaying,
      isTrackPlaying: false,
    });
  };

  handleCompositionEnded = (): void => {
    if (this.snapshot.sourceMode !== 'composition') return;
    this.publish({ ...this.snapshot, isPlaying: false, isTrackPlaying: false });
  };

  seekComposition = (positionSec: number): void => {
    if (this.snapshot.sourceMode === 'composition') {
      this.composition?.seek(positionSec);
    }
  };

  handleTrackCleared = (): void => {
    const switchToComposition = this.snapshot.sourceMode === 'track' || this.snapshot.sourceMode === 'hybrid';
    const sourceMode: AudioSourceMode = switchToComposition && this.composition?.hasComposition()
      ? 'composition'
      : switchToComposition ? 'synth' : this.snapshot.sourceMode;
    this.publish({
      sourceMode,
      isPlaying: sourceMode === 'composition' ? this.compositionIsPlaying() : this.engine.getIsPlaying(),
      isTrackPlaying: false,
    });
  };
}
