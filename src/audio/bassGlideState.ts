/** Instance-local previous-note memory used to create legato bass slides. */
export class BassGlideState {
  private previousFrequency = 0;

  getPreviousFrequency(): number {
    return this.previousFrequency;
  }

  setPreviousFrequency(frequency: number): void {
    this.previousFrequency =
      Number.isFinite(frequency) && frequency > 0 ? frequency : 0;
  }

  reset(): void {
    this.previousFrequency = 0;
  }
}
