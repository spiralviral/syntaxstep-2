import { analyzePcmSamples } from './trackAnalysisCore';

interface AnalyzeRequest {
  ch0: Float32Array;
  ch1: Float32Array;
  sampleRate: number;
  durationSec: number;
  channels: number;
  fileName: string;
}

self.onmessage = (event: MessageEvent<AnalyzeRequest>) => {
  try {
    const { ch0, ch1, sampleRate, durationSec, channels, fileName } = event.data;
    const analysis = analyzePcmSamples(
      ch0,
      ch1,
      sampleRate,
      durationSec,
      channels,
      fileName,
      (pct, stage) => {
        self.postMessage({ type: 'progress', pct, stage });
      }
    );

    const transfer: Transferable[] = [
      analysis.waveformPeaks.buffer,
      analysis.lowTimeline.buffer,
      analysis.midTimeline.buffer,
      analysis.highTimeline.buffer,
      analysis.frameLow.buffer,
      analysis.frameMid.buffer,
      analysis.frameHigh.buffer,
      analysis.frameFlux.buffer,
    ];
    self.postMessage({ type: 'result', analysis }, { transfer });
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : 'Track analysis failed.',
    });
  }
};
