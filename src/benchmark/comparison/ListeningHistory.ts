import type { HeardRange, ListeningCoverage, PreviewPlaybackMode } from '../audio/types';

export const EXCERPT_LISTENING_THRESHOLD = 0.85;

export function createEmptyListeningCoverage(durationSec = 0): ListeningCoverage {
  return {
    heardRanges: [],
    totalPlayedSec: 0,
    durationSec: Math.max(0, durationSec),
    coverageRatio: 0,
    completed: false,
    replays: 0,
    skipped: false,
  };
}

function mergeRanges(ranges: HeardRange[]): HeardRange[] {
  if (ranges.length <= 1) return ranges.map((r) => ({ ...r }));
  const sorted = [...ranges].sort((a, b) => a.startSec - b.startSec);
  const merged: HeardRange[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur.startSec <= prev.endSec + 0.25) {
      prev.endSec = Math.max(prev.endSec, cur.endSec);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

/**
 * Records a genuinely played audio interval, updating merged coverage ranges,
 * completion status, replay counts, and skip flags.
 */
export function recordHeardInterval(
  current: ListeningCoverage,
  startSec: number,
  endSec: number,
  durationSec: number,
  opts?: { completedRun?: boolean; isReplay?: boolean }
): ListeningCoverage {
  const safeDur = Math.max(0.01, durationSec || current.durationSec || 1);
  const s = Math.max(0, Math.min(safeDur, startSec));
  const e = Math.max(s, Math.min(safeDur, endSec));
  const delta = e - s;
  if (delta <= 0 && !opts?.completedRun && !opts?.isReplay) {
    return current;
  }

  const nextRanges = delta > 0
    ? mergeRanges([...current.heardRanges, { startSec: s, endSec: e }])
    : current.heardRanges;
  const coveredSec = nextRanges.reduce((sum, r) => sum + Math.max(0, r.endSec - r.startSec), 0);
  const coverageRatio = Number(Math.min(1, coveredSec / safeDur).toFixed(3));
  const completed = current.completed || Boolean(opts?.completedRun) || coverageRatio >= 0.96;
  const skipped = current.skipped || nextRanges.length > 1;

  return {
    heardRanges: nextRanges,
    totalPlayedSec: Number((current.totalPlayedSec + delta).toFixed(3)),
    durationSec: Number(safeDur.toFixed(3)),
    coverageRatio,
    completed,
    replays: current.replays + (opts?.isReplay ? 1 : 0),
    skipped,
  };
}

/**
 * Checks whether both candidates have been auditioned sufficiently to permit a
 * valid blind comparison score submission.
 */
export function evaluateListeningGate(
  listeningA: ListeningCoverage,
  listeningB: ListeningCoverage,
  mode: PreviewPlaybackMode
): { allowed: boolean; reason: string | null } {
  const requiredRatio = mode === 'full' ? 0.5 : EXCERPT_LISTENING_THRESHOLD;
  if (listeningA.coverageRatio < requiredRatio) {
    return {
      allowed: false,
      reason: `Listen to Track A (${Math.round(listeningA.coverageRatio * 100)}% / ${Math.round(requiredRatio * 100)}% required).`,
    };
  }
  if (listeningB.coverageRatio < requiredRatio) {
    return {
      allowed: false,
      reason: `Listen to Track B (${Math.round(listeningB.coverageRatio * 100)}% / ${Math.round(requiredRatio * 100)}% required).`,
    };
  }
  return { allowed: true, reason: null };
}
