import assert from 'node:assert/strict';
import { GENRE_PRESETS } from '../src/data/presets';
import { clonePatch } from '../src/data/constants';
import { createCompositionPlan, TICKS_PER_BAR } from '../src/composition/plan';

const house = GENRE_PRESETS.find((patch) => patch.id === 'house-01');
assert.ok(house, 'House benchmark preset must exist.');
const arrangedPatch = clonePatch(house);
arrangedPatch.arrangement = [
  { name: 'Intro', bars: 2, off: ['click'] },
  { name: 'Drop', bars: 4, off: [] },
];
for (let bar = 0; bar < arrangedPatch.stepCount / 16; bar++) {
  const step = bar * 16 + 12;
  arrangedPatch.patterns.click[step] = {
    ...arrangedPatch.patterns.click[step],
    active: true,
    velocity: 0.8,
    ratchet: 1,
    ratioIndex: 0,
  };
}
const plan = createCompositionPlan(arrangedPatch);
const intro = plan.sections.find((section) => section.name === 'Intro');
const drop = plan.sections.find((section) => section.name === 'Drop');
assert.ok(intro && drop, 'Club arrangement must include an intro and drop.');
assert.ok(intro.mutedChannels.includes('click'));
assert.ok(!plan.clips.some((clip) => clip.sectionId === intro.id && clip.channel === 'click'));
assert.ok(plan.clips.some((clip) => clip.sectionId === drop.id && clip.channel === 'click'));
assert.ok(drop.clipIds.length > intro.clipIds.length, 'Drop should restore parts removed from the intro.');
assert.equal(plan.songBars, plan.sections.reduce((total, section) => total + section.bars, 0));
assert.equal(plan.songTicks, plan.songBars * TICKS_PER_BAR);

for (const clip of plan.clips) {
  const section = plan.sections.find((candidate) => candidate.id === clip.sectionId);
  assert.ok(section);
  assert.equal(clip.startTick, section.startBar * TICKS_PER_BAR);
  assert.equal(clip.durationTicks, section.bars * TICKS_PER_BAR);
  assert.ok(clip.events.length > 0);
  for (const event of clip.events) {
    assert.ok(event.startTick >= clip.startTick);
    assert.ok(event.startTick < clip.startTick + clip.durationTicks);
    assert.equal(event.channel, clip.channel);
    assert.ok(event.sourceEventId.length > 0);
  }
}

// Force an ending snare hit so the generated build fill can be checked even if
// a genre preset is later edited to use a different skeleton.
const fillPatch = clonePatch(house);
fillPatch.arrangement = [{ name: 'Build', bars: 4, off: [] }];
for (let bar = 0; bar < fillPatch.stepCount / 16; bar++) {
  const step = bar * 16 + 12;
  fillPatch.patterns.click[step] = {
    ...fillPatch.patterns.click[step],
    active: true,
    velocity: 0.8,
    ratchet: 1,
    ratioIndex: 0,
  };
}
const buildPlan = createCompositionPlan(fillPatch);
const build = buildPlan.sections[0];
const snareClip = buildPlan.clips.find((clip) => clip.sectionId === build.id && clip.channel === 'click');
assert.ok(snareClip, 'Build section must contain its snare clip.');
assert.ok(snareClip.events.some((event) => event.fill && event.ratchet > 1), 'The final build bar must receive a ratcheted fill.');
const firstCycleEvent = snareClip.events.find((event) => event.sourceEventId === 'click:12' && event.sectionBar === 0);
const repeatedBar = buildPlan.cycleBars === 1 ? 1 : 2;
const laterCycleEvent = snareClip.events.find((event) => event.sourceEventId === 'click:12' && event.sectionBar === repeatedBar);
assert.ok(firstCycleEvent && laterCycleEvent, 'Build should repeat source motifs across the section.');
assert.ok(laterCycleEvent.velocity > firstCycleEvent.velocity, 'Build velocity should rise over the section.');

process.stdout.write('Finite arrangement timeline and section variation tests passed.\n');
