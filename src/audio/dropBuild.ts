/**
 * Downbeat-aligned drop timing and deterministic eight-bar buildup envelopes.
 * All times are track-relative seconds; no wall clock or random state is used.
 */

export interface DropBuildWindow {
  startTimeSec: number;
  dropTimeSec: number;
}

export interface DropBuildTimeline {
  snappedDropTimes: number[];
  windows: DropBuildWindow[];
}

export const DROP_BUILD_BARS = 8;

function sortedUniqueTimes(values: readonly number[]): number[] {
  return Array.from(new Set(values.filter((value) => Number.isFinite(value))))
    .sort((a, b) => a - b);
}

function lowerBound(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = low + Math.floor((high - low) / 2);
    if (values[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Snap to the nearest detected downbeat; exact ties resolve to the earlier downbeat. */
function nearestDownbeatIndex(downbeats: readonly number[], timeSec: number): number {
  const next = lowerBound(downbeats, timeSec);
  if (next <= 0) return 0;
  if (next >= downbeats.length) return downbeats.length - 1;
  const previous = next - 1;
  return timeSec - downbeats[previous] <= downbeats[next] - timeSec ? previous : next;
}

/**
 * Align detected drops to their nearest downbeat and create an envelope only
 * when eight complete detected bars precede that downbeat.
 */
export function createDropBuildTimeline(
  drops: readonly number[],
  downbeats: readonly number[],
  barsBeforeDrop = DROP_BUILD_BARS
): DropBuildTimeline {
  const beats = sortedUniqueTimes(downbeats);
  if (beats.length === 0) return { snappedDropTimes: [], windows: [] };

  const dropCandidates = sortedUniqueTimes(drops);
  const snappedDropTimes = sortedUniqueTimes(
    dropCandidates.map((dropTime) => beats[nearestDownbeatIndex(beats, dropTime)])
  );
  const bars = Math.max(1, Math.floor(Number.isFinite(barsBeforeDrop) ? barsBeforeDrop : DROP_BUILD_BARS));
  const windows: DropBuildWindow[] = [];

  for (const dropTimeSec of snappedDropTimes) {
    const downbeatIndex = lowerBound(beats, dropTimeSec);
    if (downbeatIndex < bars) continue;
    const startTimeSec = beats[downbeatIndex - bars];
    if (dropTimeSec <= startTimeSec) continue;
    windows.push({ startTimeSec, dropTimeSec });
  }

  return { snappedDropTimes, windows };
}

/** Return 0 outside a buildup window, otherwise a normalized 0..1 linear ramp. */
export function getDropBuildValue(
  currentTimeSec: number,
  windows: readonly DropBuildWindow[]
): number {
  if (!Number.isFinite(currentTimeSec)) return 0;

  for (const window of windows) {
    if (currentTimeSec < window.startTimeSec) return 0;
    if (currentTimeSec <= window.dropTimeSec) {
      const duration = window.dropTimeSec - window.startTimeSec;
      if (duration <= 0) return 0;
      return Math.max(0, Math.min(1, (currentTimeSec - window.startTimeSec) / duration));
    }
  }
  return 0;
}
