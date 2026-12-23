import { makeDriveCurve } from './dsp';
import type { ExtendedVoiceContext } from './extendedVoices';

export type BassType = 'sub' | '808' | 'reese' | 'acid' | 'roll' | 'wobble' | 'organ';
export interface BassSpec {
  type: BassType;
  rootHz: number;
  /** Note length in 16th steps */
  gate: number;
  /** Glide from the previous note (808 slides) */
  slide: boolean;
  cutoff: number;
}

export function triggerBass(vc: ExtendedVoiceContext, spec: BassSpec, time: number, velocity: number, ratioIndex: number): void {
  const { patch } = vc;
  const step = 15 / Math.max(40, Math.min(240, patch.bpm));
  const dur = step * spec.gate;
  const ratios = patch.intervalRatios;
  const freq = spec.rootHz * (ratios[ratioIndex % ratios.length] || 1);
  renderBassFreq(vc, spec, time, velocity, freq, dur, ratioIndex);
}

/** Explicit-frequency bass trigger for Phase 3 harmony-aware compositions. */
export function triggerBassPitch(
  vc: ExtendedVoiceContext,
  spec: BassSpec,
  time: number,
  velocity: number,
  freqHz: number,
  durationSec?: number
): void {
  const step = 15 / Math.max(40, Math.min(240, vc.patch.bpm));
  const dur = Math.max(0.04, durationSec ?? step * spec.gate);
  const freq = Math.max(24, Math.min(600, freqHz));
  renderBassFreq(vc, spec, time, velocity, freq, dur, 0);
}

function renderBassFreq(
  vc: ExtendedVoiceContext,
  spec: BassSpec,
  time: number,
  velocity: number,
  freq: number,
  dur: number,
  ratioIndex: number
): void {
  const { ctx, dest, patch } = vc;
  const step = 15 / Math.max(40, Math.min(240, patch.bpm));
  const previous = vc.getPreviousBassFrequency();
  const from = spec.slide && previous ? previous : freq;
  vc.setPreviousBassFrequency(freq);

  const amp = ctx.createGain();
  const peak = velocity * patch.synth.byte.level * (spec.type === 'reese' || spec.type === 'acid' || spec.type === 'roll' ? 0.34 : 0.62);
  const plucked = spec.type === 'acid' || spec.type === 'roll';
  amp.gain.setValueAtTime(0.0001, time);
  amp.gain.linearRampToValueAtTime(peak, time + 0.004);
  amp.gain.setValueAtTime(peak * (plucked ? 0.8 : 0.9), time + dur * (plucked ? 0.45 : 0.75));
  amp.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = spec.type === 'acid' ? 16 : spec.type === 'wobble' ? 8 : 1;
  if (plucked) {
    filter.frequency.setValueAtTime(spec.cutoff * (spec.type === 'acid' ? 3.5 : 4), time);
    filter.frequency.exponentialRampToValueAtTime(spec.cutoff * 0.35, time + dur * 0.8);
  } else filter.frequency.setValueAtTime(spec.cutoff, time);

  const nodes: OscillatorNode[] = [];
  const osc = (type: OscillatorType, mult: number, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(from * mult, time);
    o.frequency.exponentialRampToValueAtTime(freq * mult, time + (spec.slide ? Math.min(0.09, dur * 0.5) : 0.005));
    o.connect(filter);
    nodes.push(o);
  };
  if (spec.type === 'reese') { osc('sawtooth', 1, -18); osc('sawtooth', 1, 18); osc('sine', 1); }
  else if (spec.type === 'wobble') { osc('sawtooth', 1); osc('square', 0.5); }
  else if (spec.type === 'acid' || spec.type === 'roll') osc('sawtooth', 1);
  else if (spec.type === 'organ') { osc('sine', 1); osc('square', 2); }
  else osc('sine', 1);

  if (spec.type === 'wobble') {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    // Triplet-feel wobble that changes speed with the note played
    lfo.frequency.value = (ratioIndex % 2 ? 3 : 2) / (step * 4);
    depth.gain.value = spec.cutoff * 0.85;
    lfo.connect(depth);
    depth.connect(filter.frequency);
    nodes.push(lfo);
  }
  if (spec.type === '808' || spec.type === 'reese') {
    const drive = ctx.createWaveShaper();
    drive.curve = makeDriveCurve(spec.type === '808' ? 0.35 : 0.25);
    filter.connect(drive);
    drive.connect(amp);
  } else filter.connect(amp);
  amp.connect(dest);
  for (const n of nodes) {
    n.start(time);
    n.stop(time + dur + 0.03);
  }
  vc.onPulse('byte', time, velocity);
}
