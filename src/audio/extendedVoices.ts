import { ChannelId, DrumKitId, StudioPatch } from '../types';
import { SeededRNG } from '../utils/prng';
import { makeDriveCurve } from './dsp';

export interface ExtendedVoiceContext {
  ctx: BaseAudioContext;
  dest: AudioNode;
  patch: StudioPatch;
  rng: SeededRNG;
  whiteBuffer: AudioBuffer | null;
  pinkBuffer: AudioBuffer | null;
  modActive: boolean;
  modX: number;
  modY: number;
  lastLeadFreq: number;
  setLastLeadFreq: (freq: number) => void;
  getPreviousBassFrequency: () => number;
  setPreviousBassFrequency: (freq: number) => void;
  arpStepCounter: number;
  nextArpStep: () => number;
  onPulse: (channel: ChannelId, time: number, amount: number, ratio?: number) => void;
}

/** Pure Web Audio modeled drum kits: 707, 808, 909, 404 */
export function triggerKitDrum(
  vc: ExtendedVoiceContext,
  kit: Exclude<DrumKitId, 'synth'>,
  channel: 'sub' | 'click' | 'tone' | 'noise',
  time: number,
  velocity: number,
  ratioIndex = 0
): void {
  const { ctx, dest, patch, pinkBuffer, whiteBuffer, rng } = vc;
  const srcNoise = kit === '404' ? pinkBuffer ?? whiteBuffer : whiteBuffer ?? pinkBuffer;
  const ratios = patch.intervalRatios;
  const ratio = ratioIndex > 0 ? Math.min(1.5, ratios[ratioIndex % ratios.length] || 1) : 1;

  if (channel === 'sub') {
    const p = patch.synth.sub;
    const baseHz = Math.max(30, Math.min(150, p.freqHz * ratio));
    const decay =
      kit === '808' ? Math.max(0.24, Math.min(1.1, p.decayMs / 620))
      : kit === '909' ? Math.max(0.14, Math.min(0.42, p.decayMs / 950))
      : kit === '404' ? Math.max(0.12, Math.min(0.45, p.decayMs / 820))
      : Math.max(0.08, Math.min(0.28, p.decayMs / 1050));

    const osc = ctx.createOscillator();
    osc.type = kit === '909' ? 'triangle' : 'sine';
    const startHz =
      kit === '909' ? baseHz + Math.max(95, p.pitchDropHz * 1.6)
      : kit === '808' ? baseHz + Math.max(60, p.pitchDropHz * 1.1)
      : kit === '707' ? baseHz + Math.max(75, p.pitchDropHz * 1.3)
      : baseHz + Math.max(55, p.pitchDropHz);

    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(26, baseHz), time + (kit === '808' ? 0.055 : 0.032));

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(velocity * p.level * (kit === '808' ? 0.85 : 0.78), time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    const driveAmt = kit === '404' ? Math.max(0.48, p.drive) : kit === '909' ? Math.max(0.28, p.drive) : p.drive;
    if (driveAmt > 0.06) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDriveCurve(driveAmt);
      osc.connect(shaper);
      shaper.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(time);
    osc.stop(time + decay + 0.03);

    // Punchy click transient for 909 / 707
    if ((kit === '909' || kit === '707') && srcNoise) {
      const clk = ctx.createBufferSource();
      clk.buffer = srcNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = kit === '909' ? 2800 : 1900;
      bp.Q.value = 1.4;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(velocity * p.level * (kit === '909' ? 0.24 : 0.16), time);
      cg.gain.exponentialRampToValueAtTime(0.0001, time + 0.014);
      clk.connect(bp);
      bp.connect(cg);
      cg.connect(dest);
      clk.start(time, rng.next() * 0.5, 0.02);
    }
    vc.onPulse('sub', time, velocity);
    return;
  }

  if (channel === 'click') {
    const p = patch.synth.click;
    const toneDecay = kit === '808' ? 0.095 : kit === '909' ? 0.08 : kit === '404' ? 0.085 : 0.065;
    const noiseDecay = Math.max(0.055, Math.min(0.32, (kit === '707' ? 0.12 : kit === '404' ? 0.19 : 0.16) * (0.7 + p.decayMs / 60)));

    const osc = ctx.createOscillator();
    osc.type = kit === '909' || kit === '404' ? 'triangle' : 'sine';
    const bodyHz = kit === '808' ? 185 : kit === '909' ? 210 : kit === '707' ? 235 : 165;
    osc.frequency.setValueAtTime(bodyHz * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(bodyHz * 0.72, time + toneDecay);
    const og = ctx.createGain();
    og.gain.setValueAtTime(velocity * p.level * (kit === '808' ? 0.42 : 0.36), time);
    og.gain.exponentialRampToValueAtTime(0.0001, time + toneDecay);
    osc.connect(og);
    og.connect(dest);
    osc.start(time);
    osc.stop(time + toneDecay + 0.02);

    if (srcNoise) {
      const ns = ctx.createBufferSource();
      ns.buffer = srcNoise;
      const flt = ctx.createBiquadFilter();
      flt.type = kit === '404' ? 'bandpass' : 'highpass';
      flt.frequency.value = kit === '404' ? 1450 : kit === '707' ? 1750 : kit === '909' ? 1900 : 1200;
      flt.Q.value = kit === '404' ? 1.1 : 0.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(velocity * p.level * (kit === '404' ? 0.56 : 0.62), time);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + noiseDecay);
      ns.connect(flt);
      flt.connect(ng);
      ng.connect(dest);
      ns.start(time, rng.next() * 0.8, noiseDecay + 0.02);
    }
    vc.onPulse('click', time, velocity);
    return;
  }

  if (channel === 'tone') {
    const p = patch.synth.tone;
    const isOpen = ratioIndex >= 4 || p.gateMs > 110;
    const decay = isOpen
      ? Math.max(0.14, Math.min(0.45, p.gateMs / 500))
      : Math.max(0.024, Math.min(0.09, p.gateMs / 950));
    const freqs = kit === '808' ? [205, 304, 369, 522, 540, 800] : [263, 400, 421, 474, 587, 845];
    const hpHz = kit === '808' ? 7600 : kit === '909' ? 6800 : kit === '404' ? 4200 : 6200;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = hpHz * (vc.modActive ? 0.6 + vc.modX * 0.9 : 1);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, time);
    hg.gain.linearRampToValueAtTime(velocity * p.level * (kit === '404' ? 0.24 : 0.22), time + 0.001);
    hg.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    hp.connect(hg);
    hg.connect(dest);

    const oscCount = kit === '404' ? 3 : 4;
    for (let i = 0; i < oscCount; i++) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = freqs[i] * (kit === '909' ? 1.18 : 1);
      o.connect(hp);
      o.start(time);
      o.stop(time + decay + 0.01);
    }
    if (srcNoise) {
      const ns = ctx.createBufferSource();
      ns.buffer = srcNoise;
      const ng = ctx.createGain();
      ng.gain.value = kit === '909' ? 0.8 : 0.45;
      ns.connect(ng);
      ng.connect(hp);
      ns.start(time, rng.next() * 0.8, decay + 0.02);
    }
    vc.onPulse('tone', time, velocity, ratio);
    return;
  }

  // channel === 'noise': kit clap / rim / dusty crunch
  const p = patch.synth.noise;
  if (!srcNoise) return;
  const decay = Math.max(0.035, Math.min(0.45, p.decayMs / 1000));
  const bursts = kit === '808' || kit === '909' ? 3 : 1;
  for (let b = 0; b < bursts; b++) {
    const bt = time + b * 0.009;
    const ns = ctx.createBufferSource();
    ns.buffer = srcNoise;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = kit === '404' ? 2200 : kit === '707' ? 1850 : 1450;
    flt.Q.value = kit === '404' ? 1.2 : 1.8;
    const ng = ctx.createGain();
    const peak = velocity * p.level * (b === bursts - 1 ? 0.54 : 0.34);
    const dur = b === bursts - 1 ? decay : 0.016;
    ng.gain.setValueAtTime(0.0001, bt);
    ng.gain.linearRampToValueAtTime(peak, bt + 0.001);
    ng.gain.exponentialRampToValueAtTime(0.0001, bt + dur);
    ns.connect(flt);
    flt.connect(ng);
    ng.connect(dest);
    ns.start(bt, rng.next() * 0.9, dur + 0.02);
  }
  vc.onPulse('noise', time, velocity);
}

/** Kit Perc / Tom / Cowbell / Conga / Stab */
export function triggerPerc(
  vc: ExtendedVoiceContext,
  time: number,
  velocity: number,
  ratioIndex = 0
): void {
  const { ctx, dest, patch, pinkBuffer, rng } = vc;
  const p = patch.synth.perc;
  const ratios = patch.intervalRatios;
  const ratio = ratios[ratioIndex % ratios.length] || 1;
  const decay = Math.max(0.025, p.decayMs / 1000);
  const f = Math.max(60, Math.min(3600, p.freqHz * (p.mode === 'cowbell' ? 1 : Math.min(2, ratio))));

  if (p.mode === 'cowbell') {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'square';
    o2.type = 'square';
    o1.frequency.setValueAtTime(f, time);
    o2.frequency.setValueAtTime(f * 1.481, time);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 1.25;
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * p.level * 0.52, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    o1.connect(bp);
    o2.connect(bp);
    bp.connect(g);
    g.connect(dest);
    o1.start(time);
    o2.start(time);
    o1.stop(time + decay + 0.02);
    o2.stop(time + decay + 0.02);
  } else if (p.mode === 'stab') {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(9000, f * 4.5), time);
    lp.frequency.exponentialRampToValueAtTime(Math.max(240, f * 1.1), time + decay);
    lp.Q.value = 3.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * p.level * 0.34, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    lp.connect(g);
    g.connect(dest);
    for (const mult of [1, 1.1892, 1.4983]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.5 * mult, time);
      o.connect(lp);
      o.start(time);
      o.stop(time + decay + 0.02);
    }
  } else {
    const o = ctx.createOscillator();
    o.type = p.mode === 'conga' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f * (p.mode === 'tom' ? 1.55 : 1.32), time);
    o.frequency.exponentialRampToValueAtTime(Math.max(48, f), time + (p.mode === 'tom' ? 0.06 : 0.035));
    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * p.level * 0.62, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    if (p.drive > 0.08) {
      const sh = ctx.createWaveShaper();
      sh.curve = makeDriveCurve(p.drive);
      o.connect(sh);
      sh.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(dest);
    o.start(time);
    o.stop(time + decay + 0.02);
    if (p.mode === 'conga' && pinkBuffer) {
      const ns = ctx.createBufferSource();
      ns.buffer = pinkBuffer;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(velocity * p.level * 0.14, time);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
      ns.connect(ng);
      ng.connect(dest);
      ns.start(time, rng.next() * 0.4, 0.02);
    }
  }
  vc.onPulse('perc', time, velocity, ratio);
}

/** G-Funk portamento mono lead with vibrato LFO & warm lowpass filter */
export function triggerLead(
  vc: ExtendedVoiceContext,
  time: number,
  velocity: number,
  ratioIndex = 0
): void {
  const { ctx, dest, patch } = vc;
  const p = patch.synth.lead;
  const ratios = patch.intervalRatios;
  const ratio = ratios[ratioIndex % ratios.length] || 1;
  const targetFreq = Math.max(80, Math.min(4800, p.baseFreqHz * ratio * (vc.modActive ? 0.75 + (1 - vc.modY) * 0.6 : 1)));
  const startFreq = vc.lastLeadFreq > 0 ? vc.lastLeadFreq : targetFreq * 0.94;
  vc.setLastLeadFreq(targetFreq);

  const gateSec = Math.max(0.04, p.gateMs / 1000);
  const glideSec = Math.max(0.004, p.glideMs / 1000);

  const osc = ctx.createOscillator();
  osc.type = p.wave;
  osc.frequency.setValueAtTime(startFreq, time);
  osc.frequency.exponentialRampToValueAtTime(targetFreq, time + Math.min(glideSec, gateSec * 0.85));

  let lfo: OscillatorNode | null = null;
  if (p.vibratoDepth > 0.02 && p.vibratoHz > 0.1) {
    lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = p.vibratoHz;
    lfoGain.gain.setValueAtTime(0.001, time);
    lfoGain.gain.linearRampToValueAtTime(targetFreq * p.vibratoDepth * 0.032, time + gateSec * 0.45);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
  }

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.max(220, p.cutoffHz * (vc.modActive ? 0.5 + vc.modX * 1.4 : 1)), time);
  lp.Q.value = p.wave === 'sine' ? 1.0 : 3.2;

  const g = ctx.createGain();
  const peak = velocity * p.level * (p.wave === 'sawtooth' ? 0.28 : 0.42);
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(peak, time + 0.012);
  g.gain.setValueAtTime(peak * 0.88, time + gateSec * 0.72);
  g.gain.exponentialRampToValueAtTime(0.0001, time + gateSec);

  osc.connect(lp);
  lp.connect(g);
  g.connect(dest);
  osc.start(time);
  osc.stop(time + gateSec + 0.03);
  if (lfo) {
    lfo.start(time);
    lfo.stop(time + gateSec + 0.03);
  }
  vc.onPulse('lead', time, velocity, ratio);
}

/** Tempo-synced arpeggiator note burst using patch intervalRatios */
export function triggerArp(
  vc: ExtendedVoiceContext,
  time: number,
  velocity: number,
  ratioIndex = 0
): void {
  const { ctx, dest, patch, rng } = vc;
  const p = patch.synth.arp;
  const ratios = patch.intervalRatios;
  const poolLen = Math.max(1, ratios.length);
  const count = p.rate;
  const noteGap = Math.max(0.025, 60 / Math.max(40, Math.min(240, patch.bpm)) / 4 / count);
  const gateSec = Math.max(0.02, Math.min(noteGap * 1.8, p.gateMs / 1000));

  for (let i = 0; i < count; i++) {
    const seqIdx = vc.nextArpStep();
    let idx = ratioIndex % poolLen;
    if (p.direction === 'up') idx = (ratioIndex + seqIdx) % poolLen;
    else if (p.direction === 'down') idx = (ratioIndex - (seqIdx % poolLen) + poolLen * 4) % poolLen;
    else if (p.direction === 'updown') {
      const span = Math.max(1, poolLen * 2 - 2);
      const pos = seqIdx % span;
      idx = (ratioIndex + (pos < poolLen ? pos : span - pos)) % poolLen;
    } else idx = rng.int(0, poolLen - 1);

    const oct = p.octaves === 2 && (Math.floor(seqIdx / poolLen) % 2 === 1) ? 2 : 1;
    const freq = Math.max(60, Math.min(6400, p.baseFreqHz * (ratios[idx] || 1) * oct));
    const t0 = time + i * noteGap;

    const osc = ctx.createOscillator();
    osc.type = p.wave;
    osc.frequency.setValueAtTime(freq, t0);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const baseCut = Math.max(200, p.cutoffHz * (vc.modActive ? 0.5 + vc.modX * 1.6 : 1));
    lp.frequency.setValueAtTime(Math.min(12000, baseCut * 1.65), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(160, baseCut * 0.45), t0 + gateSec);
    lp.Q.value = 4.2;

    const g = ctx.createGain();
    const peak = velocity * p.level * 0.28;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + gateSec);

    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + gateSec + 0.02);
  }
  vc.onPulse('arp', time, velocity);
}

/** FX synth: laser zap, noise riser, downlifter, siren, sub drop */
export function triggerSfx(
  vc: ExtendedVoiceContext,
  time: number,
  velocity: number
): void {
  const { ctx, dest, patch, whiteBuffer, pinkBuffer, rng } = vc;
  const p = patch.synth.sfx;
  const dur = Math.max(0.05, Math.min(2.4, p.durationMs / 1000));
  const fStart = Math.max(25, p.startFreqHz);
  const fEnd = Math.max(20, p.endFreqHz);

  if (p.mode === 'riser' || p.mode === 'down') {
    const buf = whiteBuffer ?? pinkBuffer;
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = Math.max(0.8, p.q);
    bp.frequency.setValueAtTime(p.mode === 'riser' ? Math.min(fStart, fEnd) : Math.max(fStart, fEnd), time);
    bp.frequency.exponentialRampToValueAtTime(p.mode === 'riser' ? Math.max(fStart, fEnd) : Math.min(fStart, fEnd), time + dur);
    const g = ctx.createGain();
    if (p.mode === 'riser') {
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(Math.max(0.02, velocity * p.level * 0.56), time + dur * 0.92);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    } else {
      g.gain.setValueAtTime(Math.max(0.02, velocity * p.level * 0.52), time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    }
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(time, rng.next() * 0.5, dur + 0.03);
  } else {
    const osc = ctx.createOscillator();
    osc.type = p.mode === 'subdrop' ? 'sine' : p.mode === 'siren' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(p.mode === 'subdrop' ? Math.max(120, fStart * 0.25) : fStart, time);
    osc.frequency.exponentialRampToValueAtTime(p.mode === 'subdrop' ? 32 : fEnd, time + dur);
    if (p.mode === 'siren') {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = 6;
      lg.gain.value = 95;
      lfo.connect(lg);
      lg.connect(osc.frequency);
      lfo.start(time);
      lfo.stop(time + dur + 0.02);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(velocity * p.level * 0.36, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }
  vc.onPulse('sfx', time, velocity);
}
