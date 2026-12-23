import { SeededRNG } from '../../utils/prng';
import type { BlindAssignmentRecord, CandidateSlot, GeneratorVersionId } from '../audio/types';

/**
 * Generates a randomized (deterministically reproducible per sessionId) blind
 * assignment mapping baseline/candidate to Track A and Track B.
 */
export function createBlindAssignment(
  sessionId: string,
  genreId: string,
  seed: string,
  nonce = ''
): BlindAssignmentRecord {
  const rng = new SeededRNG(`blind:${sessionId}:${genreId}:${seed}:${nonce}`);
  const aIsCandidate = rng.chance(0.5);
  return {
    sessionId,
    seed,
    genreId,
    aVersion: aIsCandidate ? 'candidate' : 'baseline',
    bVersion: aIsCandidate ? 'baseline' : 'candidate',
    revealed: false,
  };
}

export function getVersionForSlot(blind: BlindAssignmentRecord, slot: CandidateSlot): GeneratorVersionId {
  return slot === 'A' ? blind.aVersion : blind.bVersion;
}

export function revealBlindAssignment(blind: BlindAssignmentRecord): BlindAssignmentRecord {
  return { ...blind, revealed: true };
}
