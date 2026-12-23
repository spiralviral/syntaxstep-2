import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AudioQualityReport, MusicalDiagnosticsReport } from '../../src/benchmark/types';
import { readManifest, resolveRunDir } from './manifest';

interface AnalysisFile {
  audioReports: Array<{ genreId: string; seed: string; report: AudioQualityReport }>;
  musicalReports: MusicalDiagnosticsReport[];
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Number((sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2).toFixed(2));
}

function counts<T extends string>(values: T[]): Record<string, number> {
  return values.reduce<Record<string, number>>((out, value) => {
    out[value] = (out[value] ?? 0) + 1;
    return out;
  }, {});
}

const runId = process.argv[2] || process.env.BENCHMARK_RUN_ID || 'latest';
const runDir = resolveRunDir(runId);
const manifest = readManifest(runDir);
const analysis = JSON.parse(readFileSync(join(runDir, 'analysis.json'), 'utf8')) as AnalysisFile;
const excerptArtifacts = manifest.artifacts.filter((item) => item.kind === 'excerpt');
const audioByGenre = new Map<string, AnalysisFile['audioReports']>();
const diagnosticsByGenre = new Map<string, MusicalDiagnosticsReport[]>();

for (const item of analysis.audioReports) {
  const rows = audioByGenre.get(item.genreId) ?? [];
  rows.push(item);
  audioByGenre.set(item.genreId, rows);
}
for (const item of analysis.musicalReports) {
  const rows = diagnosticsByGenre.get(item.genreId) ?? [];
  rows.push(item);
  diagnosticsByGenre.set(item.genreId, rows);
}

const tempoBands = { '<100': 0, '100–119': 0, '120–139': 0, '140–159': 0, '160+': 0 };
for (const item of excerptArtifacts) {
  if (item.bpm < 100) tempoBands['<100']++;
  else if (item.bpm < 120) tempoBands['100–119']++;
  else if (item.bpm < 140) tempoBands['120–139']++;
  else if (item.bpm < 160) tempoBands['140–159']++;
  else tempoBands['160+']++;
}

const failureCounts = counts(analysis.audioReports.flatMap((item) => item.report.failures));
const warningCounts = counts(analysis.musicalReports.flatMap((item) => item.warnings.map((warning) => warning.code)));
const genreSummary = Array.from(audioByGenre.entries()).map(([genreId, rows]) => {
  const diagnostics = diagnosticsByGenre.get(genreId) ?? [];
  const passed = rows.filter((row) => row.report.passed).length;
  return {
    genreId,
    seeds: rows.length,
    technicalPassed: passed,
    technicalFailed: rows.length - passed,
    medianBpm: median(excerptArtifacts.filter((item) => item.genreId === genreId).map((item) => item.bpm)),
    medianLufs: median(rows.map((row) => row.report.integratedLufs)),
    medianTruePeakDbtp: median(rows.map((row) => row.report.metering.truePeakDbfs)),
    medianMonoLossDb: median(rows.map((row) => row.report.monoLossDb)),
    structuralMedians: {
      uniqueBarRatio: median(diagnostics.map((row) => row.metrics.uniqueBarRatio)),
      sectionCount: median(diagnostics.map((row) => row.metrics.sectionCount)),
      energyRange: median(diagnostics.map((row) => row.metrics.energyRange)),
      motifNotes: median(diagnostics.map((row) => row.metrics.motifNotes)),
      secondPeakDevelopedCount: diagnostics.filter((row) => row.metrics.secondPeakDeveloped).length,
    },
    warnings: counts(diagnostics.flatMap((row) => row.warnings.map((warning) => warning.code))),
    failures: counts(rows.flatMap((row) => row.report.failures)),
  };
});

const summary = {
  runId,
  commit: manifest.commit,
  generatorVersion: manifest.generatorVersion,
  corpusId: manifest.corpusId,
  sampleRate: manifest.sampleRate,
  bitDepth: manifest.bitDepth,
  excerptSeedCount: excerptArtifacts.length,
  fullArrangementCount: manifest.artifacts.filter((item) => item.kind === 'full').length,
  bpm: {
    min: Math.min(...excerptArtifacts.map((item) => item.bpm)),
    median: median(excerptArtifacts.map((item) => item.bpm)),
    max: Math.max(...excerptArtifacts.map((item) => item.bpm)),
    bands: tempoBands,
  },
  kitCounts: counts(excerptArtifacts.map((item) => item.kit)),
  technical: {
    passed: analysis.audioReports.filter((item) => item.report.passed).length,
    failed: analysis.audioReports.filter((item) => !item.report.passed).length,
    failures: failureCounts,
    medianLufs: median(analysis.audioReports.map((item) => item.report.integratedLufs)),
    medianTruePeakDbtp: median(analysis.audioReports.map((item) => item.report.metering.truePeakDbfs)),
    medianMonoLossDb: median(analysis.audioReports.map((item) => item.report.monoLossDb)),
  },
  diagnostics: {
    compositionCount: analysis.musicalReports.length,
    totalWarnings: analysis.musicalReports.reduce((sum, item) => sum + item.warnings.length, 0),
    warningCodes: warningCounts,
  },
  genres: genreSummary,
  humanListening: 'PENDING — scorecard.csv is intentionally blank until human audition.',
};

const jsonPath = join(runDir, 'summary.json');
const mdPath = join(runDir, 'summary.md');
writeFileSync(jsonPath, JSON.stringify(summary, null, 2), 'utf8');
const lines = [
  '# SYNTAXSTEP seed quality audit',
  '',
  `- Commit: \`${manifest.commit}\``,
  `- Generator: ${manifest.generatorVersion}`,
  `- Corpus: ${summary.excerptSeedCount} seeds, ${summary.fullArrangementCount} full arrangements, ${manifest.sampleRate / 1000} kHz / ${manifest.bitDepth}-bit WAV`,
  `- BPM: ${summary.bpm.min}–${summary.bpm.max}, median ${summary.bpm.median}; bands ${Object.entries(tempoBands).map(([band, count]) => `${band}: ${count}`).join(' · ')}`,
  `- Technical audio: ${summary.technical.passed}/${summary.excerptSeedCount} passed, ${summary.technical.failed} failed`,
  `- Structural diagnostics: ${summary.diagnostics.totalWarnings} warnings across ${summary.diagnostics.compositionCount} compositions`,
  '- Human listening: pending; automated metrics are not artistic scores.',
  '',
  '| Genre | Seeds | Audio pass | Audio fail | Median BPM | Median LUFS | Structural warnings |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...genreSummary.map((row) => `| ${row.genreId} | ${row.seeds} | ${row.technicalPassed} | ${row.technicalFailed} | ${row.medianBpm} | ${row.medianLufs} | ${Object.values(row.warnings).reduce((a, b) => a + b, 0)} |`),
  '',
  '## Technical failure codes',
  ...Object.entries(failureCounts).map(([code, count]) => `- ${code}: ${count}`),
  '',
  '## Structural warning codes',
  ...Object.entries(warningCounts).map(([code, count]) => `- ${code}: ${count}`),
  '',
  '## Human listening',
  'Fill scorecard.csv after audition. These diagnostics do not judge whether a groove, melody, sound choice, or transition is compelling.',
];
const markdown = lines.join('\n') + '\n';
writeFileSync(mdPath, markdown, 'utf8');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
process.stdout.write(markdown);
process.stdout.write(`Wrote compact benchmark summary -> ${jsonPath}\n`);
