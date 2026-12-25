/** Shared monotonic export timebase. All timestamps are relative to capture start. */
export function getExportElapsedMs(nowMs: number, startMs: number): number {
  if (!Number.isFinite(nowMs) || !Number.isFinite(startMs)) return 0;
  return Math.max(0, nowMs - startMs);
}

export function getExportDurationSeconds(startMs: number, stopMs: number): number {
  return getExportElapsedMs(stopMs, startMs) / 1000;
}

/** Map an AudioContext event onto the performance-clock export timeline. */
export function audioEventTimeToExportMs(eventAudioTimeSec: number, currentAudioTimeSec: number, currentExportElapsedMs: number): number {
  const elapsed = Number.isFinite(currentExportElapsedMs) ? Math.max(0, currentExportElapsedMs) : 0;
  if (!Number.isFinite(eventAudioTimeSec) || !Number.isFinite(currentAudioTimeSec)) return elapsed;
  return Math.max(0, elapsed - Math.max(0, currentAudioTimeSec - eventAudioTimeSec) * 1000);
}

/** Integer frame index is the authority; do not accumulate frame deltas. */
export function getExportFrameTimeMs(frameIndex: number, fps: number): number {
  if (!Number.isFinite(frameIndex) || !Number.isFinite(fps) || frameIndex < 0 || fps <= 0) return 0;
  return (Math.floor(frameIndex) * 1000) / fps;
}

export function getExportFrameCount(durationSec: number, fps: number): number {
  if (!Number.isFinite(durationSec) || !Number.isFinite(fps) || fps <= 0) return 1;
  return Math.max(1, Math.round(Math.max(0.1, durationSec) * fps));
}
