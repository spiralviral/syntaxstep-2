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
  assert.ok(plan.sections.length > 0, 'Default genre arrangement should be expanded into planned sections.');

  const compiled = compileCompositionPlan(plan, clonePatch(source));
  assert.equal(compiled.seed, source.seed);
  assert.equal(compiled.generatorVersion, source.generatorVersion);
  assert.equal(compiled.bpm, source.bpm);
  assert.deepEqual(compiled.patterns, source.patterns, 'Plan compilation must preserve every sequencer cell.');
  assert.deepEqual(compiled.intervalRatios, source.intervalRatios);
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

const malformed = createCompositionPlan(GENRE_PRESETS[0]);
malformed.parts.sub.events[0] = {
  ...malformed.parts.sub.events[0],
  startTick: -1,
};
assert.throws(
  () => compileCompositionPlan(malformed, clonePatch(GENRE_PRESETS[0])),
  /Invalid start tick/
);

process.stdout.write('Composition plan mapping and compiler round-trip tests passed.\n');
