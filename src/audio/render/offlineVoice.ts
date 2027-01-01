import type { SeededRNG } from '../../utils/prng';
import type { InstrumentDefinition } from '../instruments/catalog';
import { LOCAL_SAMPLE_BANK, selectSampleAsset } from '../samples/bank';
import type { DecodedPcmSample, DecodedSampleBank } from '../samples/codec';
import { getSynthesisRecipe, getSynthesisRecipeDurationSamples, renderSynthesisRecipe } from '../synthesisRecipes';

export interface OfflineVoiceOptions {
  sampleRate: number;
  gateSec: number;
  maxSamples: number;
  pitchesMidi: number[];
  velocity: number;
  gain: number;
  rng: SeededRNG;
  sampleBank?: DecodedSampleBank;
}

export type OfflineVoiceWriter = (sampleOffset: number, sample: number) => void;

function readSampleMono(sample: DecodedPcmSample, position: number): number {
  if (position < 0 || position >= sample.frameCount) return 0;
  const index = Math.floor(position);
  const next = Math.min(sample.frameCount - 1, index + 1);
  const fraction = position - index;
  let value = 0;
  for (const channel of sample.channels) value += channel[index] + (channel[next] - channel[index]) * fraction;
  return value / Math.max(1, sample.channels.length);
}

function waveformValue(type: OscillatorType | undefined, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (type ?? 'sine') {
    case 'triangle': return 1 - 4 * Math.abs(p - 0.5);
    case 'square': return p < 0.5 ? 1 : -1;
    case 'sawtooth': return 2 * p - 1;
    case 'sine':
    default: return Math.sin(p * Math.PI * 2);
  }
}

function envelopeAt(time: number, attack: number, decay: number, sustain: number): number {
  if (attack > 0 && time < attack) return time / attack;
  const decayTime = Math.max(0, time - attack);
  if (decay <= 0) return sustain;
  const decayed = Math.exp(-decayTime / decay);
  return sustain > 0 ? sustain + (1 - sustain) * decayed : decayed;
}

/**
 * Deterministic PCM voice renderer for the shared instrument catalogue.
 * It uses the catalogue's procedural layers; decoded sample playback remains
 * the responsibility of the live sample-voice path.
 */
export function renderCatalogInstrument(
  instrument: InstrumentDefinition,
  options: OfflineVoiceOptions,
  write: OfflineVoiceWriter
): void {
  if (options.maxSamples <= 0 || instrument.layers.length === 0) return;
  const recipe = getSynthesisRecipe(instrument.id);
  if (recipe) {
    const pitches = options.pitchesMidi.length > 0 ? options.pitchesMidi : [60];
    const frames = Math.min(options.maxSamples,
      getSynthesisRecipeDurationSamples(recipe, options.gateSec, options.sampleRate));
    const mixed = new Float32Array(frames);
    const noteScale = 1 / Math.sqrt(pitches.length);
    for (let note = 0; note < pitches.length; note++) {
      const midi = pitches[note];
      renderSynthesisRecipe(recipe, {
        sampleRate: options.sampleRate, gateSec: options.gateSec, maxSamples: frames,
        baseHz: 440 * Math.pow(2, (midi - 69) / 12),
        velocity: options.velocity, gain: options.gain,
        rng: options.rng.fork(recipe.id + ':' + note + ':' + midi),
      }, (offset, sample) => { mixed[offset] += sample * noteScale; });
    }
    for (let i = 0; i < frames; i++) write(i, mixed[i]);
    return;
  }

  const sampleRate = Math.max(8000, options.sampleRate);
  const gateSec = Math.max(0.01, options.gateSec);
  const attack = Math.max(0.001, instrument.envelope.attack);
  const decay = Math.max(0.001, instrument.envelope.decay);
  const sustain = Math.max(0, Math.min(1, instrument.envelope.sustain));
  const release = Math.max(0.008, Math.min(1.5, instrument.envelope.release));
  const releaseStart = sustain <= 0.015 ? Math.max(gateSec, attack + decay) : gateSec;
  const releaseLevel = envelopeAt(releaseStart, attack, decay, sustain);
  const voiceSamples = Math.min(
    options.maxSamples,
    Math.max(1, Math.ceil((releaseStart + release) * sampleRate))
  );
  const pitchCount = Math.max(1, options.pitchesMidi.length);
  const layerEnergy = Math.sqrt(instrument.layers.reduce((sum, layer) => sum + layer.gain ** 2, 0));
  const layerScale = layerEnergy > 1 ? 1 / layerEnergy : 1;
  const voiceGain = Math.max(0, Math.min(1, options.velocity)) * options.gain * 0.82 * layerScale;
  const pitchMod = instrument.modulation.find((mod) => mod.target === 'pitch');
  const cutoffMod = instrument.modulation.find((mod) => mod.target === 'cutoff');
  const filter = instrument.filter;
  const cutoffBase = Math.max(30, Math.min(sampleRate * 0.45, filter.cutoffHz));
  const sampleLayers = new Map<string, { pcm: DecodedPcmSample; gain: number; rate: number } | undefined>();
  for (const layer of instrument.layers) {
    if (layer.sourceType !== 'sample') continue;
    const asset = layer.sampleId
      ? LOCAL_SAMPLE_BANK.find((sample) => sample.id === layer.sampleId)
      : layer.sampleFamily
        ? selectSampleAsset(layer.sampleFamily, options.velocity, options.rng)
        : undefined;
    const pcm = asset ? options.sampleBank?.[asset.id] : undefined;
    sampleLayers.set(layer.id, pcm && asset ? {
      pcm,
      gain: Math.pow(10, asset.gainDb / 20),
      rate: Math.pow(2, (asset.tuneSemitones + layer.tuneSemitones) / 12),
    } : undefined);
  }

  let lowState = 0;
  let highInput = 0;
  let highState = 0;
  let bandState = 0;

  for (let i = 0; i < voiceSamples; i++) {
    const time = i / sampleRate;
    let env = envelopeAt(time, attack, decay, sustain);
    if (time >= releaseStart) {
      env = releaseLevel * Math.exp(-5 * (time - releaseStart) / release);
    }

    let mixed = 0;
    for (let p = 0; p < pitchCount; p++) {
      const midi = options.pitchesMidi[p] ?? 60;
      const baseHz = 440 * Math.pow(2, (midi - 69) / 12);
      for (const layer of instrument.layers) {
        const tunedHz = baseHz * Math.pow(2, layer.tuneSemitones / 12) *
          Math.pow(2, (layer.detuneCents ?? 0) / 1200);
        let source = 0;
        if (layer.sourceType === 'noise') {
          source = options.rng.next() * 2 - 1;
        } else if (layer.sourceType === 'sample') {
          const sampleLayer = sampleLayers.get(layer.id);
          source = sampleLayer
            ? readSampleMono(sampleLayer.pcm, time * sampleLayer.pcm.sampleRate * sampleLayer.rate) * sampleLayer.gain
            : 0;
        } else {
          let phaseCycles = tunedHz * time;
          if (pitchMod && pitchMod.rateHz > 0) {
            phaseCycles += (pitchMod.depth * tunedHz / (Math.PI * 2 * pitchMod.rateHz)) *
              Math.sin(Math.PI * 2 * pitchMod.rateHz * time);
          }
          if (layer.sourceType === 'fm') {
            phaseCycles += Math.sin(Math.PI * 2 * tunedHz * 2.37 * time) * 0.035;
          }
          source = waveformValue(layer.waveform, phaseCycles);
        }

        const transient = layer.sourceType !== 'sample' && sustain <= 0.015 && layer.decaySec > 0
          ? Math.exp(-time / Math.max(0.008, layer.decaySec))
          : 1;
        mixed += source * layer.gain * transient;
      }
    }

    mixed /= Math.sqrt(pitchCount);
    const cutoffMotion = cutoffMod && cutoffMod.rateHz > 0
      ? 1 + cutoffMod.depth * Math.sin(Math.PI * 2 * cutoffMod.rateHz * time)
      : 1;
    const envelopeMotion = 1 + filter.envelopeAmount * env;
    const cutoff = Math.max(30, Math.min(sampleRate * 0.45, cutoffBase * cutoffMotion * envelopeMotion));
    const alpha = 1 - Math.exp((-Math.PI * 2 * cutoff) / sampleRate);

    let filtered = mixed;
    if (filter.type === 'highpass') {
      lowState += alpha * (mixed - lowState);
      highState = alpha * (highState + mixed - highInput);
      highInput = mixed;
      filtered = highState;
    } else if (filter.type === 'bandpass') {
      const highpassCutoff = Math.max(30, cutoff * 0.5);
      const lowpassCutoff = Math.min(sampleRate * 0.45, cutoff * 1.8);
      const highpassAlpha = 1 - Math.exp((-Math.PI * 2 * highpassCutoff) / sampleRate);
      const lowpassAlpha = 1 - Math.exp((-Math.PI * 2 * lowpassCutoff) / sampleRate);
      highState = highpassAlpha * (highState + mixed - highInput);
      highInput = mixed;
      bandState += lowpassAlpha * (highState - bandState);
      filtered = bandState;
    } else {
      lowState += alpha * (mixed - lowState);
      filtered = lowState;
    }

    if (instrument.drive && instrument.drive > 0) {
      const amount = 1 + Math.min(8, instrument.drive * 7);
      filtered = Math.tanh(filtered * amount) / Math.tanh(amount);
    }
    write(i, filtered * env * voiceGain);
  }
}
