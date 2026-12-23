import type { ExtendedVoiceContext } from './extendedVoices';

/** Explicit-pitch mono lead voice with portamento glide and vibrato for Phase 3 playback. */
export function triggerLeadPitch(
  vc: ExtendedVoiceContext,
  time: number,
  velocity: number,
  freqHz: number,
  durationSec?: number
): void {
  const { ctx, dest, patch } = vc;
  const p = patch.synth.lead;
  const targetFreq = Math.max(60, Math.min(5200, freqHz));
  const startFreq = vc.lastLeadFreq > 0 ? vc.lastLeadFreq : targetFreq * 0.96;
  vc.setLastLeadFreq(targetFreq);

  const gateSec = Math.max(0.04, durationSec ?? p.gateMs / 1000);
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
  vc.onPulse('lead', time, velocity);
}

/** Explicit-pitch single arpeggio note trigger driven by harmony-aware Phase 3 events. */
export function triggerArpPitch(
  vc: ExtendedVoiceContext,
  time: number,
  velocity: number,
  freqHz: number,
  durationSec?: number
): void {
  const { ctx, dest, patch } = vc;
  const p = patch.synth.arp;
  const freq = Math.max(60, Math.min(6400, freqHz));
  const gateSec = Math.max(0.03, durationSec ?? p.gateMs / 1000);

  const osc = ctx.createOscillator();
  osc.type = p.wave;
  osc.frequency.setValueAtTime(freq, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const baseCut = Math.max(200, p.cutoffHz * (vc.modActive ? 0.5 + vc.modX * 1.6 : 1));
  lp.frequency.setValueAtTime(Math.min(12000, baseCut * 1.65), time);
  lp.frequency.exponentialRampToValueAtTime(Math.max(160, baseCut * 0.45), time + gateSec);
  lp.Q.value = 4.2;

  const g = ctx.createGain();
  const peak = velocity * p.level * 0.28;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(peak, time + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, time + gateSec);

  osc.connect(lp);
  lp.connect(g);
  g.connect(dest);
  osc.start(time);
  osc.stop(time + gateSec + 0.02);
  vc.onPulse('arp', time, velocity);
}
