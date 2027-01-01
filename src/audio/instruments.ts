import { makeDriveCurve } from './dsp';
import { SYNTHESIS_RECIPES } from './synthesisRecipes';
import type { ExtendedVoiceContext } from './extendedVoices';
import type { ChannelId } from '../types';

export type Inst = {
  label: string;
  osc?: [OscillatorType, number, number?][]; // wave, pitch multiple, detune cents
  noise?: [BiquadFilterType, number];
  a?: number; d: number; cut?: number; env?: number; q?: number; gain: number;
  chord?: boolean; vib?: number; fm?: [number, number]; drive?: number; bend?: number;
};

const RECIPE_INSTRUMENTS: Record<string, Inst> = Object.fromEntries(
  Object.values(SYNTHESIS_RECIPES).map((recipe): [string, Inst] => [recipe.id, {
    label: recipe.label,
    osc: recipe.layers.filter((layer) => layer.kind === 'oscillator').map((layer) =>
      [layer.waveform ?? 'sine', layer.ratio, layer.detuneCents ?? 0] as [OscillatorType, number, number?]),
    noise: recipe.layers.some((layer) => layer.kind === 'noise')
      ? [recipe.filter.type, recipe.filter.cutoffHz] as [BiquadFilterType, number]
      : undefined,
    a: recipe.envelope.attack, d: recipe.envelope.decay,
    cut: recipe.filter.cutoffHz, env: 1 + recipe.filter.envelopeAmount,
    q: recipe.filter.q, gain: recipe.outputGain, drive: recipe.drive,
    bend: recipe.pitchDrop?.startMultiplier,
  }]),
);

export const INSTRUMENTS: Record<string, Inst> = {
  rhodes: { label: 'Rhodes', osc: [['sine', 1], ['sine', 2, 4]], fm: [1, 1.2], a: 0.008, d: 1.1, gain: 0.3, chord: true },
  piano: { label: 'House piano', osc: [['triangle', 1], ['sine', 2], ['sawtooth', 1, 7]], d: 0.45, cut: 3200, env: 2, gain: 0.2, chord: true },
  organ: { label: 'Organ', osc: [['sine', 1], ['sine', 2], ['sine', 3]], d: 0.22, gain: 0.2, chord: true },
  pad: { label: 'Warm pad', osc: [['sawtooth', 1, -12], ['sawtooth', 1, 12]], a: 0.35, d: 1.8, cut: 1400, gain: 0.09, chord: true },
  supersaw: { label: 'Supersaw', osc: [['sawtooth', 1, -22], ['sawtooth', 1, -8], ['sawtooth', 1, 8], ['sawtooth', 1, 22]], a: 0.01, d: 0.35, cut: 5200, env: 1.6, gain: 0.11 },
  hoover: { label: 'Hoover', osc: [['sawtooth', 1, -30], ['square', 0.5], ['sawtooth', 1, 30]], d: 0.4, cut: 2600, q: 3, gain: 0.16, bend: 1.5, vib: 7 },
  whistle: { label: 'G-funk whistle', osc: [['sine', 2], ['triangle', 1]], a: 0.03, d: 0.55, gain: 0.22, vib: 5.5, bend: 0.89 },
  brass: { label: 'Brass stab', osc: [['sawtooth', 1, -6], ['sawtooth', 1, 6]], a: 0.035, d: 0.3, cut: 1800, env: 2.2, gain: 0.2, chord: true },
  pluck: { label: 'Pluck', osc: [['square', 1], ['sawtooth', 1, 9]], d: 0.16, cut: 1500, env: 4, q: 6, gain: 0.2 },
  bell: { label: 'FM bell', osc: [['sine', 1]], fm: [3.5, 2.4], d: 0.9, gain: 0.22 },
  squelch: { label: 'Psy squelch', osc: [['sawtooth', 1]], d: 0.13, cut: 700, env: 7, q: 18, gain: 0.18, bend: 2 },
  zap: { label: 'FM zap', osc: [['sine', 1]], fm: [1.41, 8], d: 0.1, gain: 0.22, bend: 4 },
  vox: { label: 'Vocal chop', osc: [['sawtooth', 1], ['square', 1, 8]], a: 0.02, d: 0.2, cut: 1100, env: 1.8, q: 9, gain: 0.3, bend: 0.94 },
  chip: { label: 'Chip lead', osc: [['square', 1]], d: 0.09, gain: 0.14 },
  dist: { label: 'Distorted lead', osc: [['sawtooth', 1], ['sawtooth', 1.005]], d: 0.28, cut: 3000, drive: 0.7, gain: 0.12 },
  cowbell: { label: 'Tuned cowbell', osc: [['square', 1], ['square', 1.48]], d: 0.28, cut: 2400, env: 1.4, gain: 0.14, drive: 0.3 },
  shaker: { label: 'Shaker', noise: ['bandpass', 6500], a: 0.012, d: 0.07, gain: 0.22, q: 1.4 },
  ride: { label: 'Ride', noise: ['highpass', 7000], osc: [['square', 5.3], ['square', 7.1]], d: 0.5, cut: 8000, gain: 0.07 },
  rim: { label: 'Rim', osc: [['triangle', 1]], noise: ['bandpass', 1900], d: 0.04, gain: 0.3, q: 6 },
  crackle: { label: 'Vinyl crackle', noise: ['highpass', 3500], d: 0.012, gain: 0.3 },
  ...RECIPE_INSTRUMENTS,
};

export function playInstrument(vc: ExtendedVoiceContext, inst: Inst, channel: ChannelId, baseHz: number, level: number, time: number, velocity: number, degree: number): void {
  const ratios = vc.patch.intervalRatios;
  const n = ratios.length - 1;
  // Legacy ratio-based chords stack scale thirds so older presets keep exact behavior
  const notes = inst.chord
    ? [0, 2, 4].map((k) => ratios[(degree + k) % n] * (degree + k >= n ? 2 : 1))
    : [ratios[degree % ratios.length] || 1];
  const freqsHz = notes.map((ratio) => Math.min(9000, baseHz * ratio));
  renderInstrumentFreqs(vc, inst, channel, freqsHz, level, time, velocity);
}

/** Explicit-frequency instrument playback supporting true polyphonic chord voicings. */
export function playInstrumentPitches(
  vc: ExtendedVoiceContext,
  inst: Inst,
  channel: ChannelId,
  freqsHz: number[],
  level: number,
  time: number,
  velocity: number,
  durationSec?: number
): void {
  const safeFreqs = freqsHz.length > 0 ? freqsHz.map((f) => Math.max(20, Math.min(9000, f))) : [440];
  const shaped = durationSec !== undefined ? { ...inst, d: Math.max(0.04, durationSec) } : inst;
  renderInstrumentFreqs(vc, shaped, channel, safeFreqs, level, time, velocity);
}

function renderInstrumentFreqs(
  vc: ExtendedVoiceContext,
  inst: Inst,
  channel: ChannelId,
  freqsHz: number[],
  level: number,
  time: number,
  velocity: number
): void {
  const { ctx, dest, whiteBuffer, rng } = vc;
  const a = inst.a ?? 0.004;
  const end = time + a + inst.d;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime((velocity * level * inst.gain * 2.4) / Math.sqrt(freqsHz.length), time + a);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  let input: AudioNode = amp;
  if (inst.cut) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = inst.q ?? 1;
    f.frequency.setValueAtTime(inst.cut * (inst.env ?? 1), time);
    f.frequency.exponentialRampToValueAtTime(inst.cut * (0.7 + velocity * 0.4), time + Math.min(inst.d, 0.18));
    f.connect(amp);
    input = f;
  }
  if (inst.drive) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(inst.drive);
    shaper.connect(input);
    input = shaper;
  }
  amp.connect(dest);
  const start = (node: OscillatorNode) => { node.start(time); node.stop(end + 0.02); };
  for (const baseFreq of freqsHz)
    for (const [type, mult, detune = 0] of inst.osc ?? []) {
      const freq = Math.min(9000, baseFreq * mult);
      const o = ctx.createOscillator();
      o.type = type;
      o.detune.value = detune + (rng.next() - 0.5) * 5;
      o.frequency.setValueAtTime(freq * (inst.bend ?? 1), time);
      if (inst.bend) o.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.08, inst.d));
      for (const [mod, depth] of [inst.fm, inst.vib ? [0, 0.015] : undefined].filter(Boolean) as [number, number][]) {
        const m = ctx.createOscillator();
        const g = ctx.createGain();
        m.frequency.value = mod ? freq * mod : inst.vib!;
        g.gain.setValueAtTime(freq * depth, time);
        if (mod) g.gain.exponentialRampToValueAtTime(freq * 0.05, end);
        m.connect(g);
        g.connect(o.frequency);
        start(m);
      }
      if (detune) {
        const side = ctx.createStereoPanner();
        side.pan.value = Math.max(-0.7, Math.min(0.7, detune / 25));
        o.connect(side).connect(input);
      } else o.connect(input);
      start(o);
    }
  if (inst.noise && whiteBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = whiteBuffer;
    const f = ctx.createBiquadFilter();
    f.type = inst.noise[0];
    f.frequency.value = inst.noise[1];
    f.Q.value = inst.q ?? 0.8;
    src.connect(f);
    f.connect(amp);
    src.start(time, rng.next() * 0.5, a + inst.d + 0.02);
  }
  vc.onPulse(channel, time, velocity);
}

/** Acoustic break kit and distorted hard kit, built from the same engine */
const ALT: Record<'break' | 'hard', Record<'sub' | 'click' | 'tone' | 'noise', [Inst, number][]>> = {
  break: {
    sub: [[{ label: '', osc: [['sine', 1]], d: 0.22, gain: 0.5, bend: 2.2 }, 58], [{ label: '', noise: ['lowpass', 900], d: 0.03, gain: 0.3 }, 0]],
    click: [[{ label: '', noise: ['bandpass', 2200], d: 0.2, gain: 0.55, q: 0.6 }, 0], [{ label: '', osc: [['triangle', 1]], d: 0.09, gain: 0.3, bend: 1.4 }, 190]],
    tone: [[{ label: '', noise: ['highpass', 7500], d: 0.05, gain: 0.3 }, 0]],
    noise: [[{ label: '', noise: ['bandpass', 1500], d: 0.08, gain: 0.4, q: 3 }, 0]],
  },
  hard: {
    sub: [[{ label: '', osc: [['sine', 1]], d: 0.3, gain: 0.3, bend: 5, drive: 0.75 }, 49]],
    click: [[{ label: '', noise: ['highpass', 1800], d: 0.13, gain: 0.5, drive: 0.4 }, 0], [{ label: '', osc: [['square', 1]], d: 0.05, gain: 0.15, bend: 2 }, 210]],
    tone: [[{ label: '', noise: ['highpass', 8500], osc: [['square', 1], ['square', 1.47]], d: 0.04, gain: 0.18 }, 3700]],
    noise: [[{ label: '', noise: ['bandpass', 2600], d: 0.11, gain: 0.45, q: 2 }, 0]],
  },
};

export function triggerAltKit(vc: ExtendedVoiceContext, kit: 'break' | 'hard', channel: 'sub' | 'click' | 'tone' | 'noise', time: number, velocity: number, degree: number): void {
  const level = vc.patch.synth[channel].level;
  const open = channel === 'tone' && degree >= 4;
  for (const [inst, hz] of ALT[kit][channel]) playInstrument(vc, open ? { ...inst, d: inst.d * 5 } : inst, channel, hz, level, time, velocity, 0);
}
