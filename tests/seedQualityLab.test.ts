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

// 1. Validate frozen golden benchmark corpus (5 genres, 100 unique seeds, 10 full-arrangement seeds)
const corpusPath = join(process.cwd(), 'benchmarks', 'seed-quality', 'corpus.v1.json');
const corpus = JSON.parse(readFileSync(corpusPath, 'utf8')) as BenchmarkCorpus;
const corpusCheck = validateBenchmarkCorpus(corpus);
assert.equal(corpusCheck.valid, true, `Corpus validation failed: ${corpusCheck.errors.join('; ')}`);
assert.equal(corpus.genres.length, 5, 'Expected exactly 5 benchmark genres.');

const allSeeds = listBenchmarkSeeds(corpus);
const fullSeeds = listFullArrangementSeeds(corpus);
assert.equal(allSeeds.length, 100, 'Expected 100 unique benchmark seeds.');
assert.equal(fullSeeds.length, 10, 'Expected 10 full-arrangement seeds.');
for (const genre of corpus.genres) {
  assert.equal(genre.seeds.length, 20, `Genre ${genre.genreId} must have 20 seeds.`);
  assert.equal(genre.fullArrangementSeeds.length, 2, `Genre ${genre.genreId} must have 2 full-arrangement seeds.`);
}

// 2. Technical audio quality gate detects injected defects
const sr = 24000;
const len = sr; // 1 second

// 2a. Non-finite samples (NaN / Infinity)
const nanL = new Float32Array(len).fill(0.1);
const nanR = new Float32Array(len).fill(0.1);
nanL[100] = Number.NaN;
nanR[200] = Number.POSITIVE_INFINITY;
const nanReport = evaluateAudioQuality(nanL, nanR, sr);
assert.equal(nanReport.passed, false);
assert.equal(nanReport.nonFiniteSamples, 2);
assert.ok(nanReport.failures.some((f) => f.includes('NaN/Infinity')));

// 2b. Digital clipping
const clipL = new Float32Array(len).fill(1.0);
const clipR = new Float32Array(len).fill(1.0);
const clipReport = evaluateAudioQuality(clipL, clipR, sr);
assert.equal(clipReport.passed, false);
assert.ok(clipReport.failures.some((f) => f.includes('clipped')));

// 2c. DC offset
const dcL = new Float32Array(len).fill(0.2);
const dcR = new Float32Array(len).fill(0.2);
const dcReport = evaluateAudioQuality(dcL, dcR, sr);
assert.equal(dcReport.passed, false);
assert.ok(dcReport.failures.some((f) => f.includes('DC offset')));

// 2d. Severe mono phase cancellation (L = -R)
const invL = new Float32Array(len);
const invR = new Float32Array(len);
for (let i = 0; i < len; i++) {
  const s = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.4;
  invL[i] = s;
  invR[i] = -s;
}
const phaseReport = evaluateAudioQuality(invL, invR, sr);
assert.equal(phaseReport.passed, false);
assert.ok(phaseReport.monoLossDb > 6, `Expected mono loss > 6 dB, got ${phaseReport.monoLossDb}`);
assert.ok(phaseReport.failures.some((f) => f.includes('Mono fold-down loss')));

// 2e. Near-silent render
const silentL = new Float32Array(len);
const silentR = new Float32Array(len);
const silentReport = evaluateAudioQuality(silentL, silentR, sr);
assert.equal(silentReport.passed, false);
assert.ok(silentReport.failures.some((f) => f.includes('near-silent')));

// 3. Real offline render determinism & K-weighted loudness measurement on P0-HIPHOP-001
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
assert.deepEqual(renderA.left, renderB.left, 'P0-HIPHOP-001 left render must be deterministic.');
assert.deepEqual(renderA.right, renderB.right, 'P0-HIPHOP-001 right render must be deterministic.');

const realAudioQuality = evaluateAudioQuality(renderA.left, renderA.right, renderA.sampleRate, {
  maxTruePeakDbtp: corpus.conditions.truePeakCeilingDbtp,
});
assert.equal(realAudioQuality.passed, true, `Unexpected audio quality failure: ${realAudioQuality.failures.join('; ')}`);
assert.equal(Number.isFinite(realAudioQuality.integratedLufs), true);
assert.ok(realAudioQuality.integratedLufs > -42, `Expected audible LUFS, got ${realAudioQuality.integratedLufs}`);
assert.equal(Number.isFinite(realAudioQuality.loudnessRangeLu), true);
assert.ok(realAudioQuality.loudnessRangeLu >= 0);

// 4. Musical structural diagnostics (non-scoring warnings only)
const diag = analyzeMusicalDiagnostics(song);
assert.equal(diag.genreId, 'hip-hop');
assert.equal(diag.seed, 'P0-HIPHOP-001');
assert.equal(diag.metrics.outOfScaleNotes, 0);
assert.equal(diag.metrics.arpChordToneRatio, 1);
assert.equal(diag.metrics.secondPeakDeveloped, true);
assert.ok(Array.isArray(diag.warnings));
for (const w of diag.warnings) {
  assert.ok(['rhythm', 'harmony', 'motif', 'arrangement'].includes(w.category));
  assert.ok(w.code.length > 0 && w.message.length > 0);
}

// 5. Blind score validation & per-genre median aggregation
const makeScores = (val: number): Record<ScoreDimension, number> =>
  Object.fromEntries(SCORE_DIMENSIONS.map((d) => [d, val])) as Record<ScoreDimension, number>;

const invalidEntry: BlindScoreEntry = {
  seed: 'P0-HIPHOP-001',
  genreId: 'hip-hop',
  listenerId: 'L1',
  scores: { ...makeScores(4), groove: 6 },
  overall: 4,
  comments: 'Invalid score range',
};
assert.equal(validateBlindScoreEntry(invalidEntry).valid, false);\nconst invalidOverall = { ...invalidEntry, scores: makeScores(4), overall: Number.NaN };\nassert.equal(validateBlindScoreEntry(invalidOverall).valid, false);

const entries: BlindScoreEntry[] = [
  { seed: 'P0-HIPHOP-001', genreId: 'hip-hop', listenerId: 'L1', scores: makeScores(3), overall: 3, comments: '' },
  { seed: 'P0-HIPHOP-002', genreId: 'hip-hop', listenerId: 'L1', scores: makeScores(4), overall: 4, comments: '' },
  { seed: 'P0-HIPHOP-003', genreId: 'hip-hop', listenerId: 'L1', scores: makeScores(5), overall: 5, comments: '' },
];
for (const e of entries) {
  assert.equal(validateBlindScoreEntry(e).valid, true);
}
const summarized = summarizeScoresByGenre(entries);
assert.equal(summarized['hip-hop'].count, 4);\nassert.equal(summarized['hip-hop'].uniqueSeedCount, 3);
assert.equal(summarized['hip-hop'].seedsAtOrAbove3_5, 2);
assert.equal(summarized['hip-hop'].medians.groove, 4.5);
assert.equal(summarized['hip-hop'].medians.harmony, 4.5);

// 6. Blind A/B deterministic pairing & reveal
const abInputs = ['001', '002', '003', '004', '005'].map((n) => ({
  seed: `P0-HOUSE-${n}`,
  genreId: 'house',
  baselinePath: `baseline/house-${n}.wav`,
  candidatePath: `candidate/house-${n}.wav`,
}));
const pairsA = createBlindAbPairs(abInputs, 'base-v0', 'cand-v1', 'shuffle-42');
const pairsB = createBlindAbPairs(abInputs, 'base-v0', 'cand-v1', 'shuffle-42');
assert.deepEqual(pairsA, pairsB, 'Blind A/B pairing must be deterministic for a fixed shuffle seed.');

// Cast 3 candidate wins, 1 loss, 1 tie -> 60% win rate
const verdicts: BlindAbVerdict[] = pairsA.map((p, idx) => {
  if (idx < 3) {
    return { pairId: p.pairId, listenerId: 'L1', choice: p.secret.aIsCandidate ? 'A' : 'B' };
  }
  if (idx === 3) {
    return { pairId: p.pairId, listenerId: 'L1', choice: p.secret.aIsCandidate ? 'B' : 'A' };
  }
  return { pairId: p.pairId, listenerId: 'L1', choice: 'tie' };
});
const comp = revealBlindAbResults(pairsA, verdicts, 'base-v0', 'cand-v1');
assert.equal(comp.totalPairs, 5);
assert.equal(comp.candidateWins, 3);
assert.equal(comp.candidateLosses, 1);
assert.equal(comp.ties, 1);
assert.equal(comp.winRate, 0.6);
assert.equal(comp.byGenre.house.meets60PctGate, true);
assert.equal(comp.improvedSeeds.length, 3);
assert.equal(comp.regressedSeeds.length, 1);

// 7. Release gate strictly separates automated technical pass from human blind listening
const autoOnlyGates = evaluateReleaseGates({ audioReports: [realAudioQuality] });
assert.equal(autoOnlyGates.automatedTechnicalPassed, true);
assert.equal(autoOnlyGates.humanReviewCompleted, false);
assert.equal(autoOnlyGates.humanTargetsPassed, false);
assert.equal(autoOnlyGates.overallReleaseReady, false);

const passingSummaries = {
  house: {
    genreId: 'house',
    count: 20,
    seedsAtOrAbove3_5: 16,
    medians: makeScores(4),
  },
};
const fullPassGates = evaluateReleaseGates({
  audioReports: [realAudioQuality],
  scoreSummaries: passingSummaries,
  comparison: comp,
});
assert.equal(fullPassGates.automatedTechnicalPassed, true);
assert.equal(fullPassGates.humanReviewCompleted, true);
assert.equal(fullPassGates.humanTargetsPassed, true);
assert.equal(fullPassGates.overallReleaseReady, true);

// 8. Static monochrome HTML report escapes HTML safely and renders status badge
const html = buildStaticHtmlReport({
  runId: 'run-<script>alert(1)</script>',
  gates: autoOnlyGates,
  audioCount: 1,
  audioFailed: 0,
  warningCount: diag.warnings.length,
  genres: ['hip-hop'],
});
assert.ok(!html.includes('<script>alert(1)</script>'), 'HTML report must escape untrusted runId.');
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
assert.ok(html.includes('AUTOMATED PASS — HUMAN REVIEW PENDING'));
assert.ok(html.includes('#000000') && html.includes('#FFFFFF') && html.includes('#FF0000'));

process.stdout.write('Seed Quality Lab tests passed (corpus, audio gates, determinism, diagnostics, blind A/B, release gates, report).\n');
