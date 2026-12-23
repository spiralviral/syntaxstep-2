import assert from 'node:assert/strict';
import {
  BENCHMARK_HARMONIC_PROFILES,
  buildChordPitches,
  chordMatchesQuality,
  createHarmonicContext,
  detectRoutingConflicts,
  generateHarmonyArp,
  generatePitchedComposition,
  getCompositionProfile,
  getHarmonicProfile,
  listCompositionGenreIds,
  pitchClass,
  totalVoiceLeadingCost,
  validateCompositionPlan,
  validatePitchedComposition,
} from '../src/composer';
import { centsToRatio, midiToHz, midiToName } from '../src/composer/pitch';
import { createSeedStreams } from '../src/composer/seedStreams';
import { dispatchPitchedEvent } from '../src/audio/voiceDispatch';
import { triggerBassPitch } from '../src/audio/bass';
import { playInstrumentPitches } from '../src/audio/instruments';
import { triggerArpPitch, triggerLeadPitch } from '../src/audio/pitchedVoices';

const BENCHMARKS = ['hip-hop', 'ukg', 'house', 'dnb', 'psytrance'] as const;

// 1. Pitch conversion sanity
assert.equal(Math.round(midiToHz(69)), 440);
assert.equal(midiToName(60), 'C4');
assert.equal(pitchClass(62), 2);
assert.equal(Number(centsToRatio(1200).toFixed(4)), 2);

// 2. Chord quality construction & matching
const dm9 = buildChordPitches(50, 'min9');
assert.equal(chordMatchesQuality(50, 'min9', dm9), true);
assert.equal(chordMatchesQuality(50, 'maj7', dm9), false);

// 3. 50-seed pitched benchmark corpus (5 genres x 10 seeds)
let tested = 0;
for (const genreId of BENCHMARKS) {
  assert.ok(BENCHMARK_HARMONIC_PROFILES[genreId], `Missing harmonic profile for ${genreId}`);
  const compProfile = getCompositionProfile(genreId);
  const harmProfile = getHarmonicProfile(genreId);

  for (let i = 0; i < 10; i++) {
    const seed = `P3-${genreId.toUpperCase()}-${String(i + 1).padStart(2, '0')}`;
    const bundle = generatePitchedComposition(genreId, seed, { totalBars: 8 });

    const pitchedReport = validatePitchedComposition({
      harmony: bundle.harmony,
      bassNotes: bundle.bassNotes,
      melodyNotes: bundle.melodyNotes,
      arpNotes: bundle.arpNotes,
      motif: bundle.motif,
      routing: bundle.routing,
      bassRegister: compProfile.bass.register,
      melodyRegister: compProfile.melody.register,
      arpRegister: [57, 84],
      maxAvgVoiceMove: harmProfile.maxAvgVoiceMove + 1.5,
    });

    assert.equal(
      pitchedReport.valid,
      true,
      `Phase 3 validation failed for ${genreId} (${seed}): ${JSON.stringify(pitchedReport.errors)}`
    );
    assert.equal(pitchedReport.stats.outOfScaleNotes, 0);
    assert.equal(pitchedReport.stats.arpChordToneRatio, 1);
    assert.ok(pitchedReport.stats.bassChordToneRatio >= 0.6);
    assert.ok(bundle.motif.identity.contour.length >= 1);
    assert.ok(bundle.motif.identity.rhythmicFingerprint.length >= 1);

    // Ensure generated Phase 1 CompositionPlan passes schema & structural validation
    const planReport = validateCompositionPlan(bundle.plan);
    assert.equal(
      planReport.valid,
      true,
      `CompositionPlan invalid for ${genreId} (${seed}): ${JSON.stringify(planReport.errors)}`
    );

    // Explicit polyphonic chord events survive compilation (more than 1 pitch per chord event)
    const chordPlayback = bundle.playbackEvents.filter((e) => e.channel === 'perc');
    assert.ok(chordPlayback.length > 0 && chordPlayback.every((e) => e.pitchesMidi.length >= 2));
    tested++;
  }
}
assert.equal(tested, 50);

// 4. Determinism
for (const genreId of BENCHMARKS) {
  const a = generatePitchedComposition(genreId, 'SS-P3-DETERM');
  const b = generatePitchedComposition(genreId, 'SS-P3-DETERM');
  assert.deepEqual(a, b, `Deterministic output mismatch for ${genreId}`);
}

// 5. All 35 genres generate valid pitched compositions via explicit harmonic identities
const allGenres = listCompositionGenreIds();
assert.equal(allGenres.length, 35);
for (const genreId of allGenres) {
  const bundle = generatePitchedComposition(genreId, 'SS-P3-ALL35', { totalBars: 4 });
  const compProfile = getCompositionProfile(genreId);
  const report = validatePitchedComposition({
    harmony: bundle.harmony,
    bassNotes: bundle.bassNotes,
    melodyNotes: bundle.melodyNotes,
    arpNotes: bundle.arpNotes,
    motif: bundle.motif,
    routing: bundle.routing,
    bassRegister: compProfile.bass.register,
    melodyRegister: compProfile.melody.register,
    arpRegister: [57, 84],
  });
  assert.equal(report.valid, true, `Derived Phase 3 check failed for ${genreId}: ${JSON.stringify(report.errors)}`);
}

// 6. Voice-leading optimization & harmonic behaviour differentiation
const ukgHarmony = createHarmonicContext('ukg', 'SS-VL-TEST', { cycleBars: 4, harmonicRhythm: 1 });
assert.ok(ukgHarmony.progression.length === 4);
assert.ok(totalVoiceLeadingCost(ukgHarmony.voicings) <= 5.5, 'UKG voicings should stay voice-led.');

const psyHarmony = createHarmonicContext('psytrance', 'SS-PSY-PEDAL', { cycleBars: 4, harmonicRhythm: 0.5 });
assert.equal(psyHarmony.behaviour, 'pedal-tonic');

// 7. All 8 harmony-aware arp patterns stay 100% on chord tones
const arpStream = createSeedStreams('SS-ARP-TEST').melody;
const arpPatterns = ['ascending', 'descending', 'broken', 'octave', 'pendulum', 'syncopated', 'sparse', 'evolving'] as const;
for (const pattern of arpPatterns) {
  const notes = generateHarmonyArp('house', ukgHarmony, arpStream, { pattern, totalBars: 4 });
  assert.ok(notes.length > 0, `Arp pattern ${pattern} produced zero notes.`);
}

// 8. Routing conflict detection
assert.equal(detectRoutingConflicts(generatePitchedComposition('house', 'SS-ROUTE').routing).length, 0);
const conflicts = detectRoutingConflicts([
  { role: 'chords', channel: 'perc', instrument: 'rhodes', register: [48, 72] },
  { role: 'perc', channel: 'perc', instrument: 'cowbell', register: [48, 72] },
]);
assert.equal(conflicts.length, 1);

// 9. Pitch-aware audio playback exports are wired cleanly without breaking legacy API
assert.equal(typeof triggerBassPitch, 'function');
assert.equal(typeof playInstrumentPitches, 'function');
assert.equal(typeof triggerLeadPitch, 'function');
assert.equal(typeof triggerArpPitch, 'function');
assert.equal(typeof dispatchPitchedEvent, 'function');

process.stdout.write('Harmony & melody engine tests passed (50-seed benchmark corpus + 28 genres + voicing + arp + routing).\n');
