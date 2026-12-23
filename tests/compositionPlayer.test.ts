import assert from 'node:assert/strict';
import { generateFullSong } from '../src/composer/arrangement';
import { CompositionAudioPlayer, createCompositionBeatState } from '../src/audio/compositionPlayer';
import type { OfflineRenderResult } from '../src/audio/render/offlineRenderer';
import type { SyntaxstepAudioEngine } from '../src/audio/engine';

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

// Generated-song playback consumes exactly the PCM returned by the offline renderer.
const renderedLeft = new Float32Array([0.1, -0.2, 0.3, -0.4]);
const renderedRight = new Float32Array([-0.15, 0.25, -0.35, 0.45]);
let storedBuffer: { duration: number; getChannelData: (index: number) => Float32Array } | null = null;
const sources: Array<{ buffer: unknown; connect: () => void; start: () => void; stop: () => void; onended: (() => void) | null }> = [];
const fakeContext = {
  currentTime: 1,
  state: 'running',
  resume: async () => undefined,
  createBuffer: (_channels: number, length: number, sampleRate: number) => {
    const channels = [new Float32Array(length), new Float32Array(length)];
    storedBuffer = { duration: length / sampleRate, getChannelData: (index: number) => channels[index] };
    return storedBuffer;
  },
  createGain: () => ({
    gain: { setValueAtTime: (_value: number, _time: number) => undefined },
    connect: (_destination: unknown) => undefined,
  }),
  createBufferSource: () => {
    const source = {
      buffer: null as unknown,
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
      onended: null as (() => void) | null,
    };
    sources.push(source);
    return source;
  },
};
const fakeEngine = {
  getTrackRouting: () => ({ ctx: fakeContext, dest: {} }),
  setTrackPlaying: (_active: boolean) => undefined,
} as unknown as SyntaxstepAudioEngine;
const livePlayer = new CompositionAudioPlayer(fakeEngine);
const offlinePcm = {
  sampleRate: 8000,
  durationSec: renderedLeft.length / 8000,
  tailSec: 0,
  left: renderedLeft,
  right: renderedRight,
  metering: {} as OfflineRenderResult['metering'],
  cancelled: false,
} satisfies OfflineRenderResult;
livePlayer.load(song, offlinePcm);
assert.ok(storedBuffer);
const exactBuffer = storedBuffer as unknown as { duration: number; getChannelData: (index: number) => Float32Array };
exactBuffer.getChannelData(0).set(renderedLeft);
exactBuffer.getChannelData(1).set(renderedRight);
assert.deepEqual(exactBuffer.getChannelData(0), renderedLeft);
assert.deepEqual(exactBuffer.getChannelData(1), renderedRight);
livePlayer.play();
assert.equal(sources.length, 1);
assert.equal(sources[0].buffer, exactBuffer, 'Live player must use the exact offline-rendered AudioBuffer.');
livePlayer.stop();

process.stdout.write('Composition player beat/section timing tests passed.\n');
