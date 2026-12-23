import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { revealBlindAbResults } from '../../src/benchmark/comparison';
import type { BlindAbPair, BlindAbVerdict } from '../../src/benchmark/types';
import { ensureDir, readManifest, resolveRunDir } from './manifest';

const baselineDir = resolveRunDir(process.argv[2]);
const candidateDir = resolveRunDir(process.argv[3]);
const pairsPath = process.argv[4];
const verdictsPath = process.argv[5];

const baseManifest = readManifest(baselineDir);
const candManifest = readManifest(candidateDir);

if (pairsPath && verdictsPath) {
  const pairs = JSON.parse(readFileSync(pairsPath, 'utf8')) as BlindAbPair[];
  const verdicts = JSON.parse(readFileSync(verdictsPath, 'utf8')) as BlindAbVerdict[];
  const report = revealBlindAbResults(pairs, verdicts, baseManifest.runId, candManifest.runId);
  const outPath = join(candidateDir, 'comparison.json');
  ensureDir(outPath);
  writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  process.stdout.write(`Compared ${report.totalPairs} blind A/B pairs -> ${outPath}\n`);
} else {
  const diff = {
    baselineRunId: baseManifest.runId,
    candidateRunId: candManifest.runId,
    baselineArtifacts: baseManifest.artifacts.length,
    candidateArtifacts: candManifest.artifacts.length,
    status: 'Awaiting blind A/B pairs and listener verdicts.',
  };
  const outPath = join(candidateDir, 'comparison.json');
  ensureDir(outPath);
  writeFileSync(outPath, JSON.stringify(diff, null, 2), 'utf8');
  process.stdout.write(`Wrote run comparison metadata -> ${outPath}\n`);
}
