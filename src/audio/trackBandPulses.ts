export interface TrackBandPulseInput {
  low: number; mid: number; high: number;
  lowRise: number; midRise: number; highRise: number;
  flux: number; sensitivity: number;
}
export interface TrackBandPulseDrives { sub: number; tone: number; grain: number; noise: number; }
const clamp = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));

function drive(level: number, rise: number, total: number, flux: number, weight: number, sensitivity: number): number {
  const share = level / Math.max(0.001, total);
  if (level < 0.022 || share < 0.06) return 0;
  // Small shares are likely crossover leakage; they cannot create full-strength pulses.
  const gate = clamp((share - 0.045) / 0.18);
  return clamp((Math.sqrt(level) * 0.48 + rise * 1.65 + flux * weight) * sensitivity * gate);
}

export function calculateTrackBandPulseDrives(input: TrackBandPulseInput): TrackBandPulseDrives {
  const low = Math.max(0, input.low), mid = Math.max(0, input.mid), high = Math.max(0, input.high);
  const total = low + mid + high;
  const sub = drive(low, input.lowRise, total, input.flux, 0.12, input.sensitivity);
  const tone = drive(mid, input.midRise, total, input.flux, 0.24, input.sensitivity);
  const grain = drive(high, input.highRise, total, input.flux, 0.36, input.sensitivity);
  return { sub, tone, grain, noise: clamp(grain * 1.08) };
}
