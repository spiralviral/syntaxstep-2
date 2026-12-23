import assert from 'node:assert/strict';
import { generateFullSong } from '../src/composer/arrangement';
import { createCompositionBeatState } from '../src/audio/compositionPlayer';

const song = generateFullSong('house', 'STUDIO-COMPOSITION-TRANSPORT-001', {
  lengthMode: 'standard',
  playbackMode: 'one-shot',
});
const timeline = song.timeline;

const fixedTempoSong = generateFullSong('house', 'STUDIO-COMPOSITION-MANUAL-BPM', {
  lengthMode: 'standard',
  playbackMode: 'one-shot',
  bpm: 140,
});
assert.equal(fixedTempoSong.timeline.bpm, 140, 'A user-locked BPM is used by the generated composition.');
const secondsPerBar = (60 / timeline.bpm) * timeline.meter.beatsPerBar;

const start = createCompositionBeatState(timeline, 0);
assert.equal(start.barNumber, 1);
assert.equal(start.beatInBar, 1);
assert.equal(start.beatsPerBar, timeline.meter.beatsPerBar);
assert.equal(start.isDownbeat, true);
assert.equal(start.effectiveBpm, timeline.bpm);
assert.equal(start.durationSec, timeline.totalDurationSec);

const middle = createCompositionBeatState(timeline, secondsPerBar * 1.5);
assert.equal(middle.barNumber, 2);
assert.equal(middle.beatInBar, 3);
assert.ok(middle.beatPhase >= 0 && middle.beatPhase < 1);

const secondSection = timeline.sections[1];
const sectionStartSec = secondSection.startBar * secondsPerBar;
const sectionStart = createCompositionBeatState(timeline, sectionStartSec);
assert.equal(sectionStart.barNumber, secondSection.startBar + 1);
assert.equal(sectionStart.isDownbeat, true);

const end = createCompositionBeatState(timeline, timeline.totalDurationSec + 10);
assert.equal(end.barNumber, timeline.totalBars);
assert.equal(end.currentTime, timeline.totalDurationSec);
assert.equal(end.durationSec, timeline.totalDurationSec);

process.stdout.write('Composition player beat/section timing tests passed.\n');
