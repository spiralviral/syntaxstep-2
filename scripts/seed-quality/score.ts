import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { summarizeScoresByGenre, validateBlindScoreEntry } from '../../src/benchmark/scoring';
import type { BlindScoreEntry } from '../../src/benchmark/types';
import { ensureDir, resolveRunDir } from './manifest';

const runDir = resolveRunDir(process.argv[2]);
const inputPath = process.argv[3] || join(runDir, 'human-scores.json');
const entries = JSON.parse(readFileSync(inputPath, 'utf8')) as BlindScoreEntry[];

for (const entry of entries) {
  const res = validateBlindScoreEntry(entry);
  if (!res.valid) throw new Error(`Invalid score entry for ${entry.seed}: ${res.errors.join('; ')}`);
}

const summary = summarizeScoresByGenre(entries);
const outPath = join(runDir, 'score-summary.json');
ensureDir(outPath);
writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');
process.stdout.write(`Validated ${entries.length} blind listener scores -> ${outPath}\n`);
