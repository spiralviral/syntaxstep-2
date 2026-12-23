import type { FullSongBundle } from '../composer/arrangement';
import { validateArrangementPlan } from '../composer/arrangement/validate';
import { validateGrooveBlueprint } from '../composer/groove/validate';
import { getCompositionProfile } from '../composer/profiles';
import { validatePitchedComposition } from '../composer/pitchedValidate';
import type { MusicalDiagnosticWarning, MusicalDiagnosticsReport } from './types';

/**
 * Produces structural diagnostic warnings across rhythm, harmony, motif, and
 * arrangement without pretending to compute an automated artistic score.
 */
export function analyzeMusicalDiagnostics(song: FullSongBundle): MusicalDiagnosticsReport {
  const { composition, arrangement } = song;
  const compProfile = getCompositionProfile(arrangement.genreId);
  const warnings: MusicalDiagnosticWarning[] = [];

  const grooveReport = validateGrooveBlueprint(composition.groove);
  const pitchedReport = validatePitchedComposition({
    harmony: composition.harmony,
    bassNotes: composition.bassNotes,
    melodyNotes: composition.melodyNotes,
    arpNotes: composition.arpNotes,
    motif: composition.motif,
    routing: composition.routing,
    bassRegister: compProfile.bass.register,
    melodyRegister: compProfile.melody.register,
    arpRegister: [57, 84],
  });
  const arrReport = validateArrangementPlan(arrangement);

  for (const err of grooveReport.errors) {
    warnings.push({ category: 'rhythm', code: err.code, message: err.message });
  }
  for (const err of pitchedReport.errors) {
    const cat = err.code.includes('MOTIF') || err.code.includes('MELODY') ? 'motif' : 'harmony';
    warnings.push({ category: cat, code: err.code, message: err.message });
  }
  for (const err of arrReport.errors) {
    warnings.push({ category: 'arrangement', code: err.code, message: err.message });
  }
  for (const warn of arrReport.warnings) {
    warnings.push({ category: 'arrangement', code: warn.code, message: warn.message });
  }

  // Flag high repetition purely as an informational diagnostic (never penalized blindly)
  const uniqueBarRatio = Number(
    (grooveReport.stats.uniqueBarSignatures / Math.max(1, grooveReport.stats.bars)).toFixed(3)
  );
  if (grooveReport.stats.bars >= 4 && uniqueBarRatio < 0.25) {
    warnings.push({
      category: 'rhythm',
      code: 'HIGH_LOOP_REPETITION',
      message: `Only ${grooveReport.stats.uniqueBarSignatures}/${grooveReport.stats.bars} unique drum bar signatures (verify intentional for genre).`,
    });
  }

  return {
    genreId: arrangement.genreId,
    seed: arrangement.seed,
    warnings,
    metrics: {
      kickPerBar: grooveReport.stats.kickPerBar,
      snarePerBar: grooveReport.stats.snarePerBar,
      uniqueBarRatio,
      outOfScaleNotes: pitchedReport.stats.outOfScaleNotes,
      avgVoiceLeadingCost: pitchedReport.stats.avgVoiceLeadingCost,
      bassChordToneRatio: pitchedReport.stats.bassChordToneRatio,
      arpChordToneRatio: pitchedReport.stats.arpChordToneRatio,
      motifNotes: composition.motif.notes.length,
      sectionCount: arrReport.stats.sectionCount,
      energyRange: arrReport.stats.energyRange,
      secondPeakDeveloped: arrReport.stats.secondPeakDeveloped,
    },
  };
}
