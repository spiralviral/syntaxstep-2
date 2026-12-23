import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listBenchmarkSeeds } from '../../src/benchmark/corpus';
import { loadCorpus, readManifest, resolveRunDir } from './manifest';

const corpus = loadCorpus();
const runId = process.argv[2] || 'latest';
const runDir = resolveRunDir(runId);
const manifest = readManifest(runDir);
const expected = listBenchmarkSeeds(corpus);
const excerpts = manifest.artifacts.filter((artifact) => artifact.kind === 'excerpt');
const byKey = new Map(excerpts.map((item) => [item.genreId + '::' + item.seed, item]));
const missing = expected.filter((item) => !byKey.has(item.genreId + '::' + item.seed));
if (missing.length > 0 || excerpts.length !== expected.length) {
  throw new Error('Cannot build a complete blind review: expected ' + expected.length +
    ' excerpts, found ' + excerpts.length + ', missing ' + missing.length + '. Run benchmark:render first.');
}

const ordered = expected.map((spec) => {
  const artifact = byKey.get(spec.genreId + '::' + spec.seed)!;
  return {
    genreId: spec.genreId,
    seed: spec.seed,
    path: artifact.path.replace(/\\/g, '/'),
    orderKey: createHash('sha256').update(runId + '::' + spec.genreId + '::' + spec.seed).digest('hex'),
  };
}).sort((a, b) => a.orderKey.localeCompare(b.orderKey));

const tracks = ordered.map((track, index) => ({
  id: 'TRACK-' + String(index + 1).padStart(3, '0'),
  path: track.path,
}));
const key = ordered.map((track, index) => ({
  trackId: 'TRACK-' + String(index + 1).padStart(3, '0'),
  genreId: track.genreId,
  seed: track.seed,
}));

const template = readFileSync(new URL('./listening-review.template.html', import.meta.url), 'utf8');
const html = template
  .replaceAll('@@RUN_ID@@', runId.replace(/[<>&"']/g, ''))
  .replace('@@TRACKS@@', JSON.stringify(tracks));
writeFileSync(join(runDir, 'listening-review.html'), html, 'utf8');
writeFileSync(join(runDir, 'listening-review-key.json'), JSON.stringify(key, null, 2), 'utf8');
process.stdout.write('Wrote blind listening review for ' + tracks.length + ' excerpts -> ' + join(runDir, 'listening-review.html') + '\n');
