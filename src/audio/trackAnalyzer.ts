import { TrackAnalysis } from '../types';
import { analyzePcmSamples } from './trackAnalysisCore';

function makeAbortError(): Error {
  const err = new Error('Track analysis cancelled.');
  err.name = 'AbortError';
  return err;
}

/**
 * Full offline AudioBuffer analyzer running in a dedicated Web Worker so the UI
 * stays responsive even on long audio files. Supports cancellation via AbortSignal.
 */
export async function analyzeAudioBuffer(
  buffer: AudioBuffer,
  fileName: string,
  onProgress?: (pct: number, stage: string) => void,
  signal?: AbortSignal
): Promise<TrackAnalysis> {
  if (signal?.aborted) throw makeAbortError();

  // Copy channel slices so transferring to the worker does not detach the AudioBuffer's memory
  const ch0 = buffer.getChannelData(0).slice();
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1).slice() : ch0.slice();
  const sampleRate = buffer.sampleRate;
  const durationSec = buffer.duration;
  const channels = buffer.numberOfChannels;

  if (typeof Worker === 'undefined') {
    onProgress?.(18, 'Mixing channels');
    await new Promise((r) => setTimeout(r, 0));
    if (signal?.aborted) throw makeAbortError();
    return analyzePcmSamples(ch0, ch1, sampleRate, durationSec, channels, fileName, onProgress);
  }

  return new Promise<TrackAnalysis>((resolve, reject) => {
    const worker = new Worker(new URL('./trackAnalysis.worker.ts', import.meta.url), {
      type: 'module',
    });

    let settled = false;
    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(makeAbortError());
    };

    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent) => {
      if (settled) return;
      const msg = event.data as
        | { type: 'progress'; pct: number; stage: string }
        | { type: 'result'; analysis: TrackAnalysis }
        | { type: 'error'; message: string };

      if (msg.type === 'progress') {
        onProgress?.(msg.pct, msg.stage);
      } else if (msg.type === 'result') {
        settled = true;
        cleanup();
        resolve(msg.analysis);
      } else if (msg.type === 'error') {
        settled = true;
        cleanup();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = (event) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(event.message || 'Track analysis worker error.'));
    };

    const transfer: Transferable[] = [ch0.buffer, ch1.buffer];
    worker.postMessage(
      { ch0, ch1, sampleRate, durationSec, channels, fileName },
      transfer
    );
  });
}
