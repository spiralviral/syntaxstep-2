import { makeDriveCurve } from './dsp';
import type { ChannelId, StudioPatch } from '../types';
import { SeededRNG } from '../utils/prng';

export interface ChannelFx {
  tune: number; attack: number; decay: number; // instrument lanes only
  cutoff: number; resonance: number; drive: number; chorus: number; delay: number; reverb: number; pan: number;
}
export const FLAT: ChannelFx = { tune: 0, attack: 1, decay: 1, cutoff: 18000, resonance: 0.7, drive: 0, chorus: 0, delay: 0, reverb: 0, pan: 0 };

const CLUB: Partial<Record<ChannelId, Partial<ChannelFx>>> = { click: { reverb: 0.12 }, noise: { reverb: 0.2 }, perc: { delay: 0.2, reverb: 0.15, pan: 0.25 }, lead: { delay: 0.25, reverb: 0.25 }, arp: { delay: 0.3, chorus: 0.25, pan: -0.25 }, grain: { chorus: 0.4, reverb: 0.35 }, sfx: { delay: 0.3, reverb: 0.4 } };
const extra = (genre = ''): Partial<Record<ChannelId, Partial<ChannelFx>>> => {
  if (/lofi|vapor|breakbeat|hip-hop/.test(genre)) return { sub: { drive: 0.15 }, click: { cutoff: 7000, reverb: 0.15 }, tone: { cutoff: 8000 }, grain: { cutoff: 5000, chorus: 0.6, reverb: 0.3 }, lead: { cutoff: 4500, chorus: 0.4, reverb: 0.35 } };
  if (/psy|neuro|glitch|noise|phonk/.test(genre)) return { sub: { drive: 0.2 }, byte: { drive: 0.25 }, arp: { delay: 0.4, resonance: 4, cutoff: 9000 } };
  if (/trance|dubstep|forest/.test(genre)) return { lead: { reverb: 0.5, delay: 0.35, chorus: 0.4 }, grain: { reverb: 0.55, chorus: 0.5 } };
  return {};
};

export const getFx = (patch: StudioPatch, ch: ChannelId): ChannelFx =>
  ({ ...FLAT, ...CLUB[ch], ...extra(patch.genre)[ch], ...patch.channelFx?.[ch] });

type Bus = { input: GainNode; filter: BiquadFilterNode; shaper: WaveShaperNode; chorus: GainNode; send: GainNode; wet: GainNode; pan: StereoPannerNode; echo: DelayNode; drive: number };
const buses = new WeakMap<AudioNode, Map<ChannelId, Bus>>();
const reverbs = new WeakMap<AudioNode, ConvolverNode>();
const rooms = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/** Deterministic stereo room impulse keyed by seed so identical compositions render identically. */
export function generateDeterministicRoomImpulse(
  sampleRate: number,
  seed: string,
  durationSec = 2.0,
  decayPower = 3.0
): { left: Float32Array; right: Float32Array } {
  const length = Math.max(1, Math.round(sampleRate * durationSec));
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const rngL = new SeededRNG(`${seed}:reverb:L`);
  const rngR = new SeededRNG(`${seed}:reverb:R`);
  for (let i = 0; i < length; i++) {
    const env = Math.pow(1 - i / length, decayPower);
    left[i] = (rngL.next() * 2 - 1) * env;
    right[i] = (rngR.next() * 2 - 1) * env;
  }
  return { left, right };
}

function room(ctx: BaseAudioContext, seed: string): AudioBuffer {
  let bySeed = rooms.get(ctx);
  if (!bySeed) {
    bySeed = new Map();
    rooms.set(ctx, bySeed);
  }
  const key = seed.trim() || 'syntaxstep';
  let ir = bySeed.get(key);
  if (!ir) {
    const data = generateDeterministicRoomImpulse(ctx.sampleRate, key, 2.0, 3.0);
    ir = ctx.createBuffer(2, data.left.length, ctx.sampleRate);
    ir.getChannelData(0).set(data.left);
    ir.getChannelData(1).set(data.right);
    bySeed.set(key, ir);
  }
  return ir;
}

/** One persistent chain per channel: drive → filter → pan → dry, chorus, tempo delay, reverb */
export function channelInput(ctx: BaseAudioContext, dest: AudioNode, patch: StudioPatch, ch: ChannelId): AudioNode {
  let map = buses.get(dest);
  if (!map) buses.set(dest, (map = new Map()));
  let b = map.get(ch);
  if (!b) {
    const g = () => ctx.createGain();
    const input = g(), shaper = ctx.createWaveShaper(), filter = ctx.createBiquadFilter(), pan = ctx.createStereoPanner();
    const chorus = g(), send = g(), wet = g(), echo = ctx.createDelay(2), feedback = g();
    input.connect(shaper).connect(filter).connect(pan).connect(dest);
    const wobble = ctx.createDelay(0.05), lfo = ctx.createOscillator(), depth = g();
    wobble.delayTime.value = 0.018;
    lfo.frequency.value = 0.8;
    depth.gain.value = 0.004;
    lfo.connect(depth).connect(wobble.delayTime);
    lfo.start();
    pan.connect(chorus).connect(wobble).connect(dest);
    pan.connect(send).connect(echo).connect(dest);
    feedback.gain.value = 0.35;
    echo.connect(feedback).connect(echo);
    // One shared deterministic reverb per output keeps CPU low across ten channels
    let verb = reverbs.get(dest);
    if (!verb) {
      verb = ctx.createConvolver();
      verb.buffer = room(ctx, patch.seed || 'syntaxstep');
      verb.connect(dest);
      reverbs.set(dest, verb);
    }
    pan.connect(wet).connect(verb);
    b = { input, filter, shaper, chorus, send, wet, pan, echo, drive: -1 };
    map.set(ch, b);
  }
  const fx = getFx(patch, ch);
  if (fx.drive !== b.drive) {
    b.shaper.curve = fx.drive > 0 ? makeDriveCurve(fx.drive) : null;
    b.drive = fx.drive;
  }
  b.filter.frequency.value = fx.cutoff;
  b.filter.Q.value = fx.resonance;
  b.chorus.gain.value = fx.chorus;
  b.send.gain.value = fx.delay;
  b.wet.gain.value = fx.reverb * 0.6;
  b.pan.pan.value = fx.pan;
  b.echo.delayTime.value = Math.min(2, 45 / patch.bpm);
  return b.input;
}
