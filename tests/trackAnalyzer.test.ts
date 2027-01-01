import assert from 'node:assert/strict';
import { analyzeAudioBuffer } from '../src/audio/trackAnalyzer';
import { analyzePcmSamples } from '../src/audio/trackAnalysisCore';
import { buildEffectiveBeatGrid, getTrackBeatPosition } from '../src/audio/beatTimeline';
import { calculateTrackBandPulseDrives } from '../src/audio/trackBandPulses';
import type { TrackAnalysis } from '../src/types';

interface AnalyzeRequest {
  ch0: Float32Array;
  ch1: Float32Array;
  sampleRate: number;
  durationSec: number;
  channels: number;
  fileName: string;
}

class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  request: AnalyzeRequest | null = null;
  transfer: Transferable[] = [];
  terminated = false;

  constructor(_url: URL, _options: WorkerOptions) {
    FakeWorker.instances.push(this);
  }

  postMessage(message: unknown, transfer: Transferable[] = []): void {
    this.request = message as AnalyzeRequest;
    this.transfer = transfer;
  }

  terminate(): void {
    this.terminated = true;
  }

  emitMessage(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }

  emitError(message: string): void {
    this.onerror?.({ message } as ErrorEvent);
  }
}

const previousWorkerDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
Object.defineProperty(globalThis, 'Worker', {
  configurable: true,
  writable: true,
  value: FakeWorker,
});

const sourceLeft = Float32Array.of(0.1, 0.2, 0.3, 0.4);
const sourceRight = Float32Array.of(-0.1, -0.2, -0.3, -0.4);
const audioBuffer = {
  numberOfChannels: 2,
  sampleRate: 44100,
  duration: 1,
  getChannelData(channel: number) {
    return channel === 0 ? sourceLeft : sourceRight;
  },
} as unknown as AudioBuffer;

const analysis = {
  fileName: 'worker-test.wav',
  durationSec: 1,
  sampleRate: 44100,
  channels: 2,
  bpm: 120,
  bpmConfidence: 90,
  tempoMap: [{ timeSec: 0, bpm: 120 }],
  beatOffsetSec: 0,
  beats: [0, 0.5],
  downbeats: [0],
  onsets: [],
  drops: [],
  key: 'C',
  scale: 'major',
  keyConfidence: 80,
  rmsDb: -12,
  peakDb: -1,
  crestFactorDb: 11,
  spectralCentroidAvg: 1200,
  waveformPeaks: new Float32Array(2),
  lowTimeline: new Float32Array(2),
  midTimeline: new Float32Array(2),
  highTimeline: new Float32Array(2),
  hopSec: 0.01,
  frameLow: new Float32Array(2),
  frameMid: new Float32Array(2),
  frameHigh: new Float32Array(2),
  frameFlux: new Float32Array(2),
} satisfies TrackAnalysis;

function makeTone(frequencies: number[], amplitudes: number[], durationSec = 16, sampleRate = 22050): Float32Array {
  const samples = new Float32Array(Math.floor(durationSec * sampleRate));
  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    for (let band = 0; band < frequencies.length; band++) samples[i] += amplitudes[band] * Math.sin(2 * Math.PI * frequencies[band] * time);
  }
  return samples;
}

function makeClickTrack(bpm = 120, durationSec = 16, sampleRate = 22050): Float32Array {
  const samples = new Float32Array(Math.floor(durationSec * sampleRate)), interval = 60 / bpm;
  for (let beat = 0; beat * interval < durationSec; beat++) {
    const start = Math.floor(beat * interval * sampleRate);
    const length = Math.min(Math.floor(0.13 * sampleRate), samples.length - start);
    for (let i = 0; i < length; i++) {
      const time = i / sampleRate;
      samples[start + i] += 0.62 * Math.exp(-time * 24) * Math.sin(2 * Math.PI * 68 * time);
    }
  }
  return samples;
}

function meanBand(values: Float32Array, hopSec: number, startSec = 2, endSec = 14): number {
  const start = Math.floor(startSec / hopSec), end = Math.min(values.length, Math.floor(endSec / hopSec));
  let sum = 0;
  for (let i = start; i < end; i++) sum += values[i];
  return sum / Math.max(1, end - start);
}

function analyseMono(samples: Float32Array, sampleRate: number, name: string): TrackAnalysis {
  return analyzePcmSamples(samples, samples, sampleRate, samples.length / sampleRate, 1, name);
}

function runSignalRegressions(): void {
  const sampleRate = 22050;
  const bass = analyseMono(makeTone([55], [0.42]), sampleRate, 'bass-isolation.wav');
  const mids = analyseMono(makeTone([1000], [0.42]), sampleRate, 'mid-isolation.wav');
  const highs = analyseMono(makeTone([8000], [0.42]), sampleRate, 'high-isolation.wav');
  const mean = (result: TrackAnalysis, key: 'frameLow' | 'frameMid' | 'frameHigh') => meanBand(result[key], result.hopSec);
  assert.ok(mean(bass, 'frameLow') > mean(bass, 'frameMid') * 8, 'Bass-only source must isolate from mids.');
  assert.ok(mean(bass, 'frameLow') > mean(bass, 'frameHigh') * 8, 'Bass-only source must isolate from highs.');
  assert.ok(mean(mids, 'frameMid') > mean(mids, 'frameLow') * 8, 'Mid-only source must isolate from bass.');
  assert.ok(mean(mids, 'frameMid') > mean(mids, 'frameHigh') * 6, 'Mid-only source must isolate from highs.');
  assert.ok(mean(highs, 'frameHigh') > mean(highs, 'frameMid') * 6, 'High-only source must isolate from mids.');

  const balanced = analyseMono(makeTone([55, 1000], [0.4, 0.2]), sampleRate, 'shared-reference.wav');
  const ratio = meanBand(balanced.frameLow, balanced.hopSec) / meanBand(balanced.frameMid, balanced.hopSec);
  assert.ok(ratio > 1.7 && ratio < 2.3, 'Shared normalization must preserve a source 2:1 amplitude ratio.');

  assert.equal(bass.bpm, 0, 'Sustained bass must not be assigned BPM.');
  assert.equal(bass.bpmConfidence, 0, 'Non-rhythmic bass must have zero beat confidence.');
  assert.equal(bass.tempoMap.length, 0, 'Non-rhythmic bass must not receive a tempo map.');
  assert.equal(bass.beats.length, 0, 'Non-rhythmic bass must not receive a beat grid.');

  const highSweep = new Float32Array(sampleRate * 16), sweep = [5000, 7000, 10000, 14000];
  for (let i = 0; i < highSweep.length; i++) {
    const time = i / sampleRate;
    highSweep[i] = 0.35 * Math.sin(2 * Math.PI * sweep[Math.min(3, Math.floor(time / 4))] * time);
  }
  const sweepResult = analyseMono(highSweep, sampleRate, 'high-air-sweep.wav');
  assert.equal(sweepResult.bpm, 0, 'Slow spectral changes without pulses must not receive BPM.');
  assert.equal(sweepResult.tempoMap.length, 0, 'A non-rhythmic spectral sweep must not receive a tempo map.');

  const rhythmic = analyseMono(makeClickTrack(), sampleRate, '120-bpm-clicks.wav');
  assert.ok(rhythmic.bpmConfidence >= 55, 'Repeated pulses must pass the confidence gate.');
  assert.ok(Math.abs(rhythmic.bpm - 120) < 5, `Expected 120 BPM, got ${rhythmic.bpm}.`);

  const noGrid = buildEffectiveBeatGrid(bass, 1, 4, 'flat', 120, false);
  assert.equal(noGrid.effectiveBpm, 0, 'No-beat audio must not receive a default flat clock.');
  assert.deepEqual(noGrid.beats, [], 'No-beat audio must not receive a generated grid.');
  assert.equal(getTrackBeatPosition(noGrid, 2).beatIndex, -1, 'No-beat playback must not synthesize beat phase.');
  const manualGrid = buildEffectiveBeatGrid(bass, 1, 4, 'flat', 120, true);
  assert.equal(manualGrid.effectiveBpm, 120, 'Manual flat tempo remains available as a user override.');
  assert.ok(manualGrid.beats.length > 0, 'Manual flat BPM creates a grid only after user action.');

  const leak = calculateTrackBandPulseDrives({
    low: 0.92, mid: 0.025, high: 0.008, lowRise: 0.03, midRise: 0.02, highRise: 0.01, flux: 0.02, sensitivity: 1.15,
  });
  assert.ok(leak.sub > 0, 'Dominant bass must drive sub.');
  assert.equal(leak.tone, 0, 'Weak mid leakage must not inject tone.');
  assert.equal(leak.grain, 0, 'Weak high leakage must not inject grain.');
  assert.equal(leak.noise, 0, 'Weak high leakage must not inject noise.');
  const midOnly = calculateTrackBandPulseDrives({
    low: 0.006, mid: 0.88, high: 0.012, lowRise: 0.01, midRise: 0.04, highRise: 0.01, flux: 0.02, sensitivity: 1.15,
  });
  assert.equal(midOnly.sub, 0, 'Mid-only audio must not inject bass.');
  assert.ok(midOnly.tone > 0, 'Mid-only audio must inject tone.');
  assert.equal(midOnly.grain, 0, 'Mid-only audio must not inject grain.');
}

async function run(): Promise<void> {
  try {
    runSignalRegressions();
    const preAborted = new AbortController();
    preAborted.abort();
    const createdBefore = FakeWorker.instances.length;
    await assert.rejects(
      analyzeAudioBuffer(audioBuffer, 'pre-aborted.wav', undefined, preAborted.signal),
      (error: Error) => error.name === 'AbortError'
    );
    assert.equal(FakeWorker.instances.length, createdBefore, 'Pre-aborted analysis must not create a Worker');

    const progress: Array<{ pct: number; stage: string }> = [];
    const successPromise = analyzeAudioBuffer(
      audioBuffer,
      'worker-test.wav',
      (pct, stage) => progress.push({ pct, stage })
    );
    const successWorker = FakeWorker.instances.at(-1)!;
    const successRequest = successWorker.request;
    assert.ok(successRequest, 'Worker receives the analysis payload');
    assert.notEqual(successRequest.ch0.buffer, sourceLeft.buffer, 'Worker input must not detach AudioBuffer channel memory');
    assert.notEqual(successRequest.ch1.buffer, sourceRight.buffer, 'Worker input must be copied before transfer');
    assert.deepEqual(successWorker.transfer, [
      successRequest.ch0.buffer,
      successRequest.ch1.buffer,
    ], 'Copied PCM buffers are transferred rather than cloned');
    assert.notEqual(successWorker.transfer[0], successWorker.transfer[1], 'Stereo channels must own separate buffers');

    successWorker.emitMessage({ type: 'progress', pct: 55, stage: 'Analysing spectrum' });
    assert.deepEqual(progress, [{ pct: 55, stage: 'Analysing spectrum' }]);
    successWorker.emitMessage({ type: 'result', analysis });
    assert.equal(await successPromise, analysis);
    assert.equal(successWorker.terminated, true, 'Worker is terminated after a successful result');
    assert.equal(successWorker.onmessage, null, 'Successful completion removes message handlers');

    const controller = new AbortController();
    const abortedPromise = analyzeAudioBuffer(audioBuffer, 'cancel.wav', undefined, controller.signal);
    const abortWorker = FakeWorker.instances.at(-1)!;
    controller.abort();
    await assert.rejects(
      abortedPromise,
      (error: Error) => error.name === 'AbortError'
    );
    assert.equal(abortWorker.terminated, true, 'Aborting analysis terminates the Worker');
    abortWorker.emitMessage({ type: 'result', analysis });
    assert.equal(abortWorker.onmessage, null, 'Late worker messages cannot revive a cancelled request');

    const failedPromise = analyzeAudioBuffer(audioBuffer, 'worker-error.wav');
    const failedWorker = FakeWorker.instances.at(-1)!;
    failedWorker.emitError('Synthetic worker failure');
    await assert.rejects(failedPromise, /Synthetic worker failure/);
    assert.equal(failedWorker.terminated, true, 'Worker errors also terminate the Worker');

    process.stdout.write('Track analysis worker protocol tests passed.\\n');
  } finally {
    if (previousWorkerDescriptor) {
      Object.defineProperty(globalThis, 'Worker', previousWorkerDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'Worker');
    }
  }
}

await run();
