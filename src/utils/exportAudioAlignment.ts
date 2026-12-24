/** Pure sample-count planning shared by the export pipeline and regression tests. */
export interface AudioAlignmentPlan {
  targetSamples: number;
  copySamples: number;
  silenceSamples: number;
  trimmedSamples: number;
}

export function getAudioSampleCountForDuration(sampleRate: number, durationSec: number): number {
  if (!Number.isFinite(sampleRate) || !Number.isFinite(durationSec) || sampleRate <= 0 || durationSec <= 0) return 0;
  return Math.max(0, Math.floor(sampleRate * durationSec));
}

export function getAudioAlignmentPlan(sourceSamples: number, targetSamples: number): AudioAlignmentPlan {
  const source = Number.isFinite(sourceSamples) ? Math.max(0, Math.floor(sourceSamples)) : 0;
  const target = Number.isFinite(targetSamples) ? Math.max(0, Math.floor(targetSamples)) : 0;
  return { targetSamples: target, copySamples: Math.min(source, target), silenceSamples: Math.max(0, target - source), trimmedSamples: Math.max(0, source - target) };
}
