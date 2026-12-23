import type { AudioQualityReport, ComparisonReport, GenreScoreSummary, ReleaseGateReport } from './types';

/**
 * Evaluates automated technical gates independently from human listening targets.
 * A release is never marked `overallReleaseReady` until human review confirms
 * the musical thresholds.
 */
export function evaluateReleaseGates(input: {
  audioReports: AudioQualityReport[];
  scoreSummaries?: Record<string, GenreScoreSummary>;
  comparison?: ComparisonReport;
  expectedGenres?: string[];
}): ReleaseGateReport {
  const reasons: string[] = [];
  const audioFailures = input.audioReports.filter((r) => !r.passed).length;
  const automatedTechnicalPassed = input.audioReports.length > 0 && audioFailures === 0;
  if (!automatedTechnicalPassed) {
    reasons.push(
      input.audioReports.length === 0
        ? 'No audio quality reports provided.'
        : `${audioFailures} rendered track(s) failed technical audio gates.`
    );
  }

  const summaries = input.scoreSummaries;
  const humanReviewCompleted = Boolean(summaries && Object.keys(summaries).length > 0);
  let humanTargetsPassed = false;

  if (!humanReviewCompleted) {
    reasons.push('Human blind listening evaluation has not been completed.');
  } else {
    humanTargetsPassed = true;
    for (const summary of Object.values(summaries!)) {
      if (summary.seedsAtOrAbove3_5 < 16) {
        humanTargetsPassed = false;
        reasons.push(`${summary.genreId}: ${summary.seedsAtOrAbove3_5}/20 seeds >= 3.5 (target 16).`);
      }
      if (
        summary.medians.groove < 4 ||
        summary.medians.harmony < 4 ||
        summary.medians.melody < 4 ||
        summary.medians.genreIdentity < 4
      ) {
        humanTargetsPassed = false;
        reasons.push(`${summary.genreId}: one or more core median scores below 4.0.`);
      }
    }
    if (input.comparison) {
      for (const [genreId, g] of Object.entries(input.comparison.byGenre)) {
        if (!g.meets60PctGate) {
          humanTargetsPassed = false;
          reasons.push(`${genreId}: blind A/B win rate ${(g.winRate * 100).toFixed(0)}% below 60% gate.`);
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
