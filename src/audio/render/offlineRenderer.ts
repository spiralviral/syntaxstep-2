import type { CompiledArrangementTimeline, CompiledTimelineEvent } from '../../composer/arrangement/types';
import { selectOrchestration } from '../../composer/orchestration/selection';
import { PPQ } from '../../composer/types';
import { SeededRNG } from '../../utils/prng';
import { getInstrumentDefinition } from '../instruments/catalog';
import type { InstrumentDefinition } from '../instruments/catalog';
import { renderCatalogInstrument } from './offlineVoice';
import { computeAutoMixPlan } from '../processing/buses';
import { applyGenreMasterProcessing, applyTransparentLimiter, getMasterProfileForGenre } from '../processing/master';
import { analyzeAudioBuffer, dbfsToLinear, type AudioMeteringReport } from '../processing/metering';
import { buildSidechainGainCurve } from '../processing/sidechain';

export interface OfflineRenderOptions {
  sampleRate?: number;
  tailSec?: number;
  seed?: string;
  maxDurationSec?: number;
  onProgress?: (fraction01: number) => void;
  signal?: { aborted: boolean };
  sampleBank?: import('../samples/codec').DecodedSampleBank;
}

export interface OfflineRenderResult {
  sampleRate: number;
  durationSec: number;
  tailSec: number;
  left: Float32Array;
  right: Float32Array;
  metering: AudioMeteringReport;
  cancelled: boolean;
}

type RenderBus = 'drums' | 'bass' | 'harmonic' | 'texture';

const FALLBACK_INSTRUMENTS: Record<string, string> = {
  kick: 'kick-tight',
  snare: 'snare-layered',
  hats: 'hat-crisp',
  perc: 'rim',
  bass: 'sub-clean',
  chords: 'rhodes',
  lead: 'pluck',
  arp: 'bell',
  texture: 'texture-grain-air',
};

export function resolveOfflinePartRole(event: Pick<CompiledTimelineEvent, 'partId' | 'channel'>): string {
  // Logical part IDs are authoritative. Chords share the legacy "perc" channel.
  if (event.partId === 'drums') {
    if (event.channel === 'sub') return 'kick';
    if (event.channel === 'click') return 'snare';
    if (event.channel === 'tone') return 'hats';
    return 'perc';
  }
  if (event.partId === 'perc') return 'perc';
  if (event.partId === 'bass') return 'bass';
  if (event.partId === 'chords' || event.partId === 'lead' || event.partId === 'arp' || event.partId === 'texture') {
    return event.partId;
  }
  // Channel fallbacks are reserved for legacy/unknown event shapes.
  if (event.channel === 'byte') return 'bass';
  if (event.channel === 'perc') return 'perc';
  if (event.channel === 'lead') return 'lead';
  if (event.channel === 'arp') return 'arp';
  if (event.channel === 'grain') return 'texture';
  return 'texture';
}

function renderBusForPart(partId: string): RenderBus {
  if (partId === 'kick' || partId === 'snare' || partId === 'hats' || partId === 'perc') return 'drums';
  if (partId === 'bass') return 'bass';
  if (partId === 'texture') return 'texture';
  return 'harmonic';
}

function selectedInstrument(
  event: CompiledTimelineEvent,
  logicalPart: string,
  orchestration: ReturnType<typeof selectOrchestration>
): InstrumentDefinition {
  const selected = orchestration.roles.find((entry) => entry.role.partId === logicalPart)?.instrumentId;
  const id = event.instrument ?? selected ?? FALLBACK_INSTRUMENTS[logicalPart] ?? 'pluck';
  const definition = getInstrumentDefinition(id);
  if (definition) return definition;
  const fallback = getInstrumentDefinition(FALLBACK_INSTRUMENTS[logicalPart] ?? 'pluck');
  if (!fallback) throw new Error('Offline instrument catalog is missing fallback for ' + logicalPart + '.');
  return fallback;
}

function eventPitches(event: CompiledTimelineEvent, logicalPart: string, instrumentId: string): number[] {
  if (logicalPart === 'hats') return [90];
  if (logicalPart === 'snare') return [55];
  if (logicalPart === 'perc') {
    if (instrumentId === 'cowbell') return [76];
    if (instrumentId === 'rim') return [91];
    return [82];
  }
  return event.pitchesMidi.length > 0 ? event.pitchesMidi : [logicalPart === 'kick' ? 36 : 60];
}

function addStereoSample(
  left: Float32Array,
  right: Float32Array,
  idx: number,
  sample: number,
  pan: number
): void {
  if (idx < 0 || idx >= left.length) return;
  const clampedPan = Math.max(-1, Math.min(1, pan));
  const angle = ((clampedPan + 1) * Math.PI) / 4;
  left[idx] += sample * Math.cos(angle);
  right[idx] += sample * Math.sin(angle);
}

/**
 * Deterministic pure-PCM renderer. Genre-selected catalogue instruments now
 * drive the actual offline voices, with role-aware routing, bus gain/pan,
 * kick sidechain, stereo ambience send, DC blocking, and a -1 dB limiter.
 */
export function renderTimelineOffline(
  timeline: CompiledArrangementTimeline,
  opts?: OfflineRenderOptions
): OfflineRenderResult {
  const sampleRate = opts?.sampleRate ?? 48000;
  const tailSec = opts?.tailSec ?? 2.0;
  const seed = opts?.seed ?? (timeline.genreId + '-offline');
  const effectiveDuration = opts?.maxDurationSec
    ? Math.min(timeline.totalDurationSec, opts.maxDurationSec)
    : timeline.totalDurationSec;
  const durationSec = Math.max(0.5, effectiveDuration + tailSec);
  const totalSamples = Math.round(durationSec * sampleRate);
  const ticksPerSec = (PPQ * timeline.bpm) / 60;

  const drumsL = new Float32Array(totalSamples);
  const drumsR = new Float32Array(totalSamples);
  const bassL = new Float32Array(totalSamples);
  const bassR = new Float32Array(totalSamples);
  const harmL = new Float32Array(totalSamples);
  const harmR = new Float32Array(totalSamples);
  const texL = new Float32Array(totalSamples);
  const texR = new Float32Array(totalSamples);
  const sendL = new Float32Array(totalSamples);
  const sendR = new Float32Array(totalSamples);

  const orchestration = selectOrchestration(timeline.genreId, seed);
  const mixPlan = computeAutoMixPlan(orchestration);
  const masterProfile = getMasterProfileForGenre(timeline.genreId);
  const kickTimesSec: number[] = [];
  let cancelled = false;

  for (let ei = 0; ei < timeline.events.length; ei++) {
    if (opts?.signal?.aborted) {
      cancelled = true;
      break;
    }
    if (opts?.onProgress && ei % 64 === 0) {
      opts.onProgress(ei / Math.max(1, timeline.events.length));
    }

    const event = timeline.events[ei];
    const startSec = event.startTick / ticksPerSec;
    if (startSec >= effectiveDuration || event.startTick < 0) continue;
    const startSample = Math.round(startSec * sampleRate);
    if (startSample >= totalSamples) continue;
    const gateSec = Math.max(0.02, Math.min(2.5, event.durationTicks / ticksPerSec));

    if (event.kind === 'transition') {
      const length = Math.min(Math.round(0.45 * sampleRate), totalSamples - startSample);
      const rng = new SeededRNG(seed + ':transition:' + event.id);
      for (let i = 0; i < length; i++) {
        const fraction = i / Math.max(1, length);
        const envelope = event.transitionKind === 'downlifter'
          ? 1 - fraction
          : fraction * (1 - Math.pow(fraction, 4));
        const sample = (rng.next() * 2 - 1) * envelope * event.velocity * 0.16;
        addStereoSample(texL, texR, startSample + i, sample, Math.sin(fraction * Math.PI * 2) * 0.4);
      }
      continue;
    }

    const logicalPart = resolveOfflinePartRole(event);
    const instrument = selectedInstrument(event, logicalPart, orchestration);
    const instrumentPitches = eventPitches(event, logicalPart, instrument.id);
    const strip = mixPlan.channels[logicalPart] ?? mixPlan.channels.perc;
    const bus = renderBusForPart(logicalPart);
    const busGain = dbfsToLinear(strip.gainDb);
    const targetL = bus === 'drums' ? drumsL : bus === 'bass' ? bassL : bus === 'texture' ? texL : harmL;
    const targetR = bus === 'drums' ? drumsR : bus === 'bass' ? bassR : bus === 'texture' ? texR : harmR;
    if (logicalPart === 'kick') kickTimesSec.push(startSec);

    const voiceRng = new SeededRNG(seed + ':voice:' + event.id + ':' + instrument.id);
    renderCatalogInstrument(
      instrument,
      {
        sampleRate,
        gateSec,
        maxSamples: totalSamples - startSample,
        pitchesMidi: instrumentPitches,
        velocity: event.velocity,
        gain: busGain,
        rng: voiceRng,
        sampleBank: opts?.sampleBank,
      },
      (offset, sample) => {
        const index = startSample + offset;
        addStereoSample(targetL, targetR, index, sample, strip.pan);
        const send = Math.max(strip.reverbSend, strip.delaySend * 0.55);
        if (send > 0.001) addStereoSample(sendL, sendR, index, sample * send, strip.pan);
      }
    );
  }

  const scCurve = buildSidechainGainCurve(
    totalSamples,
    sampleRate,
    kickTimesSec,
    orchestration.profile.sidechain
  );
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const headroom = dbfsToLinear(masterProfile.inputHeadroomDb);
  const dGain = dbfsToLinear(mixPlan.buses.drums.gainDb) * headroom;
  const bGain = dbfsToLinear(mixPlan.buses['low-end'].gainDb) * headroom;
  const hGain = dbfsToLinear(mixPlan.buses.harmonic.gainDb) * headroom;
  const tGain = dbfsToLinear(mixPlan.buses.texture.gainDb) * headroom;
  const tapL = Math.round(0.24 * sampleRate);
  const tapR = Math.round(0.31 * sampleRate);
  const tap2L = Math.round(0.47 * sampleRate);
  const tap2R = Math.round(0.53 * sampleRate);
  const dcAlpha = Math.exp((-2 * Math.PI * 22) / sampleRate);
  let dcPrevXL = 0;
  let dcPrevYL = 0;
  let dcPrevXR = 0;
  let dcPrevYR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const sidechain = scCurve[i];
    const wetL = (i >= tapL ? sendL[i - tapL] * 0.28 : 0) +
      (i >= tap2L ? sendL[i - tap2L] * 0.12 : 0);
    const wetR = (i >= tapR ? sendR[i - tapR] * 0.28 : 0) +
      (i >= tap2R ? sendR[i - tap2R] * 0.12 : 0);
    const rawL = drumsL[i] * dGain + bassL[i] * bGain * sidechain +
      harmL[i] * hGain + texL[i] * tGain + wetL * hGain;
    const rawR = drumsR[i] * dGain + bassR[i] * bGain * sidechain +
      harmR[i] * hGain + texR[i] * tGain + wetR * hGain;

    dcPrevYL = rawL - dcPrevXL + dcAlpha * dcPrevYL;
    dcPrevXL = rawL;
    dcPrevYR = rawR - dcPrevXR + dcAlpha * dcPrevYR;
    dcPrevXR = rawR;
    left[i] = dcPrevYL;
    right[i] = dcPrevYR;
  }

  applyGenreMasterProcessing(left, right, sampleRate, masterProfile);
  applyTransparentLimiter(left, right, masterProfile.limiterCeilingDbtp, sampleRate);
  opts?.onProgress?.(1);
  return {
    sampleRate,
    durationSec,
    tailSec,
    left,
    right,
    metering: analyzeAudioBuffer(left, right, sampleRate),
    cancelled,
  };
}
