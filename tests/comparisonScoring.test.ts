import assert from 'node:assert/strict';
import {
  buildComparisonAssessment,
  createBlindAssignment,
  createDefaultScores,
  createEmptyListeningCoverage,
  interpretPreferenceOutcome,
  recordHeardInterval,
  validateComparisonSubmission,
  type ComparisonAudioAsset,
} from '../src/benchmark';

const mockAsset = (id: string): ComparisonAudioAsset => ({
  id,
  candidateId: id,
  format: 'wav',
  sampleRate: 48000,
  channels: 2,
  bitDepth: 24,
  durationSeconds: 16,
  audioBlobKey: `key-${id}`,
  checksum: 'deadbeef00001111',
  waveformPeaks: [0.1, 0.4, 0.8, 0.3],
  createdAt: new Date().toISOString(),
});

const heardFull = recordHeardInterval(createEmptyListeningCoverage(16), 0, 16, 16, { completedRun: true });
const unheard = createEmptyListeningCoverage(16);

// 1. Missing audio asset must block submission
const missingAudio = validateComparisonSubmission({
  assetA: mockAsset('a'),
  assetB: null,
  listeningA: heardFull,
  listeningB: heardFull,
  playbackMode: 'excerpt-8bar',
  scoresA: createDefaultScores(4),
  scoresB: createDefaultScores(3),
  preference: 'A',
});
assert.equal(missingAudio.valid, false);
assert.ok(missingAudio.errors.some((e) => e.includes('Track B audio invalid')));

// 2. Insufficient listening must block submission
const notListened = validateComparisonSubmission({
  assetA: mockAsset('a'),
  assetB: mockAsset('b'),
  listeningA: heardFull,
  listeningB: unheard,
  playbackMode: 'excerpt-8bar',
  scoresA: createDefaultScores(4),
  scoresB: createDefaultScores(3),
  preference: 'A',
});
assert.equal(notListened.valid, false);

// 3. Valid submission passes and reveals true winner
const valid = validateComparisonSubmission({
  assetA: mockAsset('a'),
  assetB: mockAsset('b'),
  listeningA: heardFull,
  listeningB: heardFull,
  playbackMode: 'excerpt-8bar',
  scoresA: createDefaultScores(4),
  scoresB: createDefaultScores(3),
  preference: 'A',
});
assert.equal(valid.valid, true);

const blind = createBlindAssignment('cmp-test', 'ukg', 'P0-UKG-014');
const assessment = buildComparisonAssessment({
  sessionId: 'cmp-test',
  seed: 'P0-UKG-014',
  genreId: 'ukg',
  listenerId: 'L1',
  reviewMode: 'composition',
  scoresA: createDefaultScores(4),
  scoresB: createDefaultScores(3),
  preference: 'A',
  notes: 'Stronger shuffle and bass pocket.',
  listeningA: heardFull,
  listeningB: heardFull,
});
assert.equal(assessment.preference, 'A');
const expectedOutcome = blind.aVersion === 'candidate' ? 'candidate-win' : 'baseline-win';
assert.equal(interpretPreferenceOutcome(blind, assessment.preference), expectedOutcome);
assert.equal(interpretPreferenceOutcome(blind, 'tie'), 'tie');

process.stdout.write('comparisonScoring tests passed.\n');
