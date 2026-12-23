import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listBenchmarkSeeds } from '../../src/benchmark/corpus';
import { ensureDir, loadCorpus, resolveRunDir } from './manifest';

const corpus = loadCorpus();
const runDir = resolveRunDir(process.argv[2]);
const dimensions = [
  'groove',
  'arrangement',
  'harmony',
  'melody',
  'transitions',
  'genreIdentity',
  'soundDesign',
  'production',
];
const headers = ['genreId', 'seed', ...dimensions, 'overall', 'listenerId', 'comments'];
const rows = listBenchmarkSeeds(corpus).map((item) => [
  item.genreId,
  item.seed,
  ...dimensions.map(() => ''),
  '',
  '',
  '',
]);
const csv = [headers, ...rows]
  .map((row) => row.map((value) => {
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(','))
  .join('\n') + '\n';

const outPath = join(runDir, 'scorecard.csv');
ensureDir(outPath);
writeFileSync(outPath, csv, 'utf8');
process.stdout.write(`Wrote ${rows.length}-seed listening scorecard -> ${outPath}\n`);
