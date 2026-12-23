import type { ChannelId, StudioPatch } from '../types';
import { ALL_CHANNELS } from '../data/constants';
import { createCompositionPlan } from '../composition/plan';
import { BassGlideState } from './bassGlideState';
import { getCachedBytebeatBuffer } from './bytebeatCache';
import { createChannelRandomStreams } from './channelRandom';
import { buildNoiseBuffers, buildReverbImpulseBuffer } from './dsp';
import { createMasterAudioGraph } from './graph';
import type { ExtendedVoiceContext } from './extendedVoices';
import { dispatchChannelVoice } from './voiceDispatch';
import type { VoiceContext } from './voices';

export type OfflineRenderMode = 'loop' | 'arrangement';

export interface OfflineRenderOptions {
  mode?: OfflineRenderMode;
  bars?: number;
  sampleRate?: number;
  tailSeconds?: number;
}

export interface OfflineRenderResult {
  blob: Blob;
  sampleRate: number;
  frameCount: number;
  musicalDurationSeconds: number;
  durationSeconds: number;
  peak: number;
  rms: number;
}

const MAX_RENDER_SECONDS = 240;
const DEFAULT_SAMPLE_RATE = 48_000;
const DEFAULT_TAIL_SECONDS = 2;

function channelIsAudible(patch: StudioPatch, channel: ChannelId): boolean {
  const anySolo = ALL_CHANNELS.some((id) => patch.synth[id]?.solo);
  const voice = patch.synth[channel];
  return anySolo ? voice.solo : !voice.muted;
}

function sourceStep(sourceEventId: string): number {
  const value = Number(sourceEventId.slice(sourceEventId.lastIndexOf(':') + 1));
  if (!Number.isInteger(value) || value < 0 || value >= 32) {
    throw new Error(`Invalid source event id in arrangement: ${sourceEventId}`);
  }
  return value;
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
}

/** Encode interleaved stereo IEEE samples as a standard 16-bit PCM WAV file. */
export function encodePcm16Wav(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number
): Blob {
  if (left.length === 0 || left.length !== right.length) {
    throw new Error('WAV export requires non-empty, equal-length stereo channels.');
  }
  if (!Number.isInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new Error('WAV sample rate must be an integer between 8000 and 192000 Hz.');
  }

  const channels = 2;
  const bitsPerSample = 16;
  const blockAlign = channels * (bitsPerSample / 8);
  const dataBytes = left.length * blockAlign;
  const bytes = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(bytes);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < left.length; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, Math.round(l < 0 ? l * 32768 : l * 32767), true);
    view.setInt16(offset + 2, Math.round(r < 0 ? r * 32768 : r * 32767), true);
    offset += blockAlign;
  }

  return new Blob([bytes], { type: 'audio/wav' });
}

function createRenderContexts(
  context: OfflineAudioContext,
  patch: StudioPatch,
  graph: ReturnType<typeof createMasterAudioGraph>
): { voice: VoiceContext; extended: ExtendedVoiceContext } {
  const buffers = buildNoiseBuffers(context, patch.seed);
  graph.convolver.buffer = buildReverbImpulseBuffer(context, patch.seed);
  graph.droneGain.gain.value = patch.synth.drone.enabled ? patch.synth.drone.level * 0.16 : 0;
  graph.droneOscL.frequency.value = Math.max(24, patch.synth.drone.freqHz);
  graph.droneOscR.frequency.value = Math.max(24, patch.synth.drone.freqHz + patch.synth.drone.detuneHz);

  const streams = createChannelRandomStreams(patch.seed);
  const bassGlide = new BassGlideState();
  const bytebeatCache = new Map<string, AudioBuffer>();
  let tonePan = 1;
  let lastLeadFrequency = 0;
  let arpStepCounter = 0;
  const onPulse = () => undefined;

  const voice: VoiceContext = {
    ctx: context,
    dest: graph.busInput,
    limiter: graph.limiter,
    patch,
    rng: streams.sub,
    impulseBuffer: buffers.impulse,
    whiteBuffer: buffers.white,
    pinkBuffer: buffers.pink,
    modActive: false,
    modX: 0.5,
    modY: 0.5,
    nextTonePan: () => (tonePan *= -1),
    getBytebeatBuffer: (formula, clockHz, bits) =>
      getCachedBytebeatBuffer(context, patch.seed, formula, clockHz, bits, bytebeatCache),
    onPulse,
  };

  const extended: ExtendedVoiceContext = {
    ctx: context,
    dest: graph.busInput,
    patch,
    rng: streams.sub,
    whiteBuffer: buffers.white,
    pinkBuffer: buffers.pink,
    modActive: false,
    modX: 0.5,
    modY: 0.5,
    lastLeadFreq: 0,
    setLastLeadFreq: (frequency) => { lastLeadFrequency = frequency; },
    getPreviousBassFrequency: () => bassGlide.getPreviousFrequency(),
    setPreviousBassFrequency: (frequency) => bassGlide.setPreviousFrequency(frequency),
    arpStepCounter: 0,
    nextArpStep: () => {
      const current = arpStepCounter;
      arpStepCounter++;
      return current;
    },
    onPulse,
  };

  Object.defineProperty(extended, 'lastLeadFreq', {
    get: () => lastLeadFrequency,
    set: (frequency: number) => { lastLeadFrequency = frequency; },
    enumerable: true,
  });
  Object.defineProperty(extended, 'arpStepCounter', {
    get: () => arpStepCounter,
    set: (value: number) => { arpStepCounter = value; },
    enumerable: true,
  });

  return { voice, extended };
}

function scheduleVoice(
  voice: VoiceContext,
  extended: ExtendedVoiceContext,
  channel: ChannelId,
  time: number,
  velocity: number,
  ratioIndex: number,
  ratchet: number,
  stepDuration: number,
  random: ReturnType<typeof createChannelRandomStreams>[ChannelId]
): void {
  voice.rng = extended.rng = random;
  for (let hit = 0; hit < ratchet; hit++) {
    const subTime = time + (stepDuration / ratchet) * hit;
    const hitVelocity = velocity * (hit === 0 ? 1 : Math.pow(0.84, hit));
    dispatchChannelVoice(voice, extended, channel, subTime, hitVelocity, ratioIndex);
  }
}

export async function renderPatchToWav(
  patch: StudioPatch,
  options: OfflineRenderOptions = {}
): Promise<OfflineRenderResult> {
  const mode = options.mode ?? 'loop';
  const bars = mode === 'loop'
    ? Math.max(1, Math.min(64, Math.floor(options.bars ?? 8)))
    : 0;
  const bpm = Math.max(40, Math.min(240, patch.bpm));
  const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const tailSeconds = Math.max(0.25, Math.min(8, options.tailSeconds ?? DEFAULT_TAIL_SECONDS));
  if (!Number.isInteger(sampleRate) || sampleRate < 22_050 || sampleRate > 96_000) {
    throw new Error('Render sample rate must be between 22050 and 96000 Hz.');
  }

  const arrangement = mode === 'arrangement' ? createCompositionPlan(patch) : null;
  const renderBars = mode === 'arrangement' ? arrangement!.songBars : bars;
  if (renderBars < 1) throw new Error('This patch has no finite arrangement to render.');
  const musicalDurationSeconds = renderBars * 4 * 60 / bpm;
  const durationSeconds = musicalDurationSeconds + tailSeconds;
  if (durationSeconds > MAX_RENDER_SECONDS) {
    throw new Error(`Render is ${Math.ceil(durationSeconds)} seconds; the current safety limit is ${MAX_RENDER_SECONDS} seconds.`);
  }

  const OfflineContext = globalThis.OfflineAudioContext;
  if (typeof OfflineContext === 'undefined') {
    throw new Error('Offline audio rendering is not supported by this browser.');
  }

  const frameCount = Math.ceil(durationSeconds * sampleRate);
  const context = new OfflineContext(2, frameCount, sampleRate);
  const graph = createMasterAudioGraph(context, patch);
  const { voice, extended } = createRenderContexts(context, patch, graph);
  const streams = createChannelRandomStreams(patch.seed);
  const stepDuration = 60 / bpm / 4;
  const swingSeconds = stepDuration * (patch.swing / 100) * 0.6;

  if (mode === 'loop') {
    const anySolo = ALL_CHANNELS.some((channel) => patch.synth[channel]?.solo);
    for (let songStep = 0; songStep < renderBars * 16; songStep++) {
      const patternStep = songStep % patch.stepCount;
      const time = songStep * stepDuration + (patternStep % 2 === 1 ? swingSeconds : 0);
      for (const channel of ALL_CHANNELS) {
        const lane = patch.synth[channel];
        const cell = patch.patterns[channel]?.[patternStep];
        const audible = anySolo ? lane.solo : !lane.muted;
        if (!cell?.active || !audible) continue;
        const random = streams[channel];
        if (random.next() * 100 > lane.probability) continue;
        scheduleVoice(
          voice, extended, channel, time, cell.velocity, cell.ratioIndex,
          cell.ratchet || 1, stepDuration, random
        );
      }
    }
  } else {
    for (const clip of arrangement!.clips) {
      const channel = clip.channel;
      const lane = patch.synth[channel];
      if (!channelIsAudible(patch, channel)) continue;
      const random = streams[channel];
      for (const event of clip.events) {
        if (random.next() * 100 > lane.probability) continue;
        const patternStep = sourceStep(event.sourceEventId);
        const time = event.startTick * (60 / bpm / 96) +
          (patternStep % 2 === 1 ? swingSeconds : 0);
        scheduleVoice(
          voice, extended, channel, time, event.velocity, event.pitch.ratioIndex,
          event.ratchet || 1, stepDuration, random
        );
      }
    }
  }

  const output = await context.startRendering();
  const left = output.getChannelData(0);
  const right = output.numberOfChannels > 1 ? output.getChannelData(1) : left;
  const blob = encodePcm16Wav(left, right, sampleRate);

  let sumSquares = 0;
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    const l = left[i];
    const r = right[i];
    sumSquares += l * l + r * r;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  const rms = Math.sqrt(sumSquares / Math.max(1, left.length * 2));

  return {
    blob,
    sampleRate,
    frameCount: output.length,
    musicalDurationSeconds,
    durationSeconds: output.duration,
    peak,
    rms,
  };
}
