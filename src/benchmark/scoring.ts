import { SCORE_DIMENSIONS, type BlindScoreEntry, type GenreScoreSummary, type ScoreDimension } from './types';

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Number(value.toFixed(2));
}

export function validateBlindScoreEntry(entry: BlindScoreEntry): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!entry.seed || !entry.genreId || !entry.listenerId) {
    errors.push('seed, genreId, and listenerId are required.');
  }
  if (!entry.scores || typeof entry.scores !== 'object') {
    errors.push('scores must be an object containing every rubric dimension.');
  } else {
    for (const dimension of SCORE_DIMENSIONS) {
      const value = entry.scores[dimension];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 1 || value > 5) {
        errors.push(`Dimension "${dimension}" score (${value}) must be between 1 and 5.`);
      }
    }
  }
  if (!Number.isFinite(entry.overall) || entry.overall < 1 || entry.overall > 5) {
    errors.push(`Overall score (${entry.overall}) must be a finite number between 1 and 5.`);
  }
  return { valid: errors.length === 0, errors };
}

/**
 * First computes a median per seed across listeners, then a median across seeds.
 * This prevents frequently scored seeds/listeners from dominating genre summaries.
 */
export function summarizeScoresByGenre(entries: BlindScoreEntry[]): Record<string, GenreScoreSummary> {
  const byGenre = new Map<string, BlindScoreEntry[]>();
  for (const entry of entries) {
    const list = byGenre.get(entry.genreId) ?? [];
    list.push(entry);
    byGenre.set(entry.genreId, list);
  }

  const out: Record<string, GenreScoreSummary> = {};
  for (const [genreId, list] of byGenre.entries()) {
    const bySeed = new Map<string, BlindScoreEntry[]>();
    for (const entry of list) {
      const seedEntries = bySeed.get(entry.seed) ?? [];
      seedEntries.push(entry);
      bySeed.set(entry.seed, seedEntries);
    }

    const seedEntries = Array.from(bySeed.values());
    const medians = {} as Record<ScoreDimension, number>;
    for (const dimension of SCORE_DIMENSIONS) {
      medians[dimension] = median(
        seedEntries.map((rows) => median(rows.map((row) => row.scores[dimension])))
      );
    }

    const seedsAtOrAbove3_5 = seedEntries
      .filter((rows) => median(rows.map((row) => row.overall)) >= 3.5).length;

    out[genreId] = {
      genreId,
      count: list.length,
      uniqueSeedCount: bySeed.size,
      seedsAtOrAbove3_5,
      medians,
    };
  }
  return out;
}
