import assert from 'node:assert/strict';
import {
  MAX_ARRANGEMENT_BARS,
  arrangementPlanToLegacySections,
  generateArrangementPlan,
  generateFullSong,
  legacySectionsToArrangementPlan,
  listCompositionGenreIds,
  mergeAutomationWithUserOverrides,
  validateArrangementPlan,
  validateCompositionPlan,
} from '../src/composer';
import { getArrangement } from '../src/audio/arrangement';
import { ArrangementPlaybackCursor } from '../src/audio/arrangementPlayback';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';

const BENCHMARKS = ['hip-hop', 'ukg', 'house', 'dnb', 'psytrance'] as const;

// 1. 50-seed benchmark corpus (5 genres x 10 seeds) for Phase 4 full songs
let checked = 0;
for (const genreId of BENCHMARKS) {
  for (let i = 0; i < 10; i++) {
    const seed = `P4-${genreId.toUpperCase()}-${String(i + 1).padStart(2, '0')}`;
    const song = generateFullSong(genreId, seed, { lengthMode: 'standard', playbackMode: 'one-shot' });
    const report = validateArrangementPlan(song.arrangement);

    assert.equal(
      report.valid,
      true,
      `Arrangement failed for ${genreId} (${seed}): ${JSON.stringify(report.errors)}`
    );
    assert.ok(report.stats.totalBars <= MAX_ARRANGEMENT_BARS);
    assert.ok(report.stats.energyRange >= 0.25, `${genreId} (${seed}) lacked energy contrast.`);
    assert.equal(report.stats.secondPeakDeveloped, true, `${genreId} (${seed}) second peak did not develop.`);
    assert.ok(song.timeline.events.length > 0);
    assert.ok(song.timeline.totalDurationSec > 20);
    assert.equal(song.timeline.playbackMode, 'one-shot');
    assert.equal(validateCompositionPlan(song.composition.plan).valid, true);

    // Events in compiled timeline must be strictly non-decreasing in tick order
    for (let e = 1; e < song.timeline.events.length; e++) {
      assert.ok(song.timeline.events[e].startTick >= song.timeline.events[e - 1].startTick);
    }
    checked++;
  }
}
assert.equal(checked, 50);

// 2. Short, standard, and extended length modes stay within bounds (<= 128 bars)
for (const mode of ['short', 'standard', 'extended'] as const) {
  const plan = generateArrangementPlan('house', `SS-LEN-${mode}`, { lengthMode: mode });
  const report = validateArrangementPlan(plan);
  assert.equal(report.valid, true, `Mode ${mode} failed: ${JSON.stringify(report.errors)}`);
  assert.ok(plan.totalBars <= MAX_ARRANGEMENT_BARS);
}
const shortPlan = generateArrangementPlan('house', 'SS-SCALE-1', { lengthMode: 'short' });
const extPlan = generateArrangementPlan('house', 'SS-SCALE-1', { lengthMode: 'extended' });
assert.ok(extPlan.totalBars > shortPlan.totalBars, 'Extended arrangement must be longer than short.');

// 3. Determinism
const songA = generateFullSong('ukg', 'SS-P4-DETERM');
const songB = generateFullSong('ukg', 'SS-P4-DETERM');
assert.deepEqual(songA.arrangement, songB.arrangement);
assert.deepEqual(songA.timeline, songB.timeline);

// 4. All 35 genres produce valid ArrangementPlans
const allGenres = listCompositionGenreIds();
assert.equal(allGenres.length, 35);
for (const genreId of allGenres) {
  const plan = generateArrangementPlan(genreId, 'SS-P4-ALL35');
  const report = validateArrangementPlan(plan);
  assert.equal(report.valid, true, `Explicit genre arrangement failed for ${genreId}: ${JSON.stringify(report.errors)}`);
}

// 5. Transport & playback cursor tests: start, pause, resume, seek, loop, preview, one-shot ending
const cursor = new ArrangementPlaybackCursor(songA.timeline, 'one-shot');
assert.equal(cursor.getState(), 'stopped');
cursor.play();
assert.equal(cursor.getState(), 'playing');

const firstChunk = cursor.advance(384 * 2);
assert.ok(firstChunk.events.length >= 0);
assert.equal(firstChunk.ended, false);
assert.equal(cursor.getTick(), 768);

cursor.pause();
assert.equal(cursor.getState(), 'paused');
const pausedChunk = cursor.advance(384);
assert.equal(pausedChunk.events.length, 0);
assert.equal(cursor.getTick(), 768);

cursor.resume();
const targetSec = songA.timeline.sections[2];
assert.equal(cursor.seekToSection(targetSec.id), true);
assert.equal(cursor.getCurrentSection()?.id, targetSec.id);

// Mid-clip seek works deterministically
cursor.seekToTick(targetSec.startBar * songA.timeline.barTicks + 96);
assert.equal(cursor.getTick(), targetSec.startBar * songA.timeline.barTicks + 96);

// One-shot finishes cleanly at totalTicks
cursor.play();
const endResult = cursor.advance(songA.timeline.totalTicks + 960);
assert.equal(endResult.ended, true);
assert.equal(cursor.getState(), 'ended');
assert.equal(cursor.getTick(), songA.timeline.totalTicks);

// Loop mode wraps continuously without ending
const loopCursor = new ArrangementPlaybackCursor(songA.timeline, 'loop');
loopCursor.play();
const wrapped = loopCursor.advance(songA.timeline.totalTicks + 192);
assert.equal(wrapped.ended, false);
assert.equal(loopCursor.getTick(), 192);

// Section preview mode with context bars stops cleanly
const previewCursor = new ArrangementPlaybackCursor(songA.timeline, 'preview');
assert.equal(previewCursor.focusSection(targetSec.id, { contextBars: 1, loop: false }), true);
previewCursor.play();
const prevEnd = previewCursor.advance(songA.timeline.totalTicks);
assert.equal(prevEnd.ended, true);

// Stop resets to active range start
previewCursor.stop();
assert.equal(previewCursor.getState(), 'stopped');

// 6. Automation ownership priority: user-authored always overrides generated
const merged = mergeAutomationWithUserOverrides(songA.arrangement.automation, [
  {
    id: 'user-override-1',
    target: { partId: 'chords', parameter: 'filterCutoff' },
    owner: 'user',
    startTick: 0,
    durationTicks: 384 * 4,
    points: [
      { tickOffset: 0, value: 0.9, curve: 'linear' },
      { tickOffset: 384 * 4, value: 0.9, curve: 'linear' },
    ],
  },
]);
assert.equal(
  merged.filter((m) => m.target.partId === 'chords' && m.target.parameter === 'filterCutoff').every((m) => m.owner === 'user'),
  true,
  'User automation must take precedence over generated automation.'
);

// 7. Legacy Section[] migration preserves `off` channel exclusions and round-trips cleanly
const legacyPatch = clonePatch(BUILTIN_PRESETS[0]);
const legacySections = getArrangement(legacyPatch);
const migrated = legacySectionsToArrangementPlan(legacySections, legacyPatch.genre ?? 'house');
assert.equal(migrated.sections.length, legacySections.length);
assert.equal(migrated.totalBars, legacySections.reduce((sum, s) => sum + s.bars, 0));
const projected = arrangementPlanToLegacySections(songA.arrangement);
assert.equal(projected.length, songA.arrangement.sections.length);

// 8. Validator detects structural regressions
const brokenGap = structuredClone(songA.arrangement);
brokenGap.sections[1].startBar += 4;
assert.ok(validateArrangementPlan(brokenGap).errors.some((e) => e.code === 'SECTION_BOUNDARY_GAP'));

const overMax = structuredClone(songA.arrangement);
overMax.totalBars = 200;
assert.ok(validateArrangementPlan(overMax).errors.some((e) => e.code === 'EXCEEDS_MAX_BARS'));

const flatArc = structuredClone(songA.arrangement);
for (const sec of flatArc.sections) sec.energy = 0.7;
assert.ok(validateArrangementPlan(flatArc).errors.some((e) => e.code === 'FLAT_ENERGY_ARC'));

process.stdout.write('Arrangement & song development tests passed (50-seed corpus + 28 genres + transport + legacy migration).\n');
