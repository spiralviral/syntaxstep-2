import type {
  ArrangementPlaybackMode,
  CompiledArrangementTimeline,
  CompiledTimelineEvent,
  SongSectionNode,
} from '../composer/arrangement/types';

export type TransportState = 'stopped' | 'playing' | 'paused' | 'ended';

export interface PlaybackWindowResult {
  events: CompiledTimelineEvent[];
  section: SongSectionNode | null;
  tick: number;
  ended: boolean;
}

/**
 * Pure deterministic transport cursor over a precompiled Phase 4 timeline.
 * Supports one-shot full-song playback, whole-song or section loop mode,
 * section preview mode with context bars, pause/resume, and accurate seeking
 * without generating any new arrangement decisions during playback.
 */
export class ArrangementPlaybackCursor {
  private readonly timeline: CompiledArrangementTimeline;
  private mode: ArrangementPlaybackMode;
  private state: TransportState = 'stopped';
  private currentTick = 0;
  private rangeStartTick = 0;
  private rangeEndTick: number;
  private previewSectionId: string | null = null;

  constructor(timeline: CompiledArrangementTimeline, mode?: ArrangementPlaybackMode) {
    this.timeline = timeline;
    this.mode = mode ?? timeline.playbackMode;
    this.rangeEndTick = timeline.totalTicks;
  }

  public getState(): TransportState {
    return this.state;
  }

  public getTick(): number {
    return this.currentTick;
  }

  public getMode(): ArrangementPlaybackMode {
    return this.mode;
  }

  public setMode(mode: ArrangementPlaybackMode): void {
    this.mode = mode;
    if (mode !== 'preview') {
      this.previewSectionId = null;
      this.rangeStartTick = 0;
      this.rangeEndTick = this.timeline.totalTicks;
    }
  }

  /** Restricts playback to one section (with optional loop or preview context bars). */
  public focusSection(sectionId: string, opts?: { contextBars?: number; loop?: boolean }): boolean {
    const sec = this.timeline.sections.find((s) => s.id === sectionId);
    if (!sec) return false;
    const contextTicks = Math.max(0, opts?.contextBars ?? 0) * this.timeline.barTicks;
    const secStart = sec.startBar * this.timeline.barTicks;
    const secEnd = secStart + sec.bars * this.timeline.barTicks;
    this.previewSectionId = sectionId;
    this.rangeStartTick = Math.max(0, secStart - contextTicks);
    this.rangeEndTick = Math.min(this.timeline.totalTicks, secEnd + contextTicks);
    this.currentTick = this.rangeStartTick;
    this.mode = opts?.loop ? 'loop' : 'preview';
    return true;
  }

  public getFocusedSectionId(): string | null {
    return this.previewSectionId;
  }

  public getCurrentSection(tick = this.currentTick): SongSectionNode | null {
    const bar = Math.floor(Math.max(0, tick) / this.timeline.barTicks);
    for (const sec of this.timeline.sections) {
      if (bar >= sec.startBar && bar < sec.startBar + sec.bars) return sec;
    }
    return null;
  }

  public play(): void {
    if (this.state === 'ended' || this.currentTick >= this.rangeEndTick) {
      this.currentTick = this.rangeStartTick;
    }
    this.state = 'playing';
  }

  public pause(): void {
    if (this.state === 'playing') this.state = 'paused';
  }

  public resume(): void {
    if (this.state === 'paused') this.state = 'playing';
  }

  public stop(): void {
    this.state = 'stopped';
    this.currentTick = this.rangeStartTick;
  }

  public seekToTick(tick: number): void {
    const clamped = Math.max(this.rangeStartTick, Math.min(this.rangeEndTick, Math.round(tick)));
    this.currentTick = clamped;
    if (this.state === 'ended' && clamped < this.rangeEndTick) {
      this.state = 'paused';
    }
  }

  public seekToSection(sectionId: string): boolean {
    const sec = this.timeline.sections.find((s) => s.id === sectionId);
    if (!sec) return false;
    this.seekToTick(sec.startBar * this.timeline.barTicks);
    return true;
  }

  /**
   * Advances playback by `deltaTicks`, returning all precompiled events in the
   * lookahead interval `[currentTick, nextTick)`. Handles wrap-around for loop
   * mode and stops deterministically on finite one-shot/preview endings.
   */
  public advance(deltaTicks: number): PlaybackWindowResult {
    if (this.state !== 'playing' || deltaTicks <= 0) {
      return { events: [], section: this.getCurrentSection(), tick: this.currentTick, ended: this.state === 'ended' };
    }

    const from = this.currentTick;
    const rawTo = from + deltaTicks;
    const collected: CompiledTimelineEvent[] = [];

    const collectRange = (start: number, end: number) => {
      for (const ev of this.timeline.events) {
        if (ev.startTick >= start && ev.startTick < end) collected.push(ev);
      }
    };

    if (rawTo < this.rangeEndTick) {
      collectRange(from, rawTo);
      this.currentTick = rawTo;
      return { events: collected, section: this.getCurrentSection(), tick: this.currentTick, ended: false };
    }

    // Reached active range end
    collectRange(from, this.rangeEndTick);

    if (this.mode === 'loop') {
      const rangeLen = Math.max(1, this.rangeEndTick - this.rangeStartTick);
      const remainder = (rawTo - this.rangeEndTick) % rangeLen;
      const wrappedTo = this.rangeStartTick + remainder;
      if (wrappedTo > this.rangeStartTick) collectRange(this.rangeStartTick, wrappedTo);
      this.currentTick = wrappedTo;
      return { events: collected, section: this.getCurrentSection(), tick: this.currentTick, ended: false };
    }

    // One-shot or preview finishes cleanly at the intended ending
    this.currentTick = this.rangeEndTick;
    this.state = 'ended';
    return {
      events: collected,
      section: this.getCurrentSection(Math.max(0, this.rangeEndTick - 1)),
      tick: this.currentTick,
      ended: true,
    };
  }
}
