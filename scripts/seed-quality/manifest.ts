import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BenchmarkCorpus, BenchmarkManifest } from '../../src/benchmark/types';

export const CORPUS_PATH = 'benchmarks/seed-quality/corpus.v1.json';
export const OUTPUT_ROOT = 'benchmark-output';

export function loadCorpus(path = CORPUS_PATH): BenchmarkCorpus {
  return JSON.parse(readFileSync(path, 'utf8')) as BenchmarkCorpus;
}

export function sha256Buffer(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

export function ensureDir(filePath: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
}

export function resolveRunDir(runId?: string): string {
  return join(OUTPUT_ROOT, runId || process.env.BENCHMARK_RUN_ID || 'latest');
}

export function writeManifest(runDir: string, manifest: BenchmarkManifest): string {
  const outPath = join(runDir, 'manifest.json');
  ensureDir(outPath);
  writeFileSync(outPath, JSON.stringify(manifest, null, 2), 'utf8');
  return outPath;
}

export function readManifest(runDir: string): BenchmarkManifest {
  return JSON.parse(readFileSync(join(runDir, 'manifest.json'), 'utf8')) as BenchmarkManifest;
}
