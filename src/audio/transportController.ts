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

export interface TransportSnapshot {
  sourceMode: AudioSourceMode;
  isPlaying: boolean;
  isTrackPlaying: boolean;
}

/**
 * Owns the single transport state for synth, track, and hybrid playback.
 * Audio engines remain imperative; this controller is the only place that
 * coordinates their start/stop/pause transitions.
 */
export class AudioTransportController {
  private snapshot: TransportSnapshot = {
    sourceMode: 'synth',
    isPlaying: false,
    isTrackPlaying: false,
  };

  private listeners = new Set<() => void>();

  constructor(
    private readonly engine: TransportEnginePort,
    private readonly track: TransportTrackPort
  ) {}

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

  setSourceMode = (nextMode: AudioSourceMode): void => {
    const wasSynthPlaying = this.engine.getIsPlaying();
    const wasTrackPlaying = this.track.getIsPlaying();
    const wasAnyPlaying = wasSynthPlaying || wasTrackPlaying;
    const trackPosition = this.track.getCurrentTime();

    if (nextMode === 'synth') {
      if (wasTrackPlaying) this.track.pause();
      if (wasAnyPlaying && !wasSynthPlaying) this.engine.start();
      this.publish({
        sourceMode: 'synth',
        isPlaying: wasAnyPlaying,
        isTrackPlaying: false,
      });
      return;
    }

    if (nextMode === 'track') {
      if (wasSynthPlaying) this.engine.stop();
      if (this.track.hasTrack() && wasAnyPlaying) {
        if (!wasTrackPlaying) this.track.play(trackPosition);
        this.publish({ sourceMode: 'track', isPlaying: true, isTrackPlaying: true });
      } else {
        this.publish({ sourceMode: 'track', isPlaying: false, isTrackPlaying: false });
      }
      return;
    }

    // Hybrid preserves the current track position and only starts missing sources.
    if (wasAnyPlaying) {
      if (!wasSynthPlaying) this.engine.start();
      if (this.track.hasTrack() && !wasTrackPlaying) this.track.play(trackPosition);
      this.publish({
        sourceMode: 'hybrid',
        isPlaying: true,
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
    if (sourceMode === 'track') {
      if (!this.track.hasTrack()) return;
      if (!this.track.getIsPlaying()) this.track.play();
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: true });
      return;
    }
    if (!this.engine.getIsPlaying()) this.engine.start();
    const hasTrack = this.track.hasTrack();
    if (hasTrack && !this.track.getIsPlaying()) this.track.play();
    this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: hasTrack });
  };

  pausePlayback = (): void => {
    const { sourceMode } = this.snapshot;
    if (sourceMode !== 'track' && this.engine.getIsPlaying()) this.engine.pause();
    if (sourceMode !== 'synth' && this.track.getIsPlaying()) this.track.pause();
    this.publish({ ...this.snapshot, isPlaying: false, isTrackPlaying: false });
  };

  stopPlayback = (): void => {
    this.engine.stop();
    this.track.stop();
    this.publish({ ...this.snapshot, isPlaying: false, isTrackPlaying: false });
  };

  togglePlay = (): void => {
    if (this.engine.getIsPlaying() || this.track.getIsPlaying()) this.pausePlayback();
    else this.playPlayback();
  };

  startForExport = (): void => {
    const { sourceMode } = this.snapshot;
    if (sourceMode === 'track' && this.track.hasTrack()) {
      if (this.engine.getIsPlaying()) this.engine.stop();
      if (!this.track.getIsPlaying()) this.track.play(0);
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: true });
      return;
    }

    if (sourceMode === 'hybrid') {
      if (!this.engine.getIsPlaying()) this.engine.start(true);
      const hasTrack = this.track.hasTrack();
      if (hasTrack && !this.track.getIsPlaying()) this.track.play(0);
      this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: hasTrack });
      return;
    }

    if (this.track.getIsPlaying()) this.track.pause();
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
    this.track.play();
    this.publish({ ...this.snapshot, isPlaying: true, isTrackPlaying: true });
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

  handleTrackCleared = (): void => {
    const switchToSynth = this.snapshot.sourceMode === 'track' || this.snapshot.sourceMode === 'hybrid';
    this.publish({
      sourceMode: switchToSynth ? 'synth' : this.snapshot.sourceMode,
      isPlaying: this.engine.getIsPlaying(),
      isTrackPlaying: false,
    });
  };
}
