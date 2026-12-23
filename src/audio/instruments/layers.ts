import type { SoundLayer } from './catalog';

/** Constructs a purposeful 3-layer kick (transient click, body punch, sub fundamental). */
export function buildLayeredKick(opts: {
  transientGain?: number;
  bodyDecaySec?: number;
  subDecaySec?: number;
}): SoundLayer[] {
  return [
    {
      id: 'kick-transient',
      role: 'transient',
      sourceType: 'noise',
      tuneSemitones: 0,
      gain: opts.transientGain ?? 0.24,
      decaySec: 0.016,
    },
    {
      id: 'kick-body',
      role: 'body',
      sourceType: 'oscillator',
      waveform: 'triangle',
      tuneSemitones: 0,
      gain: 0.68,
      decaySec: opts.bodyDecaySec ?? 0.12,
    },
    {
      id: 'kick-sub',
      role: 'sub',
      sourceType: 'oscillator',
      waveform: 'sine',
      tuneSemitones: -12,
      gain: 0.88,
      decaySec: opts.subDecaySec ?? 0.26,
    },
  ];
}

/** Constructs a 3-layer snare (snap transient, resonant body, noise wire tail). */
export function buildLayeredSnare(opts: {
  bodyDecaySec?: number;
  wireDecaySec?: number;
  brightness?: number;
}): SoundLayer[] {
  const bright = Math.max(0.2, Math.min(1, opts.brightness ?? 0.65));
  return [
    {
      id: 'snare-snap',
      role: 'transient',
      sourceType: 'noise',
      tuneSemitones: 0,
      gain: 0.26 + bright * 0.14,
      decaySec: 0.02,
    },
    {
      id: 'snare-body',
      role: 'body',
      sourceType: 'oscillator',
      waveform: 'triangle',
      tuneSemitones: 0,
      gain: 0.44,
      decaySec: opts.bodyDecaySec ?? 0.085,
    },
    {
      id: 'snare-wire',
      role: 'air',
      sourceType: 'noise',
      tuneSemitones: 0,
      gain: 0.42 + bright * 0.18,
      decaySec: opts.wireDecaySec ?? 0.17,
    },
  ];
}

/** Constructs a mono-anchored sub + detuned harmonic layer bass instrument. */
export function buildLayeredBass(opts: {
  detuneCents?: number;
  harmonicsGain?: number;
  decaySec?: number;
}): SoundLayer[] {
  const detune = Math.max(0, Math.min(28, opts.detuneCents ?? 12));
  const harmGain = Math.max(0, Math.min(0.6, opts.harmonicsGain ?? 0.34));
  const decay = opts.decaySec ?? 0.32;
  return [
    { id: 'bass-sub', role: 'sub', sourceType: 'oscillator', waveform: 'sine', tuneSemitones: 0, gain: 0.72, decaySec: decay },
    { id: 'bass-harm-l', role: 'harmonics', sourceType: 'oscillator', waveform: 'sawtooth', tuneSemitones: 0, detuneCents: -detune, gain: harmGain, decaySec: decay },
    { id: 'bass-harm-r', role: 'harmonics', sourceType: 'oscillator', waveform: 'sawtooth', tuneSemitones: 0, detuneCents: detune, gain: harmGain, decaySec: decay },
  ];
}

/** Normalizes layer gains so stacking multiple layers never unintentionally clips headroom. */
export function normalizeLayerGains(layers: SoundLayer[], targetRms = 1.0): SoundLayer[] {
  if (layers.length === 0) return layers;
  const energy = Math.sqrt(layers.reduce((sum, l) => sum + l.gain * l.gain, 0));
  if (energy <= 1e-6 || energy <= targetRms) return layers;
  const scale = targetRms / energy;
  return layers.map((l) => ({ ...l, gain: Number((l.gain * scale).toFixed(3)) }));
}
