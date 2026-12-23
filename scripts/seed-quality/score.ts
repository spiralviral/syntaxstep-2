import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { summarizeScoresByGenre, validateBlindScoreEntry } from '../../src/benchmark/scoring';
import type { BlindScoreEntry } from '../../src/benchmark/types';
import { ensureDir, resolveRunDir } from './manifest';

interface ExportedReviewScore {
  trackId?: string;
  genreId?: string;
  seed?: string;
  listenerId: string;
  scores: BlindScoreEntry['scores'];
  overall: number;
  comments?: string;
}

interface ReviewKeyEntry {
  trackId: string;
  genreId: string;
  seed: string;
}

const runDir = resolveRunDir(process.argv[2]);
const inputPath = process.argv[3] || join(runDir, 'human-scores.json');
const imported = JSON.parse(readFileSync(inputPath, 'utf8')) as ExportedReviewScore[];
const keyPath = join(runDir, 'listening-review-key.json');
const key = existsSync(keyPath)
  ? JSON.parse(readFileSync(keyPath, 'utf8')) as ReviewKeyEntry[]
  : [];
const keyById = new Map(key.map((entry) => [entry.trackId, entry]));

const entries: BlindScoreEntry[] = imported.map((entry) => {
  const mapping = entry.trackId ? keyById.get(entry.trackId) : undefined;
  const genreId = entry.genreId ?? mapping?.genreId;
  const seed = entry.seed ?? mapping?.seed;
  if (!genreId || !seed) {
    throw new Error('Missing hidden genre/seed mapping for review track ' + (entry.trackId ?? '<unknown>') + '. Keep listening-review-key.json beside human-scores.json.');
  }
  return {
    genreId,
    seed,
    listenerId: entry.listenerId,
    scores: entry.scores,
    overall: entry.overall,
    comments: entry.comments ?? '',
  };
});

for (const entry of entries) {
  const res = validateBlindScoreEntry(entry);
  if (!res.valid) throw new Error('Invalid score entry for ' + entry.seed + ': ' + res.errors.join('; '));
}

const summary = summarizeScoresByGenre(entries);
const outPath = join(runDir, 'score-summary.json');
ensureDir(outPath);
writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');
process.stdout.write('Validated ' + entries.length + ' human listening scores -> ' + outPath + '\n');
