/** Allocation-free DSP building blocks adapted for the local TypeScript audio engine. */
export class FractionalDelayLine {
  private buffer = new Float32Array(2);
  private mask = 1;
  private writeIndex = 0;
  public prepare(maxDelaySamples: number): void {
    const requested = Math.max(4, Math.ceil(Number.isFinite(maxDelaySamples) ? maxDelaySamples : 4) + 2);
    let size = 1;
    while (size < requested) size *= 2;
    this.buffer = new Float32Array(size);
    this.mask = size - 1;
    this.writeIndex = 0;
  }
  public reset(): void { this.buffer.fill(0); this.writeIndex = 0; }
  public process(input: number, delaySamples: number, feedback = 0, wet = 1): number {
    const delay = Math.max(1, Math.min(this.mask - 1, Number.isFinite(delaySamples) ? delaySamples : 1));
    const readPosition = this.writeIndex - delay;
    const lower = Math.floor(readPosition);
    const fraction = readPosition - lower;
    const a = this.buffer[lower & this.mask];
    const b = this.buffer[(lower + 1) & this.mask];
    const delayed = a + (b - a) * fraction;
    const safeFeedback = Math.max(-0.95, Math.min(0.95, Number.isFinite(feedback) ? feedback : 0));
    const safeWet = Math.max(0, Math.min(1, Number.isFinite(wet) ? wet : 0));
    this.buffer[this.writeIndex] = input + delayed * safeFeedback;
    this.writeIndex = (this.writeIndex + 1) & this.mask;
    return input * (1 - safeWet) + delayed * safeWet;
  }
  public get capacitySamples(): number { return this.buffer.length; }
}
export class OnePoleSmoother {
  private coefficient = 0;
  private value = 0;
  public prepare(sampleRate: number, timeSeconds: number): void {
    const rate = Math.max(1, Number.isFinite(sampleRate) ? sampleRate : 1);
    const time = Math.max(0.00001, Number.isFinite(timeSeconds) ? timeSeconds : 0.00001);
    this.coefficient = Math.exp(-1 / (rate * time));
  }
  public reset(value = 0): void { this.value = Number.isFinite(value) ? value : 0; }
  public process(target: number): number {
    const safeTarget = Number.isFinite(target) ? target : 0;
    this.value = safeTarget + this.coefficient * (this.value - safeTarget);
    return this.value;
  }
  public get current(): number { return this.value; }
}
export function softClip(sample: number, drive: number): number {
  if (!Number.isFinite(sample)) return 0;
  const amount = Math.max(0, Math.min(1, Number.isFinite(drive) ? drive : 0));
  if (amount <= 0.0001) return sample;
  const strength = 1 + amount * 8;
  return Math.max(-1, Math.min(1, Math.tanh(sample * strength) / Math.tanh(strength)));
}

/** Topology-preserving state-variable filter with stable low/band/high outputs. */
export class StateVariableFilter {
  private sampleRate = 48_000;
  private integrator1 = 0;
  private integrator2 = 0;

  public prepare(sampleRate: number): void {
    this.sampleRate = Math.max(8000, Number.isFinite(sampleRate) ? sampleRate : 48000);
    this.reset();
  }

  public reset(): void {
    this.integrator1 = 0;
    this.integrator2 = 0;
  }

  public process(
    input: number,
    cutoffHz: number,
    resonanceQ: number,
    type: 'lowpass' | 'highpass' | 'bandpass',
  ): number {
    const cutoff = Math.max(10, Math.min(this.sampleRate * 0.44,
      Number.isFinite(cutoffHz) ? cutoffHz : 10));
    const q = Math.max(0.5, Math.min(20, Number.isFinite(resonanceQ) ? resonanceQ : 0.707));
    const g = Math.tan(Math.PI * cutoff / this.sampleRate);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = (Number.isFinite(input) ? input : 0) - this.integrator2;
    const v1 = a1 * this.integrator1 + a2 * v3;
    const v2 = this.integrator2 + a2 * this.integrator1 + a3 * v3;
    this.integrator1 = 2 * v1 - this.integrator1;
    this.integrator2 = 2 * v2 - this.integrator2;
    if (type === 'highpass') return v3 - k * v1;
    if (type === 'bandpass') return v1;
    return v2;
  }
}
