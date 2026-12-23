import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateFullSong } from '../src/composer';
import { renderTimelineOffline } from '../src/audio/render/offlineRenderer';
import {
  SCORE_DIMENSIONS,
  analyzeMusicalDiagnostics,
  createBlindAbPairs,
  evaluateAudioQuality,
  evaluateReleaseGates,
  listBenchmarkSeeds,
  listFullArrangementSeeds,
  revealBlindAbResults,
  summarizeScoresByGenre,
  validateBenchmarkCorpus,
  validateBlindScoreEntry,
  type BenchmarkCorpus,
  type BlindAbVerdict,
  type BlindScoreEntry,
  type ScoreDimension,
} from '../src/benchmark';
import { buildStaticHtmlReport } from '../scripts/seed-quality/report';

const corpusPath = join(process.cwd(), 'benchmarks', 'seed-quality', 'corpus.v1.json');
const corpus = JSON.parse(readFileSync(corpusPath, 'utf8')) as BenchmarkCorpus;
const corpusCheck = validateBenchmarkCorpus(corpus);
assert.equal(corpusCheck.valid, true, `Corpus validation failed: ${corpusCheck.errors.join('; ')}`);
assert.equal(corpus.genres.length, 5);
assert.equal(listBenchmarkSeeds(corpus).length, 100);
assert.equal(listFullArrangementSeeds(corpus).length, 10);
for (const genre of corpus.genres) {
  assert.equal(genre.seeds.length, 20);
  assert.equal(genre.fullArrangementSeeds.length, 2);
}

const sr = 24000;
const len = sr;
const nanL = new Float32Array(len).fill(0.1);
const nanR = new Float32Array(len).fill(0.1);
nanL[100] = Number.NaN;
nanR[200] = Number.POSITIVE_INFINITY;
const nanReport = evaluateAudioQuality(nanL, nanR, sr);
assert.equal(nanReport.passed, false);
assert.equal(nanReport.nonFiniteSamples, 2);
assert.ok(nanReport.failures.some((failure) => failure.includes('NaN/Infinity')));

const clipL = new Float32Array(len).fill(1.0);
const clipR = new Float32Array(len).fill(1.0);
const clipReport = evaluateAudioQuality(clipL, clipR, sr);
assert.equal(clipReport.passed, false);
assert.ok(clipReport.failures.some((failure) => failure.includes('clipped')));

const dcL = new Float32Array(len).fill(0.2);
const dcR = new Float32Array(len).fill(0.2);
const dcReport = evaluateAudioQuality(dcL, dcR, sr);
assert.equal(dcReport.passed, false);
assert.ok(dcReport.failures.some((failure) => failure.includes('DC offset')));

const invL = new Float32Array(len);
const invR = new Float32Array(len);
for (let i = 0; i < len; i++) {
  const sample = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.4;
  invL[i] = sample;
  invR[i] = -sample;
}
const phaseReport = evaluateAudioQuality(invL, invR, sr);
assert.equal(phaseReport.passed, false);
assert.ok(phaseReport.monoLossDb > 6);
assert.ok(phaseReport.failures.some((failure) => failure.includes('Mono fold-down loss')));

const silentL = new Float32Array(len);
const silentR = new Float32Array(len);
const silentReport = evaluateAudioQuality(silentL, silentR, sr);
assert.equal(silentReport.passed, false);
assert.ok(silentReport.failures.some((failure) => failure.includes('near-silent')));

const song = generateFullSong('hip-hop', 'P0-HIPHOP-001', { lengthMode: 'short' });
const renderA = renderTimelineOffline(song.timeline, {
  sampleRate: 24000,
  maxDurationSec: 4,
  tailSec: 0.6,
  seed: 'P0-HIPHOP-001',
});
const renderB = renderTimelineOffline(song.timeline, {
  sampleRate: 24000,
  maxDurationSec: 4,
  tailSec: 0.6,
  seed: 'P0-HIPHOP-001',
});
assert.deepEqual(renderA.left, renderB.left);
assert.deepEqual(renderA.right, renderB.right);

const realAudioQuality = evaluateAudioQuality(renderA.left, renderA.right, renderA.sampleRate, {
  maxTruePeakDbtp: corpus.conditions.truePeakCeilingDbtp,
});
assert.equal(realAudioQuality.passed, true, realAudioQuality.failures.join('; '));
assert.equal(Number.isFinite(realAudioQuality.integratedLufs), true);
assert.ok(realAudioQuality.integratedLufs > -42);
assert.equal(Number.isFinite(realAudioQuality.loudnessRangeLu), true);
assert.ok(realAudioQuality.loudnessRangeLu >= 0);

const diag = analyzeMusicalDiagnostics(song);
assert.equal(diag.genreId, 'hip-hop');
assert.equal(diag.seed, 'P0-HIPHOP-001');
assert.equal(diag.metrics.outOfScaleNotes, 0);
assert.equal(diag.metrics.arpChordToneRatio, 1);
assert.equal(diag.metrics.secondPeakDeveloped, true);
assert.ok(Array.isArray(diag.warnings));
for (const warning of diag.warnings) {
  assert.ok(['rhythm', 'harmony', 'motif', 'arrangement'].includes(warning.category));
  assert.ok(warning.code.length > 0 && warning.message.length > 0);
}

const makeScores = (value: number): Record<ScoreDimension, number> =>
  Object.fromEntries(SCORE_DIMENSIONS.map((dimension) => [dimension, value])) as Record<ScoreDimension, number>;

const invalidEntry: BlindScoreEntry = {
  seed: 'P0-HIPHOP-001',
  genreId: 'hip-hop',
  listenerId: 'L1',
  scores: { ...makeScores(4), groove: 6 },
  overall: 4,
  comments: 'Invalid score range',
};
assert.equal(validateBlindScoreEntry(invalidEntry).valid, false);
const invalidOverall = { ...invalidEntry, scores: makeScores(4), overall: Number.NaN };
assert.equal(validateBlindScoreEntry(invalidOverall).valid, false);

const entries: BlindScoreEntry[] = [
  { seed: 'P0-HIPHOP-001', genreId: 'hip-hop', listenerId: 'L1', scores: makeScores(5), overall: 5, comments: '' },
  { seed: 'P0-HIPHOP-001', genreId: 'hip-hop', listenerId: 'L2', scores: makeScores(1), overall: 1, comments: '' },
  { seed: 'P0-HIPHOP-002', genreId: 'hip-hop', listenerId: 'L1', scores: makeScores(4), overall: 4, comments: '' },
  { seed: 'P0-HIPHOP-003', genreId: 'hip-hop', listenerId: 'L1', scores: makeScores(5), overall: 5, comments: '' },
];
for (const entry of entries) assert.equal(validateBlindScoreEntry(entry).valid, true);
const summarized = summarizeScoresByGenre(entries);
assert.equal(summarized['hip-hop'].count, 4);
assert.equal(summarized['hip-hop'].uniqueSeedCount, 3);
assert.equal(summarized['hip-hop'].seedsAtOrAbove3_5, 2);
assert.equal(summarized['hip-hop'].medians.groove, 4.5);
assert.equal(summarized['hip-hop'].medians.transitions, 4.5);

const abInputs = ['001', '002', '003', '004', '005'].map((number) => ({
  seed: `P0-HOUSE-${number}`,
  genreId: 'house',
  baselinePath: `baseline/house-${number}.wav`,
  candidatePath: `candidate/house-${number}.wav`,
}));
const pairsA = createBlindAbPairs(abInputs, 'base-v0', 'cand-v1', 'shuffle-42');
const pairsB = createBlindAbPairs(abInputs, 'base-v0', 'cand-v1', 'shuffle-42');
assert.deepEqual(pairsA, pairsB);

const verdicts: BlindAbVerdict[] = pairsA.map((pair, index) => {
  if (index < 3) return { pairId: pair.pairId, listenerId: 'L1', choice: pair.secret.aIsCandidate ? 'A' : 'B' };
  if (index === 3) return { pairId: pair.pairId, listenerId: 'L1', choice: pair.secret.aIsCandidate ? 'B' : 'A' };
  return { pairId: pair.pairId, listenerId: 'L1', choice: 'tie' };
});
const comparison = revealBlindAbResults(pairsA, verdicts, 'base-v0', 'cand-v1');
assert.equal(comparison.totalPairs, 5);
assert.equal(comparison.candidateWins, 3);
assert.equal(comparison.candidateLosses, 1);
assert.equal(comparison.ties, 1);
assert.equal(comparison.winRate, 0.6);
assert.equal(comparison.byGenre.house.meets60PctGate, true);
assert.equal(comparison.improvedSeeds.length, 3);
assert.equal(comparison.regressedSeeds.length, 1);

const autoOnlyGates = evaluateReleaseGates({ audioReports: [realAudioQuality] });
assert.equal(autoOnlyGates.automatedTechnicalPassed, true);
assert.equal(autoOnlyGates.humanReviewCompleted, false);
assert.equal(autoOnlyGates.humanTargetsPassed, false);
assert.equal(autoOnlyGates.overallReleaseReady, false);

const passingSummaries = {
  house: {
    genreId: 'house',
    count: 20,
    uniqueSeedCount: 20,
    seedsAtOrAbove3_5: 16,
    medians: makeScores(4),
  },
};
const fullPassGates = evaluateReleaseGates({
  audioReports: [realAudioQuality],
  scoreSummaries: passingSummaries,
  comparison,
  expectedGenres: ['house'],
});
assert.equal(fullPassGates.automatedTechnicalPassed, true);
assert.equal(fullPassGates.humanReviewCompleted, true);
assert.equal(fullPassGates.humanTargetsPassed, true);
assert.equal(fullPassGates.overallReleaseReady, true);

const html = buildStaticHtmlReport({
  runId: 'run-<script>alert(1)</script>',
  gates: autoOnlyGates,
  audioCount: 1,
  audioFailed: 0,
  warningCount: diag.warnings.length,
  genres: ['hip-hop'],
});
assert.ok(!html.includes('<script>alert(1)</script>'));
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
assert.ok(html.includes('AUTOMATED PASS — HUMAN REVIEW PENDING'));
assert.ok(html.includes('#000000') && html.includes('#FFFFFF') && html.includes('#FF0000'));

process.stdout.write('Seed Quality Lab tests passed (corpus, audio gates, determinism, diagnostics, blind A/B, release gates, report).\n');
