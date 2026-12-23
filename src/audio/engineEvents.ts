export interface EngineEventCallbacks {
  onJump: (step: number) => void;
  onSongStep: (step: number) => void;
}

/** Owns arrangement-jump listeners and invalidates stale song-position callbacks. */
export class EngineEventBridge {
  private generation = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly jumpListener: EventListener;
  private readonly target: EventTarget | null;

  constructor(
    private readonly callbacks: EngineEventCallbacks,
    target: EventTarget | null = typeof window === 'undefined' ? null : window
  ) {
    this.target = target;
    this.jumpListener = (event: Event) => {
      const step = (event as CustomEvent<unknown>).detail;
      if (typeof step !== 'number' || !Number.isSafeInteger(step) || step < 0) return;
      this.callbacks.onJump(step);
    };
    this.target?.addEventListener('syntaxstep-jump', this.jumpListener);
  }

  scheduleSongStep(step: number, delayMs: number, isPlaying: () => boolean): void {
    const generation = this.generation;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (generation === this.generation && isPlaying()) this.callbacks.onSongStep(step);
    }, Math.max(0, delayMs));
    this.timers.add(timer);
  }

  /** Cancels callbacks from the previous playback generation. */
  invalidate(): void {
    this.generation += 1;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  dispose(): void {
    this.invalidate();
    this.target?.removeEventListener('syntaxstep-jump', this.jumpListener);
  }
}
