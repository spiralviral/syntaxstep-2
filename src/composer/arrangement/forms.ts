import type { SeededRNG } from '../../utils/prng';
import { getCompositionProfile } from '../profiles';
import type { CompositionLengthMode, SectionRole } from './types';

export interface FormSlot {
  role: SectionRole;
  name: string;
  bars: number;
}

export const MAX_ARRANGEMENT_BARS = 128;

const BENCHMARK_FORMS: Record<string, FormSlot[][]> = {
  'hip-hop': [
    [
      { role: 'introduction', name: 'Intro', bars: 4 },
      { role: 'verse', name: 'Verse 1', bars: 8 },
      { role: 'hook', name: 'Hook', bars: 4 },
      { role: 'verse', name: 'Verse 2', bars: 8 },
      { role: 'hook', name: 'Hook 2', bars: 4 },
      { role: 'breakdown', name: 'Bridge', bars: 4 },
      { role: 'climax', name: 'Final Hook', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 4 },
    ],
    [
      { role: 'introduction', name: 'Intro', bars: 2 },
      { role: 'verse', name: 'Verse 1', bars: 8 },
      { role: 'hook', name: 'Hook', bars: 4 },
      { role: 'breakdown', name: 'Cut', bars: 4 },
      { role: 'variation', name: 'Verse 2', bars: 8 },
      { role: 'climax', name: 'Final Hook', bars: 4 },
      { role: 'outro', name: 'Outro', bars: 4 },
    ],
  ],
  ukg: [
    [
      { role: 'introduction', name: 'DJ Intro', bars: 8 },
      { role: 'establishment', name: 'Groove', bars: 8 },
      { role: 'hook', name: 'Main Hook', bars: 8 },
      { role: 'breakdown', name: 'Break', bars: 4 },
      { role: 'lift', name: 'Rebuild', bars: 4 },
      { role: 'climax', name: 'Hook 2', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 4 },
    ],
    [
      { role: 'introduction', name: 'Intro', bars: 4 },
      { role: 'establishment', name: 'Shuffle', bars: 8 },
      { role: 'lift', name: 'Build', bars: 4 },
      { role: 'hook', name: 'Drop', bars: 8 },
      { role: 'breakdown', name: 'Break', bars: 4 },
      { role: 'climax', name: 'Drop 2', bars: 8 },
      { role: 'outro', name: 'DJ Outro', bars: 4 },
    ],
  ],
  house: [
    [
      { role: 'introduction', name: 'DJ Intro', bars: 8 },
      { role: 'establishment', name: 'Groove', bars: 8 },
      { role: 'variation', name: 'Layering', bars: 8 },
      { role: 'hook', name: 'Main Peak', bars: 8 },
      { role: 'breakdown', name: 'Breakdown', bars: 8 },
      { role: 'lift', name: 'Rebuild', bars: 4 },
      { role: 'climax', name: 'Peak 2', bars: 8 },
      { role: 'outro', name: 'DJ Outro', bars: 8 },
    ],
    [
      { role: 'introduction', name: 'Intro', bars: 8 },
      { role: 'establishment', name: 'Pulse', bars: 8 },
      { role: 'hook', name: 'Peak', bars: 8 },
      { role: 'breakdown', name: 'Break', bars: 4 },
      { role: 'lift', name: 'Lift', bars: 4 },
      { role: 'climax', name: 'Peak 2', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 8 },
    ],
  ],
  dnb: [
    [
      { role: 'introduction', name: 'Intro', bars: 8 },
      { role: 'lift', name: 'Build', bars: 4 },
      { role: 'hook', name: 'Drop 1', bars: 8 },
      { role: 'breakdown', name: 'Switch Break', bars: 4 },
      { role: 'climax', name: 'Drop 2', bars: 8 },
      { role: 'variation', name: 'Variation', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 4 },
    ],
    [
      { role: 'introduction', name: 'Intro', bars: 8 },
      { role: 'lift', name: 'Tension', bars: 8 },
      { role: 'hook', name: 'Drop 1', bars: 8 },
      { role: 'breakdown', name: 'Half-Time', bars: 8 },
      { role: 'climax', name: 'Drop 2', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 4 },
    ],
  ],
  psytrance: [
    [
      { role: 'introduction', name: 'Intro', bars: 8 },
      { role: 'lift', name: 'Gradual Build', bars: 8 },
      { role: 'establishment', name: 'Main Groove', bars: 8 },
      { role: 'variation', name: 'Layering', bars: 8 },
      { role: 'breakdown', name: 'Breakdown', bars: 8 },
      { role: 'lift', name: 'Tension Build', bars: 4 },
      { role: 'climax', name: 'Peak', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 8 },
    ],
    [
      { role: 'introduction', name: 'Atmosphere', bars: 8 },
      { role: 'lift', name: 'Build', bars: 8 },
      { role: 'hook', name: 'Drive 1', bars: 8 },
      { role: 'breakdown', name: 'Break', bars: 4 },
      { role: 'lift', name: 'Lift', bars: 4 },
      { role: 'climax', name: 'Drive 2', bars: 8 },
      { role: 'outro', name: 'Outro', bars: 8 },
    ],
  ],
};

function scaleBarsForMode(slots: FormSlot[], lengthMode: CompositionLengthMode): FormSlot[] {
  const scale = lengthMode === 'short' ? 0.5 : lengthMode === 'extended' ? 1.5 : 1;
  const scaled = slots.map((slot) => {
    const raw = Math.max(2, Math.round((slot.bars * scale) / 2) * 2);
    return { ...slot, bars: raw };
  });

  // Enforce hard 128-bar upper ceiling while preserving even phrase boundaries
  let total = scaled.reduce((sum, s) => sum + s.bars, 0);
  while (total > MAX_ARRANGEMENT_BARS) {
    const longest = scaled.reduce((best, cur) => (cur.bars > best.bars ? cur : best), scaled[0]);
    if (longest.bars <= 4) break;
    longest.bars -= 2;
    total -= 2;
  }

  return scaled;
}

/**
 * Selects a genre-aware song form template with bar lengths scaled cleanly
 * for short, standard, or extended compositions (always <= 128 bars).
 */
export function selectArrangementForm(
  genreId: string,
  rng: SeededRNG,
  lengthMode: CompositionLengthMode = 'standard'
): FormSlot[] {
  const direct = BENCHMARK_FORMS[genreId];
  if (direct) {
    return scaleBarsForMode(rng.pick(direct), lengthMode);
  }

  const comp = getCompositionProfile(genreId);
  const familyKey =
    comp.rhythm.backbeat === 'four-on-floor'
      ? comp.bpmRange[0] >= 136
        ? 'psytrance'
        : 'house'
      : comp.rhythm.backbeat === 'broken' || comp.bpmRange[0] >= 155
      ? 'dnb'
      : comp.rhythm.backbeat === 'syncopated'
      ? 'ukg'
      : 'hip-hop';

  return scaleBarsForMode(rng.pick(BENCHMARK_FORMS[familyKey]), lengthMode);
}

/** Returns acceptable total-bar bounds for a given length mode. */
export function lengthBoundsForMode(mode: CompositionLengthMode): [number, number] {
  if (mode === 'short') return [12, 48];
  if (mode === 'extended') return [48, MAX_ARRANGEMENT_BARS];
  return [24, 96];
}
