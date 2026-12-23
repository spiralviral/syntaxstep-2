import { SeededRNG } from '../utils/prng';
import type { BlindAbPair, BlindAbVerdict, ComparisonReport } from './types';

/**
 * Creates anonymized blind A/B comparison pairs, deterministically shuffling
 * which version occupies slot A vs B while concealing version IDs until reveal.
 */
export function createBlindAbPairs(
  seeds: Array<{ seed: string; genreId: string; baselinePath: string; candidatePath: string }>,
  baselineRunId: string,
  candidateRunId: string,
  shuffleSeed: string
): BlindAbPair[] {
  const rng = new SeededRNG(`${shuffleSeed}:${baselineRunId}:${candidateRunId}`);
  return seeds.map((item, idx) => {
    const aIsCandidate = rng.chance(0.5);
    return {
      pairId: `pair-${String(idx + 1).padStart(3, '0')}`,
      seed: item.seed,
      genreId: item.genreId,
      trackA: {
        label: 'A',
        refPath: aIsCandidate ? item.candidatePath : item.baselinePath,
      },
      trackB: {
        label: 'B',
        refPath: aIsCandidate ? item.baselinePath : item.candidatePath,
      },
      secret: {
        aIsCandidate,
        baselineRunId,
        candidateRunId,
      },
    };
  });
}

/** Reveals blind A/B verdicts and computes per-genre win/loss/tie rates plus the 60% gate. */
export function revealBlindAbResults(
  pairs: BlindAbPair[],
  verdicts: BlindAbVerdict[],
  baselineRunId: string,
  candidateRunId: string
): ComparisonReport {
  const pairMap = new Map(pairs.map((p) => [p.pairId, p]));
  let candidateWins = 0;
  let candidateLosses = 0;
  let ties = 0;
  const improvedSeeds: string[] = [];
  const regressedSeeds: string[] = [];
  const genreTotals = new Map<string, { wins: number; losses: number; ties: number }>();

  for (const verdict of verdicts) {
    const pair = pairMap.get(verdict.pairId);
    if (!pair) continue;
    const g = genreTotals.get(pair.genreId) ?? { wins: 0, losses: 0, ties: 0 };

    if (verdict.choice === 'tie') {
      ties++;
      g.ties++;
    } else {
      const candidateWon =
        (verdict.choice === 'A' && pair.secret.aIsCandidate) ||
        (verdict.choice === 'B' && !pair.secret.aIsCandidate);
      if (candidateWon) {
        candidateWins++;
        g.wins++;
        improvedSeeds.push(pair.seed);
      } else {
        candidateLosses++;
        g.losses++;
        regressedSeeds.push(pair.seed);
      }
    }
    genreTotals.set(pair.genreId, g);
  }

  const byGenre: ComparisonReport['byGenre'] = {};
  for (const [genreId, stats] of genreTotals.entries()) {
    const total = Math.max(1, stats.wins + stats.losses + stats.ties);
    const winRate = Number((stats.wins / total).toFixed(3));
    byGenre[genreId] = {
      ...stats,
      winRate,
      meets60PctGate: winRate >= 0.6,
    };
  }

  const totalPairs = candidateWins + candidateLosses + ties;
  return {
    baselineRunId,
    candidateRunId,
    totalPairs,
    candidateWins,
    candidateLosses,
    ties,
    winRate: totalPairs > 0 ? Number((candidateWins / totalPairs).toFixed(3)) : 0,
    byGenre,
    improvedSeeds: Array.from(new Set(improvedSeeds)),
    regressedSeeds: Array.from(new Set(regressedSeeds)),
  };
}
