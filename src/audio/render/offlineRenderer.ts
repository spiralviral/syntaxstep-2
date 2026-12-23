import type { CompiledArrangementTimeline } from '../../composer/arrangement/types';
import { selectOrchestration } from '../../composer/orchestration/selection';
import { midiToHz } from '../../composer/pitch';
import { PPQ } from '../../composer/types';
import { SeededRNG } from '../../utils/prng';
import { computeAutoMixPlan } from '../processing/buses';
import { applyTransparentLimiter, getMasterProfileForGenre } from '../processing/master';
import { analyzeAudioBuffer, dbfsToLinear, type AudioMeteringReport } from '../processing/metering';
import { buildSidechainGainCurve } from '../processing/sidechain';

export interface OfflineRenderOptions {
  sampleRate?: number;
  tailSec?: number;
  seed?: string;
  maxDurationSec?: number;
  onProgress?: (fraction01: number) => void;
  signal?: { aborted: boolean };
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
 * Deterministic pure-PCM offline composition renderer (works identically in
 * browser and Node.js without relying on live AudioContext or MediaRecorder).
 * Applies 4-bus gains, stereo placement, deterministic event-driven kick/bass
 * sidechain ducking, a subtle Schroeder tail wash, DC blocking, and a -1 dBTP limiter.
 */
export function renderTimelineOffline(
  timeline: CompiledArrangementTimeline,
  opts?: OfflineRenderOptions
): OfflineRenderResult {
  const sampleRate = opts?.sampleRate ?? 48000;
  const tailSec = opts?.tailSec ?? 2.0;
  const seed = opts?.seed ?? `${timeline.genreId}-offline`;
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

  const orchestration = selectOrchestration(timeline.genreId, seed);
  const mixPlan = computeAutoMixPlan(orchestration);
  const masterProfile = getMasterProfileForGenre(timeline.genreId);
  const noiseRng = new SeededRNG(`${seed}:offline-noise`);

  const kickTimesSec: number[] = [];
  const totalEvents = timeline.events.length;
  let cancelled = false;

  for (let ei = 0; ei < totalEvents; ei++) {
    if (opts?.signal?.aborted) {
      cancelled = true;
      break;
    }
    if (opts?.onProgress && ei % 64 === 0) {
      opts.onProgress(ei / Math.max(1, totalEvents));
    }

    const ev = timeline.events[ei];
    const startSec = ev.startTick / ticksPerSec;
    if (startSec >= effectiveDuration) continue;
    const durSec = Math.max(0.03, Math.min(2.5, ev.durationTicks / ticksPerSec));
    const startSample = Math.round(startSec * sampleRate);
    const lenSamples = Math.max(1, Math.round(durSec * sampleRate));
    const strip = mixPlan.channels[ev.partId] ?? mixPlan.channels.perc;
    const gain = ev.velocity * dbfsToLinear(strip.gainDb);

    if (ev.channel === 'sub') {
      kickTimesSec.push(startSec);
      const kickLen = Math.min(Math.round(0.24 * sampleRate), totalSamples - startSample);
      let phase = 0;
      for (let i = 0; i < kickLen; i++) {
        const t = i / sampleRate;
        const hz = 52 + 125 * Math.exp(-t / 0.022);
        phase += (2 * Math.PI * hz) / sampleRate;
        const env = Math.exp(-t / 0.095);
        const click = t < 0.008 ? (noiseRng.next() * 2 - 1) * (1 - t / 0.008) * 0.25 : 0;
        addStereoSample(drumsL, drumsR, startSample + i, (Math.sin(phase) * env + click) * gain * 0.9, 0);
      }
    } else if (ev.channel === 'click' || ev.channel === 'noise' || ev.channel === 'tone') {
      const hitDur = ev.channel === 'tone' ? 0.065 : ev.channel === 'click' ? 0.14 : 0.09;
      const hitLen = Math.min(Math.round(hitDur * sampleRate), totalSamples - startSample);
      const toneHz = ev.channel === 'click' ? 190 : 320;
      for (let i = 0; i < hitLen; i++) {
        const t = i / sampleRate;
        const env = Math.exp(-t / (hitDur * 0.38));
        const ns = (noiseRng.next() * 2 - 1) * (ev.channel === 'tone' ? 0.55 : 0.8);
        const body = ev.channel === 'click' ? Math.sin(2 * Math.PI * toneHz * t) * Math.exp(-t / 0.04) * 0.45 : 0;
        addStereoSample(drumsL, drumsR, startSample + i, (ns + body) * env * gain * 0.65, strip.pan);
      }
    } else if (ev.channel === 'byte') {
      const freq = midiToHz(ev.pitchesMidi[0] ?? 36);
      const bLen = Math.min(lenSamples, totalSamples - startSample);
      for (let i = 0; i < bLen; i++) {
        const t = i / sampleRate;
        const atk = Math.min(1, t / 0.006);
        const rel = i > bLen - 400 ? (bLen - i) / 400 : 1;
        const sig = (Math.sin(2 * Math.PI * freq * t) * 0.78 + Math.sin(4 * Math.PI * freq * t) * 0.22) * atk * rel;
        addStereoSample(bassL, bassR, startSample + i, sig * gain * 0.82, 0);
      }
    } else if (ev.kind === 'transition') {
      const tLen = Math.min(Math.round(0.45 * sampleRate), totalSamples - startSample);
      for (let i = 0; i < tLen; i++) {
        const frac = i / Math.max(1, tLen);
        const env = ev.transitionKind === 'downlifter' ? 1 - frac : frac * (1 - Math.pow(frac, 4));
        const sig = (noiseRng.next() * 2 - 1) * env * ev.velocity * 0.16;
        addStereoSample(texL, texR, startSample + i, sig, Math.sin(frac * Math.PI * 2) * 0.4);
      }
    } else {
      // Harmonic chord, lead, or arp rendered with explicit MIDI pitches
      const pitches = ev.pitchesMidi.length > 0 ? ev.pitchesMidi : [60];
      const perVoice = (gain * 0.42) / Math.sqrt(pitches.length);
      const hLen = Math.min(lenSamples, totalSamples - startSample);
      const atkSec = ev.kind === 'chord' ? 0.015 : 0.005;
      for (let i = 0; i < hLen; i++) {
        const t = i / sampleRate;
        const atk = Math.min(1, t / atkSec);
        const env = atk * Math.exp(-t / Math.max(0.08, durSec * 0.75));
        let sum = 0;
        for (let p = 0; p < pitches.length; p++) {
          const hz = midiToHz(pitches[p]);
          sum += Math.sin(2 * Math.PI * hz * t) + Math.sin(4 * Math.PI * hz * t) * 0.25;
        }
        addStereoSample(harmL, harmR, startSample + i, sum * env * perVoice, strip.pan);
      }
    }
  }

  // Apply deterministic event-driven kick->bass sidechain ducking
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

  // Lightweight deterministic stereo delay tail for harmonic/texture depth
  const tapL = Math.round(0.28 * sampleRate);
  const tapR = Math.round(0.37 * sampleRate);
  const dcAlpha = Math.exp((-2 * Math.PI * 22) / sampleRate);
  let dcPrevXL = 0;
  let dcPrevYL = 0;
  let dcPrevXR = 0;
  let dcPrevYR = 0;

  for (let i = 0; i < totalSamples; i++) {
    const sc = scCurve[i];
    const wetL = i >= tapL ? (harmL[i - tapL] * 0.16 + texL[i - tapL] * 0.22) : 0;
    const wetR = i >= tapR ? (harmR[i - tapR] * 0.16 + texR[i - tapR] * 0.22) : 0;

    const rawL = drumsL[i] * dGain + bassL[i] * bGain * sc + (harmL[i] + wetL) * hGain + texL[i] * tGain;
    const rawR = drumsR[i] * dGain + bassR[i] * bGain * sc + (harmR[i] + wetR) * hGain + texR[i] * tGain;

    // Gentle DC blocker at 22 Hz
    dcPrevYL = rawL - dcPrevXL + dcAlpha * dcPrevYL;
    dcPrevXL = rawL;
    dcPrevYR = rawR - dcPrevXR + dcAlpha * dcPrevYR;
    dcPrevXR = rawR;

    left[i] = dcPrevYL;
    right[i] = dcPrevYR;
  }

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
