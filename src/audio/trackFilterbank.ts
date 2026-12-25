type FilterKind = 'lowpass' | 'highpass';
interface Coefficients { b0: number; b1: number; b2: number; a1: number; a2: number; }

function butterworth(sampleRate: number, cutoffHz: number, kind: FilterKind): Coefficients {
  const cutoff = Math.max(1, Math.min(sampleRate * 0.42, cutoffHz));
  const omega = 2 * Math.PI * cutoff / sampleRate;
  const cosine = Math.cos(omega);
  const alpha = Math.sin(omega) / (2 * Math.SQRT1_2);
  const inverse = 1 / (1 + alpha);
  if (kind === 'lowpass') {
    const b0 = (1 - cosine) * 0.5 * inverse;
    return { b0, b1: (1 - cosine) * inverse, b2: b0, a1: -2 * cosine * inverse, a2: (1 - alpha) * inverse };
  }
  const b0 = (1 + cosine) * 0.5 * inverse;
  return { b0, b1: -(1 + cosine) * inverse, b2: b0, a1: -2 * cosine * inverse, a2: (1 - alpha) * inverse };
}

class Biquad {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(private readonly c: Coefficients) {}
  process(x: number): number {
    const c = this.c;
    const y = c.b0 * x + c.b1 * this.x1 + c.b2 * this.x2 - c.a1 * this.y1 - c.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = Number.isFinite(y) ? y : 0;
    return this.y1;
  }
}

/** Two cascaded Butterworth sections make a fourth-order Linkwitz-Riley filter. */
class LinkwitzRiley4 {
  private readonly first: Biquad;
  private readonly second: Biquad;
  constructor(rate: number, cutoff: number, kind: FilterKind) {
    const c = butterworth(rate, cutoff, kind);
    this.first = new Biquad(c); this.second = new Biquad(c);
  }
  process(x: number): number { return this.second.process(this.first.process(x)); }
}

export interface TrackBandFilterbank {
  processSample(input: number, output: Float64Array): void;
}

/** Fourth-order 160 Hz / 2.8 kHz crossover filterbank with independent band paths. */
export function createTrackBandFilterbank(sampleRate: number): TrackBandFilterbank {
  const rate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000;
  const low = new LinkwitzRiley4(rate, 160, 'lowpass');
  const midHigh = new LinkwitzRiley4(rate, 160, 'highpass');
  const midLow = new LinkwitzRiley4(rate, 2800, 'lowpass');
  const high = new LinkwitzRiley4(rate, 2800, 'highpass');
  return {
    processSample(input: number, output: Float64Array): void {
      const x = Number.isFinite(input) ? input : 0;
      output[0] = low.process(x);
      output[1] = midLow.process(midHigh.process(x));
      output[2] = high.process(x);
    },
  };
}
