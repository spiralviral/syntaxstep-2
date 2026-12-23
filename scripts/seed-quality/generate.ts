import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listBenchmarkSeeds, validateBenchmarkCorpus } from '../../src/benchmark/corpus';
import { generateFullSong } from '../../src/composer/arrangement';
import { COMPOSER_VERSION } from '../../src/composer/types';
import { ensureDir, loadCorpus, resolveRunDir, sha256Buffer, writeManifest } from './manifest';

const corpus = loadCorpus();
const valid = validateBenchmarkCorpus(corpus);
if (!valid.valid) {
  throw new Error(`Invalid corpus: ${valid.errors.join('; ')}`);
}

const runId = process.env.BENCHMARK_RUN_ID || `run-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const runDir = resolveRunDir(runId);
const seeds = listBenchmarkSeeds(corpus);
const artifacts = [];

for (const spec of seeds) {
  const song = generateFullSong(spec.genreId, spec.seed, { lengthMode: 'standard', playbackMode: 'one-shot' });
  const payload = JSON.stringify(song);
  const relPath = join('plans', spec.genreId, `${spec.seed}.json`);
  const fullPath = join(runDir, relPath);
  ensureDir(fullPath);
  writeFileSync(fullPath, payload, 'utf8');

  artifacts.push({
    genreId: spec.genreId,
    seed: spec.seed,
    kind: spec.includeFullArrangement ? ('full' as const) : ('excerpt' as const),
    path: relPath,
    sha256: sha256Buffer(payload),
    durationSec: song.timeline.totalDurationSec,
    bpm: song.composition.plan.context.bpm,
    kit: song.composition.plan.context.kit,
  });
}

const manifestPath = writeManifest(runDir, {
  schemaVersion: 1,
  runId,
  corpusId: corpus.corpusId,
  generatorVersion: COMPOSER_VERSION,
  commit: process.env.GIT_COMMIT || 'working-tree',
  createdAt: new Date().toISOString(),
  sampleRate: corpus.conditions.sampleRate,
  bitDepth: corpus.conditions.bitDepth,
  artifacts,
});

process.stdout.write(`Generated ${artifacts.length} benchmark compositions -> ${manifestPath}\n`);
