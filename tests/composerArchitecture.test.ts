import assert from 'node:assert/strict';
import {
  BENCHMARK_PROFILES,
  COMPOSER_ID,
  COMPOSER_VERSION,
  COMPOSITION_SCHEMA_VERSION,
  PPQ,
  compilePlanToStudioPatch,
  compileSectionToPatterns,
  createMusicalContext,
  createSeedStreams,
  getCompositionProfile,
  listCompositionGenreIds,
  midiToHz,
  midiToName,
  quantizeToScale,
  scalePitchMidi,
  ticksPerBar,
  ticksPerStep,
  validateCompositionPlan,
} from '../src/composer';
import type { CompositionPlan } from '../src/composer';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import {
  createSchemataProject,
  parseSchemataProject,
  serializeSchemataProject,
} from '../src/utils/schemataProject';
import { validateStudioPatch } from '../src/utils/validateStudioPatch';

// 1. Deterministic seed streams & stream isolation
const a = createSeedStreams('SS-4F8A-2C91');
const b = createSeedStreams('SS-4F8A-2C91');
// Consume 100 values from melody stream on `a` only
for (let i = 0; i < 100; i++) a.melody.next();
assert.equal(a.groove.next(), b.groove.next(), 'Consuming melody stream must not alter groove stream.');
assert.equal(a.harmony.next(), b.harmony.next(), 'Consuming melody stream must not alter harmony stream.');
assert.equal(a.bass.next(), b.bass.next(), 'Consuming melody stream must not alter bass stream.');
assert.equal(a.arrangement.next(), b.arrangement.next(), 'Consuming melody stream must not alter arrangement stream.');
assert.equal(a.fills.next(), b.fills.next(), 'Consuming melody stream must not alter fills stream.');

// 2. Benchmark & derived genre grammar profiles
const allGenres = listCompositionGenreIds();
assert.equal(allGenres.length, 35, 'All 35 genre identities must remain accessible.');
for (const benchmarkId of ['hip-hop', 'ukg', 'house', 'dnb', 'psytrance']) {
  assert.ok(BENCHMARK_PROFILES[benchmarkId], `Benchmark profile ${benchmarkId} must exist.`);
}
for (const genreId of allGenres) {
  const profile = getCompositionProfile(genreId);
  assert.equal(profile.genreId, genreId);
  assert.ok(profile.bpmRange[0] <= profile.bpmRange[1]);
  assert.ok(profile.bass.register[0] < profile.bass.register[1]);
}

// 3. Musical context determinism + BPM/kit lock constraints
const ukgProfile = getCompositionProfile('ukg');
const ctxA = createMusicalContext(ukgProfile, 'SS-4F8A-2C91');
const ctxB = createMusicalContext(ukgProfile, 'SS-4F8A-2C91');
assert.deepEqual(ctxA, ctxB, 'Same seed + profile must produce identical musical context.');
assert.equal(ctxA.ppq, 96);
assert.equal(ticksPerBar(ctxA.meter), 384);
assert.equal(ticksPerStep(), 24);
assert.equal(Math.round(midiToHz(69)), 440);
assert.equal(midiToName(60), 'C4');

const ctxLocked = createMusicalContext(ukgProfile, 'SS-DIFF-9999', {
  bpmLocked: true,
  lockedBpm: 133,
  kitLocked: true,
  lockedKit: '707',
});
assert.equal(ctxLocked.bpm, 133, 'BPM lock must preserve tempo.');
assert.equal(ctxLocked.kit, '707', 'Kit lock must preserve drum kit.');
assert.equal(ctxLocked.genreId, 'ukg', 'Genre identity must remain intact.');

// 4. Construct a valid section-clip CompositionPlan with motif development
const step = ticksPerStep();
const root = scalePitchMidi(ctxA.key, 0, -1); // Bass register
const leadRoot = scalePitchMidi(ctxA.key, 0, 1); // Lead register
const samplePlan: CompositionPlan = {
  schemaVersion: COMPOSITION_SCHEMA_VERSION,
  ppq: PPQ,
  generator: {
    id: COMPOSER_ID,
    version: COMPOSER_VERSION,
    seed: ctxA.seed,
    genreId: ctxA.genreId,
  },
  context: {
    bpm: ctxA.bpm,
    swing: ctxA.swing,
    kit: ctxA.kit,
    meter: ctxA.meter,
    key: ctxA.key,
  },
  harmony: [
    {
      id: 'ch-1',
      startTick: 0,
      durationTicks: ticksPerBar(ctxA.meter) * 2,
      symbol: 'i7',
      rootMidi: ctxA.key.tonicMidi,
      quality: 'min7',
      inversion: 0,
      voicing: [ctxA.key.tonicMidi, ctxA.key.tonicMidi + 3, ctxA.key.tonicMidi + 7, ctxA.key.tonicMidi + 10],
    },
  ],
  motifs: [
    {
      id: 'motif-a',
      role: 'lead',
      phraseBars: 2,
      events: [
        { startTick: 0, durationTicks: step * 2, pitchMidi: leadRoot, velocity: 0.85 },
        { startTick: step * 6, durationTicks: step * 2, pitchMidi: quantizeToScale(leadRoot + 3, ctxA.key), velocity: 0.78 },
      ],
      developmentRules: [{ transposeSemitones: 12 }],
    },
  ],
  parts: [
    {
      id: 'part-drums',
      role: 'drums',
      name: 'Drums',
      channel: 'sub',
      register: [24, 60],
      clips: [
        {
          id: 'drums-intro',
          partId: 'part-drums',
          name: 'Intro Drums',
          lengthBars: 2,
          events: [
            { startTick: 0, durationTicks: step, pitchMidi: 36, velocity: 0.9, channel: 'sub' },
            { startTick: step * 8, durationTicks: step, pitchMidi: 42, velocity: 0.7, channel: 'tone' },
          ],
        },
        {
          id: 'drums-drop',
          partId: 'part-drums',
          name: 'Drop Drums',
          lengthBars: 2,
          events: [
            { startTick: 0, durationTicks: step, pitchMidi: 36, velocity: 0.98, channel: 'sub' },
            { startTick: step * 4, durationTicks: step, pitchMidi: 38, velocity: 0.9, channel: 'click' },
            { startTick: step * 10, durationTicks: step, pitchMidi: 36, velocity: 0.92, channel: 'sub' },
            { startTick: step * 12, durationTicks: step, pitchMidi: 38, velocity: 0.9, channel: 'click' },
          ],
        },
      ],
    },
    {
      id: 'part-bass',
      role: 'bass',
      name: 'Bass',
      channel: 'byte',
      register: [30, 52],
      clips: [
        {
          id: 'bass-drop',
          partId: 'part-bass',
          name: 'Drop Bass',
          lengthBars: 2,
          events: [
            { startTick: 0, durationTicks: step * 3, pitchMidi: root, velocity: 0.92, articulation: 'accent' },
            { startTick: step * 10, durationTicks: step * 2, pitchMidi: scalePitchMidi(ctxA.key, 3, -1), velocity: 0.84 },
          ],
        },
      ],
    },
    {
      id: 'part-lead',
      role: 'lead',
      name: 'Lead',
      channel: 'lead',
      register: [58, 84],
      clips: [
        {
          id: 'lead-motif',
          partId: 'part-lead',
          name: 'Motif A',
          lengthBars: 2,
          motifId: 'motif-a',
          events: [
            { startTick: 0, durationTicks: step * 2, pitchMidi: leadRoot, velocity: 0.82 },
          ],
        },
        {
          id: 'lead-developed',
          partId: 'part-lead',
          name: 'Motif A +Oct',
          lengthBars: 2,
          motifId: 'motif-a',
          development: { transposeSemitones: 12 },
          events: [
            { startTick: 0, durationTicks: step * 2, pitchMidi: leadRoot + 12, velocity: 0.88 },
          ],
        },
      ],
    },
  ],
  sections: [
    {
      id: 'sec-intro',
      name: 'Intro',
      startBar: 0,
      lengthBars: 4,
      energy: 0.35,
      activePartIds: ['part-drums'],
      clipRefs: { 'part-drums': 'drums-intro' },
      transitionOut: { type: 'fill', lengthBars: 1, intensity: 0.6 },
    },
    {
      id: 'sec-drop',
      name: 'Drop',
      startBar: 4,
      lengthBars: 8,
      energy: 1.0,
      activePartIds: ['part-drums', 'part-bass', 'part-lead'],
      clipRefs: { 'part-drums': 'drums-drop', 'part-bass': 'bass-drop', 'part-lead': 'lead-motif' },
    },
    {
      id: 'sec-drop2',
      name: 'Drop 2',
      startBar: 12,
      lengthBars: 8,
      energy: 1.0,
      activePartIds: ['part-drums', 'part-bass', 'part-lead'],
      clipRefs: { 'part-drums': 'drums-drop', 'part-bass': 'bass-drop', 'part-lead': 'lead-developed' },
    },
  ],
};

// 5. Validation succeeds cleanly with zero errors/warnings
const validReport = validateCompositionPlan(samplePlan);
assert.equal(validReport.valid, true, `Expected valid plan, got: ${JSON.stringify(validReport.errors)}`);
assert.equal(validReport.warnings.length, 0, `Expected 0 warnings, got: ${JSON.stringify(validReport.warnings)}`);

// 6. Compiler translates section clips cleanly to 10-channel StudioPatch
const introCompiled = compileSectionToPatterns(samplePlan, 'sec-intro', 32);
const dropCompiled = compileSectionToPatterns(samplePlan, 'sec-drop', 32);
assert.equal(introCompiled.patterns.click.filter((s) => s.active).length, 0, 'Intro has no snare.');
assert.equal(dropCompiled.patterns.click.filter((s) => s.active).length, 2, 'Drop has snares compiled from clip.');
assert.equal(dropCompiled.patterns.byte.filter((s) => s.active).length, 2, 'Drop has bass compiled.');
assert.equal(dropCompiled.patterns.lead.filter((s) => s.active).length, 1, 'Drop has lead motif compiled.');

const compiledPatch = compilePlanToStudioPatch(samplePlan, clonePatch(BUILTIN_PRESETS[0]), 'sec-drop');
validateStudioPatch(compiledPatch, 'compiled patch');
assert.equal(compiledPatch.bpm, samplePlan.context.bpm);
assert.equal(compiledPatch.arrangement?.length, 3);

// 7. .schemata v4 round-trips CompositionPlan and editor timeline intact
const proj = createSchemataProject({
  patch: compiledPatch,
  customPresets: [],
  bpmLocked: false,
  trackSettings: { gain: 1, sensitivity: 1, loopEnabled: true, bpmMultiplier: 1 },
});
const parsed = parseSchemataProject(serializeSchemataProject(proj));
assert.equal(parsed.version, 4);
assert.deepEqual(parsed.project.patch.compositionPlan, samplePlan);

// 8. Validation catches broken timelines, empty sections, missing parts, register overlap & out-of-range notes
const brokenTimeline = structuredClone(samplePlan);
brokenTimeline.sections[1].startBar = 99;
assert.equal(validateCompositionPlan(brokenTimeline).valid, false);

const emptySection = structuredClone(samplePlan);
emptySection.sections[0].activePartIds = [];
emptySection.sections[0].clipRefs = {};
assert.ok(validateCompositionPlan(emptySection).warnings.some((w) => w.code === 'EMPTY_SECTION'));

const overlappingRegister = structuredClone(samplePlan);
overlappingRegister.parts[1].register = [30, 66]; // Bass overlaps lead [58, 84]
assert.ok(validateCompositionPlan(overlappingRegister).warnings.some((w) => w.code === 'REGISTER_OVERLAP'));

const missingBass = structuredClone(samplePlan);
missingBass.parts = missingBass.parts.filter((p) => p.role !== 'bass');
missingBass.sections.forEach((s) => {
  s.activePartIds = s.activePartIds.filter((id) => id !== 'part-bass');
  delete s.clipRefs['part-bass'];
});
assert.ok(validateCompositionPlan(missingBass).warnings.some((w) => w.code === 'MISSING_BASS'));

const badNote = structuredClone(samplePlan);
badNote.parts[0].clips[0].events[0].pitchMidi = 200;
assert.equal(validateCompositionPlan(badNote).valid, false);

const outOfScale = structuredClone(samplePlan);
outOfScale.parts[2].clips[0].events[0].pitchMidi = ctxA.key.tonicMidi + 13; // Check warning on non-scale pitch
const scaleWarn = validateCompositionPlan(outOfScale).warnings.some((w) => w.code === 'OUT_OF_SCALE_NOTES');
assert.ok(scaleWarn || ctxA.key.scale === 'phrygian', 'Non-scale note triggers warning unless in phrygian.');

process.stdout.write('Composer architecture acceptance tests passed.\n');
