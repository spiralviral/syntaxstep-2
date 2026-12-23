import assert from 'node:assert/strict';
import { analyzeAudioBuffer } from '../src/audio/trackAnalyzer';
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

async function run(): Promise<void> {
  try {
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
