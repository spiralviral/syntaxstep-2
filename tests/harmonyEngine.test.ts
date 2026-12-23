import assert from 'node:assert/strict';
import { generateGenrePatch, GENRE_PROFILES } from '../src/data/genrePresets';
import type { HarmonicChordPlan } from '../src/types';

const meta = { id: 'harmony-test', name: 'Harmony Test', subtitle: 'Regression', index: 3 };
function profile(id: string) {
  const found = GENRE_PROFILES.find((item) => item.id === id);
  assert.ok(found, `Missing genre profile ${id}`);
  return found;
}

for (const genre of ['hip-hop', 'ukg', 'house', 'dnb', 'psytrance']) {
  const source = profile(genre);
  const seed = `HARMONY-${genre}-01`;
  const first = generateGenrePatch(source, seed, { ...meta, id: `harmony-${genre}` });
  const repeat = generateGenrePatch(source, seed, { ...meta, id: `harmony-${genre}` });
  assert.deepEqual(first.harmony, repeat.harmony, `${genre} harmony must be deterministic.`);
  assert.equal(first.harmony?.progression.length, first.stepCount / 16);
  assert.ok((first.harmony?.rootFrequencyHz ?? 0) > 0);

  for (let step = 0; step < first.stepCount; step++) {
    const harmony = first.harmony;
    assert.ok(harmony, `${genre} must produce a harmonic plan.`);
    const chord: HarmonicChordPlan = harmony.progression[Math.floor(step / 16)];
    const tones = chord.chordToneRatioIndices;
    const bass = first.patterns.byte[step];
    if (bass.active) {
      assert.ok(tones.includes(bass.ratioIndex), `${genre} bass at ${step} must use a chord tone.`);
      if (step % 16 === 0) assert.equal(bass.ratioIndex, chord.rootRatioIndex);
      if (step % 16 === 8) assert.equal(bass.ratioIndex, tones[2]);
    }
    for (const channel of ['lead', 'arp'] as const) {
      const cell = first.patterns[channel][step];
      if (cell.active && step % 4 === 0) {
        assert.ok(tones.includes(cell.ratioIndex), `${genre} ${channel} beat ${step} must use a chord tone.`);
      }
    }
  }
}

process.stdout.write('Genre-aware harmony and voice-leading tests passed.\n');
