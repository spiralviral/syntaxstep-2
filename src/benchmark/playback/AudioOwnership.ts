export type AudioOwner = 'none' | 'studio' | 'comparison';

type StopHandler = () => void;

/**
 * Coordinates exclusive audio-transport ownership between the main studio
 * console and the seed-comparison player. Starting a benchmark audition pauses
 * the studio transport, and leaving the benchmark never unexpectedly resumes it.
 */
export class AudioOwnershipCoordinator {
  private owner: AudioOwner = 'none';
  private handlers = new Map<Exclude<AudioOwner, 'none'>, StopHandler>();

  public register(owner: Exclude<AudioOwner, 'none'>, onYield: StopHandler): () => void {
    this.handlers.set(owner, onYield);
    return () => {
      if (this.handlers.get(owner) === onYield) {
        this.handlers.delete(owner);
      }
      if (this.owner === owner) {
        this.owner = 'none';
      }
    };
  }

  public claim(next: Exclude<AudioOwner, 'none'>): void {
    if (this.owner !== 'none' && this.owner !== next) {
      const prevHandler = this.handlers.get(this.owner);
      prevHandler?.();
    }
    this.owner = next;
  }

  public release(owner: Exclude<AudioOwner, 'none'>): void {
    if (this.owner === owner) {
      this.owner = 'none';
    }
  }

  public getOwner(): AudioOwner {
    return this.owner;
  }
}

export const audioOwnership = new AudioOwnershipCoordinator();
