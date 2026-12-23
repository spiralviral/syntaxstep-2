import assert from 'node:assert/strict';
import { GENRE_PRESETS } from '../src/data/presets';
import { clonePatch } from '../src/data/constants';
import {
  COMPOSITION_PLAN_FORMAT,
  COMPOSITION_PLAN_VERSION,
  COMPOSITION_PPQ,
  TICKS_PER_STEP,
  compileCompositionPlan,
  createCompositionPlan,
} from '../src/composition/plan';
import type { StudioPatch } from '../src/types';

for (const source of [
  GENRE_PRESETS.find((patch) => patch.genre === 'house')!,
  GENRE_PRESETS.find((patch) => patch.genre === 'hip-hop')!,
  GENRE_PRESETS.find((patch) => patch.genre === 'dnb')!,
]) {
  const plan = createCompositionPlan(source);
  assert.equal(plan.format, COMPOSITION_PLAN_FORMAT);
  assert.equal(plan.version, COMPOSITION_PLAN_VERSION);
  assert.equal(plan.ppq, COMPOSITION_PPQ);
  assert.equal(plan.cycleTicks, source.stepCount * TICKS_PER_STEP);
  assert.equal(plan.cycleBars, source.stepCount / 16);
  assert.equal(plan.bpm, source.bpm);
  assert.deepEqual(plan.harmony, source.harmony, 'Harmony must be represented in the composition plan.');
  assert.equal(plan.songBars, plan.sections.reduce((total, section) => total + section.bars, 0));
  assert.equal(plan.songTicks, plan.songBars * 384);
  assert.equal(plan.clips.length, plan.sections.reduce((total, section) => total + section.clipIds.length, 0));
  assert.ok(plan.sections.length > 0, 'Default genre arrangement should be expanded into planned sections.');

  const compiled = compileCompositionPlan(plan, clonePatch(source));
  assert.equal(compiled.seed, source.seed);
  assert.equal(compiled.generatorVersion, source.generatorVersion);
  assert.equal(compiled.bpm, source.bpm);
  assert.deepEqual(compiled.patterns, source.patterns, 'Plan compilation must preserve every sequencer cell.');
  assert.deepEqual(compiled.intervalRatios, source.intervalRatios);
  assert.deepEqual(compiled.harmony, source.harmony, 'Harmony metadata must survive plan compilation.');
  assert.equal(compiled.arrangement, undefined, 'Default arrangement semantics must stay implicit.');
}

const explicit: StudioPatch = {
  ...clonePatch(GENRE_PRESETS[0]),
  arrangement: [
    { name: 'Intro', bars: 2, off: ['sub', 'click'] },
    { name: 'Drop', bars: 4, off: [] },
  ],
};
const explicitPlan = createCompositionPlan(explicit);
assert.deepEqual(explicitPlan.sections.map((section) => section.startBar), [0, 2]);
assert.deepEqual(
  compileCompositionPlan(explicitPlan, clonePatch(explicit)).arrangement,
  explicit.arrangement,
  'Explicit arrangement overrides must survive plan compilation.'
);

const loopOnly: StudioPatch = { ...clonePatch(GENRE_PRESETS[0]), arrangement: [] };
const loopPlan = createCompositionPlan(loopOnly);
assert.deepEqual(loopPlan.sections, []);
assert.deepEqual(compileCompositionPlan(loopPlan, clonePatch(loopOnly)).arrangement, []);
assert.equal(loopPlan.songBars, 0);
assert.equal(loopPlan.songTicks, 0);
assert.deepEqual(loopPlan.clips, []);

const malformed = createCompositionPlan(GENRE_PRESETS[0]);
malformed.parts.sub.events[0] = {
  ...malformed.parts.sub.events[0],
  startTick: -1,
};
assert.throws(
  () => compileCompositionPlan(malformed, clonePatch(GENRE_PRESETS[0])),
  /Invalid start tick/
);

const invalidSection = createCompositionPlan(GENRE_PRESETS[0]);
invalidSection.sections[0].startBar = 1;
assert.throws(
  () => compileCompositionPlan(invalidSection, clonePatch(GENRE_PRESETS[0])),
  /Invalid section position/
);

const invalidRatio = createCompositionPlan(GENRE_PRESETS[0]);
invalidRatio.parts.sub.events[0].pitch.ratio = 999;
assert.throws(
  () => compileCompositionPlan(invalidRatio, clonePatch(GENRE_PRESETS[0])),
  /Pitch ratio does not match/
);

const shortCycleSource = clonePatch(GENRE_PRESETS[0]);
shortCycleSource.stepCount = 16;
if (shortCycleSource.harmony) {
  shortCycleSource.harmony = {
    ...shortCycleSource.harmony,
    progression: shortCycleSource.harmony.progression.slice(0, 1),
  };
}
shortCycleSource.patterns.sub[31] = {
  ...shortCycleSource.patterns.sub[31],
  active: true,
  ratioIndex: 2,
};
const shortCyclePlan = createCompositionPlan(shortCycleSource);
const shortCycleCompiled = compileCompositionPlan(shortCyclePlan, clonePatch(shortCycleSource));
assert.deepEqual(
  shortCycleCompiled.patterns.sub[31],
  shortCycleSource.patterns.sub[31],
  'Compiler must preserve cells outside a one-bar active cycle.'
);

const editedPlan = createCompositionPlan(GENRE_PRESETS[0]);
const firstKick = editedPlan.parts.sub.events[0];
editedPlan.parts.sub.events = editedPlan.parts.sub.events.filter((event) => event.id !== firstKick.id);
const editedPatch = compileCompositionPlan(editedPlan, clonePatch(GENRE_PRESETS[0]));
assert.equal(
  editedPatch.patterns.sub[firstKick.startTick / TICKS_PER_STEP].active,
  false,
  'Removing a plan event must remove it from the compiled patch.'
);

process.stdout.write('Composition plan mapping and compiler round-trip tests passed.\n');
