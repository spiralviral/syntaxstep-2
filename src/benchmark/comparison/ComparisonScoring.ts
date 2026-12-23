import { SCORE_DIMENSIONS, type ScoreDimension } from '../types';
import { validateAudioAsset } from '../audio/AudioAssetValidator';
import type {
  BlindAssignmentRecord,
  ComparisonAssessmentEntry,
  ComparisonAudioAsset,
  ComparisonReviewMode,
  ListeningCoverage,
  PreviewPlaybackMode,
} from '../audio/types';
import { evaluateListeningGate } from './ListeningHistory';

export function createDefaultScores(value = 3): Record<ScoreDimension, number> {
  return Object.fromEntries(SCORE_DIMENSIONS.map((d) => [d, value])) as Record<ScoreDimension, number>;
}

/**
 * Validates that both candidates have verified audio assets, adequate listening
 * coverage, and valid 1–5 scores across all seven Phase 6 rubric dimensions.
 */
export function validateComparisonSubmission(input: {
  assetA: ComparisonAudioAsset | null;
  assetB: ComparisonAudioAsset | null;
  listeningA: ListeningCoverage;
  listeningB: ListeningCoverage;
  playbackMode: PreviewPlaybackMode;
  scoresA: Record<ScoreDimension, number>;
  scoresB: Record<ScoreDimension, number>;
  preference: 'A' | 'B' | 'tie';
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  const checkA = validateAudioAsset(input.assetA);
  const checkB = validateAudioAsset(input.assetB);
  if (!checkA.valid) errors.push(`Track A audio invalid: ${checkA.errors.join(' ')}`);
  if (!checkB.valid) errors.push(`Track B audio invalid: ${checkB.errors.join(' ')}`);

  const listenGate = evaluateListeningGate(input.listeningA, input.listeningB, input.playbackMode);
  if (!listenGate.allowed && listenGate.reason) errors.push(listenGate.reason);

  for (const dim of SCORE_DIMENSIONS) {
    const a = input.scoresA[dim];
    const b = input.scoresB[dim];
    if (!Number.isFinite(a) || a < 1 || a > 5) errors.push(`Track A ${dim} must be 1–5.`);
    if (!Number.isFinite(b) || b < 1 || b > 5) errors.push(`Track B ${dim} must be 1–5.`);
  }
  if (!['A', 'B', 'tie'].includes(input.preference)) {
    errors.push('Overall preference must be A, B, or tie.');
  }

  return { valid: errors.length === 0, errors };
}

export function buildComparisonAssessment(input: {
  sessionId: string;
  seed: string;
  genreId: string;
  listenerId: string;
  reviewMode: ComparisonReviewMode;
  scoresA: Record<ScoreDimension, number>;
  scoresB: Record<ScoreDimension, number>;
  preference: 'A' | 'B' | 'tie';
  notes: string;
  listeningA: ListeningCoverage;
  listeningB: ListeningCoverage;
}): ComparisonAssessmentEntry {
  return {
    ...input,
    scoresA: { ...input.scoresA },
    scoresB: { ...input.scoresB },
    notes: input.notes.trim(),
    submittedAt: new Date().toISOString(),
  };
}

/** Interprets the revealed preference in terms of baseline vs candidate. */
export function interpretPreferenceOutcome(
  blind: BlindAssignmentRecord,
  preference: 'A' | 'B' | 'tie'
): 'candidate-win' | 'baseline-win' | 'tie' {
  if (preference === 'tie') return 'tie';
  const pickedVersion = preference === 'A' ? blind.aVersion : blind.bVersion;
  return pickedVersion === 'candidate' ? 'candidate-win' : 'baseline-win';
}
