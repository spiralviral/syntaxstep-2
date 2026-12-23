import type { AudioQualityReport, ComparisonReport, GenreScoreSummary, ReleaseGateReport } from './types';
import { listCompositionGenreIds } from '../composer/profiles';

const DEFAULT_EXPECTED_GENRES = listCompositionGenreIds();

/**
 * Keeps technical rendering checks separate from subjective listening gates.
 * Human review is complete only when every expected seed in every expected genre is scored.
 */
export function evaluateReleaseGates(input: {
  audioReports: AudioQualityReport[];
  scoreSummaries?: Record<string, GenreScoreSummary>;
  comparison?: ComparisonReport;
  expectedGenres?: string[];
  expectedSeedsPerGenre?: number;
}): ReleaseGateReport {
  const reasons: string[] = [];
  const audioFailures = input.audioReports.filter((report) => !report.passed).length;
  const automatedTechnicalPassed = input.audioReports.length > 0 && audioFailures === 0;

  if (!automatedTechnicalPassed) {
    reasons.push(
      input.audioReports.length === 0
        ? 'No audio quality reports provided.'
        : `${audioFailures} rendered track(s) failed technical audio gates.`
    );
  }

  const summaries = input.scoreSummaries;
  const expectedGenres = input.expectedGenres ?? DEFAULT_EXPECTED_GENRES;
  const expectedSeedsPerGenre = input.expectedSeedsPerGenre ?? 20;
  const missingGenres = expectedGenres.filter((genreId) => !summaries?.[genreId]);
  const incompleteGenres = expectedGenres.filter((genreId) => {
    const summary = summaries?.[genreId];
    return summary !== undefined && summary.uniqueSeedCount < expectedSeedsPerGenre;
  });

  const humanReviewCompleted = Boolean(
    summaries &&
    missingGenres.length === 0 &&
    incompleteGenres.length === 0
  );

  let humanTargetsPassed = false;
  if (!humanReviewCompleted) {
    reasons.push('Human listening review is incomplete.');
    for (const genreId of missingGenres) reasons.push(`${genreId}: no listening scores supplied.`);
    for (const genreId of incompleteGenres) {
      const count = summaries?.[genreId]?.uniqueSeedCount ?? 0;
      reasons.push(`${genreId}: ${count}/${expectedSeedsPerGenre} unique seeds scored.`);
    }
  } else {
    humanTargetsPassed = true;
    for (const genreId of expectedGenres) {
      const summary = summaries![genreId];
      if (summary.seedsAtOrAbove3_5 < 16) {
        humanTargetsPassed = false;
        reasons.push(`${genreId}: ${summary.seedsAtOrAbove3_5}/20 seeds >= 3.5 (target 16).`);
      }

      const coreMedians: Array<keyof GenreScoreSummary['medians']> = [
        'groove', 'arrangement', 'harmony', 'melody', 'transitions', 'genreIdentity', 'soundDesign',
      ];
      const weakDimensions = coreMedians.filter((dimension) => summary.medians[dimension] < 4);
      if (weakDimensions.length > 0) {
        humanTargetsPassed = false;
        reasons.push(`${genreId}: median below 4.0 for ${weakDimensions.join(', ')}.`);
      }
    }

    if (input.comparison) {
      const missingComparisons = expectedGenres.filter((genreId) => !input.comparison?.byGenre[genreId]);
      if (missingComparisons.length > 0) {
        humanTargetsPassed = false;
        reasons.push(`Missing blind A/B results for: ${missingComparisons.join(', ')}.`);
      }
      for (const [genreId, result] of Object.entries(input.comparison.byGenre)) {
        if (!result.meets60PctGate) {
          humanTargetsPassed = false;
          reasons.push(`${genreId}: blind A/B win rate ${(result.winRate * 100).toFixed(0)}% below 60% gate.`);
        }
      }
    }
  }

  return {
    automatedTechnicalPassed,
    humanReviewCompleted,
    humanTargetsPassed,
    overallReleaseReady: automatedTechnicalPassed && humanReviewCompleted && humanTargetsPassed,
    reasons,
  };
}
