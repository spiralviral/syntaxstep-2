import type { AudioQualityReport, ComparisonReport, GenreScoreSummary, ReleaseGateReport } from './types';

/**
 * Evaluates automated technical gates independently from human listening targets.
 * Human review is complete only when every expected genre has all 20 corpus seeds scored.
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
  const expectedGenres = input.expectedGenres ?? Object.keys(summaries ?? {});
  const expectedSeedsPerGenre = input.expectedSeedsPerGenre ?? 20;
  const missingGenres = expectedGenres.filter((genreId) => !summaries?.[genreId]);
  const incompleteGenres = expectedGenres.filter((genreId) => {
    const summary = summaries?.[genreId];
    return summary && summary.uniqueSeedCount < expectedSeedsPerGenre;
  });
  const humanReviewCompleted = Boolean(
    summaries &&
    expectedGenres.length > 0 &&
    missingGenres.length === 0 &&
    incompleteGenres.length === 0
  );
  let humanTargetsPassed = false;

  if (!humanReviewCompleted) {
    reasons.push('Human listening review is incomplete.');
    for (const genreId of missingGenres) {
      reasons.push(`${genreId}: no listening scores supplied.`);
    }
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
      if (
        summary.medians.groove < 4 ||
        summary.medians.harmony < 4 ||
        summary.medians.melody < 4 ||
        summary.medians.arrangement < 4 ||
        summary.medians.transitions < 4 ||
        summary.medians.soundDesign < 4 ||
        summary.medians.genreIdentity < 4
      ) {
        humanTargetsPassed = false;
        reasons.push(`${genreId}: one or more core median scores below 4.0.`);
      }
    }
    if (input.comparison) {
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
