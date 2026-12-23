import { SCORE_DIMENSIONS, type BlindScoreEntry, type GenreScoreSummary, type ScoreDimension } from './types';

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Number(val.toFixed(2));
}

export function validateBlindScoreEntry(entry: BlindScoreEntry): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!entry.seed || !entry.genreId || !entry.listenerId) {
    errors.push('seed, genreId, and listenerId are required.');
  }
  for (const dim of SCORE_DIMENSIONS) {
    const v = entry.scores[dim];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 1 || v > 5) {
      errors.push(`Dimension "${dim}" score (${v}) must be between 1 and 5.`);
    }
  }
  if (entry.overall < 1 || entry.overall > 5) {
    errors.push(`Overall score (${entry.overall}) must be between 1 and 5.`);
  }
  return { valid: errors.length === 0, errors };
}

/** Aggregates blind listener scores by genre with per-dimension medians (never one lone average). */
export function summarizeScoresByGenre(entries: BlindScoreEntry[]): Record<string, GenreScoreSummary> {
  const byGenre = new Map<string, BlindScoreEntry[]>();
  for (const entry of entries) {
    const list = byGenre.get(entry.genreId) ?? [];
    list.push(entry);
    byGenre.set(entry.genreId, list);
  }

  const out: Record<string, GenreScoreSummary> = {};
  for (const [genreId, list] of byGenre.entries()) {
    const medians = {} as Record<ScoreDimension, number>;
    for (const dim of SCORE_DIMENSIONS) {
      medians[dim] = median(list.map((e) => e.scores[dim]));
    }
    const seedsAtOrAbove3_5 = new Set(list.filter((e) => e.overall >= 3.5).map((e) => e.seed)).size;
    out[genreId] = {
      genreId,
      count: list.length,
      seedsAtOrAbove3_5,
      medians,
    };
  }
  return out;
}
