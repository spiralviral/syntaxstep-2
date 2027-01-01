import assert from 'node:assert/strict';
import { createDropBuildTimeline, getDropBuildValue } from '../src/audio/dropBuild';
import { cloneTrackBeatState, type LoggedFrame } from '../src/utils/exportReplay';
import type { TrackBeatState } from '../src/types';

const downbeats = Array.from({ length: 17 }, (_, index) => index * 2);
const timeline = createDropBuildTimeline([15.9, 32.1], downbeats);

assert.deepEqual(timeline.snappedDropTimes, [16, 32], 'Drops must snap to the nearest detected downbeat');
assert.deepEqual(timeline.windows, [
  { startTimeSec: 0, dropTimeSec: 16 },
  { startTimeSec: 16, dropTimeSec: 32 },
], 'Each eligible drop must use the eight preceding complete bars');

assert.equal(getDropBuildValue(-0.1, timeline.windows), 0);
assert.equal(getDropBuildValue(0, timeline.windows), 0);
assert.equal(getDropBuildValue(4, timeline.windows), 0.25);
assert.equal(getDropBuildValue(8, timeline.windows), 0.5);
assert.equal(getDropBuildValue(12, timeline.windows), 0.75);
assert.equal(getDropBuildValue(16, timeline.windows), 1);
assert.equal(getDropBuildValue(17, timeline.windows), 0.0625);
assert.equal(getDropBuildValue(24, timeline.windows), 0.5);
assert.equal(getDropBuildValue(32, timeline.windows), 1);
assert.equal(getDropBuildValue(33, timeline.windows), 0);
assert.equal(getDropBuildValue(Number.NaN, timeline.windows), 0);

const tiedDrop = createDropBuildTimeline([7], downbeats);
assert.deepEqual(tiedDrop.snappedDropTimes, [6], 'A tie must resolve to the earlier downbeat');
assert.equal(tiedDrop.windows.length, 0, 'A drop without eight complete preceding bars has no buildup');

const duplicateDrops = createDropBuildTimeline([15.9, 16.1], downbeats);
assert.deepEqual(duplicateDrops.snappedDropTimes, [16], 'Drops that snap to one bar must be deduplicated');
assert.equal(createDropBuildTimeline([1], []).windows.length, 0, 'No downbeats means no generated buildup');
assert.equal(createDropBuildTimeline([7.9], downbeats).windows.length, 0, 'Early drops must not invent missing pre-roll bars');

const trackState: TrackBeatState = {
  currentTime: 8,
  durationSec: 40,
  beatIndex: 16,
  barNumber: 5,
  beatInBar: 0,
  beatsPerBar: 4,
  beatPhase: 0,
  isDownbeat: true,
  isDropActive: false,
  build: getDropBuildValue(8, timeline.windows),
  effectiveBpm: 120,
};
const capturedTrack = cloneTrackBeatState(trackState);
assert.notEqual(capturedTrack, trackState, 'Export capture must snapshot the track beat state');
assert.equal(capturedTrack.build, 0.5, 'Export capture must preserve the buildup value');

const replayFrame: LoggedFrame = {
  t: 8_000,
  frame: {} as LoggedFrame['frame'],
  step: 0,
  track: capturedTrack,
  patch: {} as LoggedFrame['patch'],
};
assert.equal(replayFrame.track?.build, 0.5, 'Offline replay input must retain the captured buildup value');

console.log('dropBuild tests passed (downbeat snapping, eight-bar ramp, edge cases, preview/export state capture)');
