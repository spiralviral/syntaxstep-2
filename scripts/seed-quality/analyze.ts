import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateAudioQuality } from '../../src/benchmark/audioMetrics';
import { analyzeMusicalDiagnostics } from '../../src/benchmark/musicalMetrics';
import { evaluateReleaseGates } from '../../src/benchmark/validation';
import { renderTimelineOffline } from '../../src/audio/render/offlineRenderer';
import type { FullSongBundle } from '../../src/composer/arrangement';
import { ensureDir, loadCorpus, resolveRunDir } from './manifest';
import { listBenchmarkSeeds } from '../../src/benchmark/corpus';
import { loadSampleBankFromDisk } from './sampleBank';

const corpus = loadCorpus();
const runDir = resolveRunDir(process.argv[2]);
const seeds = listBenchmarkSeeds(corpus);
const audioReports = [];
const musicalReports = [];
const sampleBank = loadSampleBankFromDisk();

for (const spec of seeds) {
  const planPath = join(runDir, 'plans', spec.genreId, `${spec.seed}.json`);
  const song = JSON.parse(readFileSync(planPath, 'utf8')) as FullSongBundle;
  musicalReports.push(analyzeMusicalDiagnostics(song));

  const secondsPerBar = (60 / song.timeline.bpm) * song.timeline.meter.beatsPerBar;
  const rendered = renderTimelineOffline(song.timeline, {
    sampleRate: corpus.conditions.sampleRate,
    maxDurationSec: secondsPerBar * corpus.conditions.excerptBars,
    tailSec: 1.0,
    seed: spec.seed,
    sampleBank,
  });
  audioReports.push({
    genreId: spec.genreId,
    seed: spec.seed,
    report: evaluateAudioQuality(rendered.left, rendered.right, rendered.sampleRate, {
      maxTruePeakDbtp: corpus.conditions.truePeakCeilingDbtp,
    }),
  });
}

const gates = evaluateReleaseGates({
  audioReports: audioReports.map((entry) => entry.report),
});

const outPath = join(runDir, 'analysis.json');
ensureDir(outPath);
writeFileSync(outPath, JSON.stringify({ audioReports, musicalReports, gates }, null, 2), 'utf8');
process.stdout.write(`Analyzed ${seeds.length} compositions -> ${outPath}\n`);
