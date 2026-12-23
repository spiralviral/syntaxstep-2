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
  if (!entry.scores || typeof entry.scores !== 'object') {
    errors.push('scores must be an object containing every rubric dimension.');
  } else {
    for (const dim of SCORE_DIMENSIONS) {
      const value = entry.scores[dim];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 1 || value > 5) {
        errors.push(`Dimension "${dim}" score (${value}) must be between 1 and 5.`);
      }
    }
  }
  if (!Number.isFinite(entry.overall) || entry.overall < 1 || entry.overall > 5) {
    errors.push(`Overall score (${entry.overall}) must be a finite number between 1 and 5.`);
  }
  return { valid: errors.length === 0, errors };
}

/** Aggregates per-dimension medians and median overall scores per seed across listeners. */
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
      medians[dim] = median(list.map((entry) => entry.scores[dim]));
    }

    const scoresBySeed = new Map<string, number[]>();
    for (const entry of list) {
      const values = scoresBySeed.get(entry.seed) ?? [];
      values.push(entry.overall);
      scoresBySeed.set(entry.seed, values);
    }

    const seedsAtOrAbove3_5 = Array.from(scoresBySeed.values())
      .filter((values) => median(values) >= 3.5).length;

    out[genreId] = {
      genreId,
      count: list.length,
      uniqueSeedCount: scoresBySeed.size,
      seedsAtOrAbove3_5,
      medians,
    };
  }
  return out;
}
