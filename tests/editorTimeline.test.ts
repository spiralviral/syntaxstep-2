import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import type { EditorTimeline } from '../src/editor/types';
import {
  createChoreographyFromAnalysis,
  createDefaultEditorTimeline,
  deleteEditorClip,
  duplicateEditorClip,
  evaluateAutomation,
  insertEditorClip,
  moveEditorClip,
  normalizeEditorTimeline,
  reorderEditorTrack,
  resizeEditorClip,
  resolveEditorFrame,
  snapEditorTime,
  splitEditorClip,
} from '../src/editor/timeline';

const patch = clonePatch(BUILTIN_PRESETS[0]);
const timeline = createDefaultEditorTimeline(30, patch, true);
assert.equal(timeline.tracks.length, 6);
assert.equal(timeline.tracks[0].clips.length, 1);
assert.equal(timeline.tracks[1].clips[0].type, 'visual');

const visualTrack = timeline.tracks[1];
const split = splitEditorClip(timeline, visualTrack.id, 'visual-base', 12, 'visual-right');
assert.equal(split.tracks[1].clips.length, 2);
assert.equal(split.tracks[1].clips[0].durationSec, 12);
assert.equal(split.tracks[1].clips[1].startSec, 12);
assert.equal(splitEditorClip(timeline, visualTrack.id, 'visual-base', 0.01), timeline, 'rejects edge split');

const shortClip = { ...visualTrack.clips[0], id: 'visual-short', durationSec: 10 };
const withShortClip = insertEditorClip(timeline, visualTrack.id, shortClip);
const moved = moveEditorClip(withShortClip, visualTrack.id, 'visual-short', 8);
assert.equal(moved.tracks[1].clips.find((clip) => clip.id === 'visual-short')?.startSec, 8);
const trimmed = resizeEditorClip(timeline, visualTrack.id, 'visual-base', 'start', 2);
assert.equal(trimmed.tracks[1].clips[0].startSec, 2);
assert.equal(trimmed.tracks[1].clips[0].durationSec, 28);

const duplicate = duplicateEditorClip(timeline, visualTrack.id, 'visual-base', 'visual-copy');
assert.equal(duplicate.tracks[1].clips.length, 2);
const deleted = deleteEditorClip(duplicate, visualTrack.id, 'visual-copy');
assert.equal(deleted.tracks[1].clips.length, 1);

const reordered = reorderEditorTrack(timeline, visualTrack.id, 1);
assert.equal(reordered.tracks[2].id, visualTrack.id);

const inserted: EditorTimeline = insertEditorClip(timeline, 'overlay-main', {
  id: 'title', name: 'Main title', type: 'overlay', startSec: 2, durationSec: 5,
  enabled: true, text: 'HELLO', x: 0.5, y: 0.5, fontSize: 64, opacity: 1, color: 'white',
});
const resolved = resolveEditorFrame(patch, inserted, 3);
assert.equal(resolved.overlays[0].text, 'HELLO');

assert.equal(evaluateAutomation([
  { timeOffsetSec: 0, value: 0, curve: 'linear' },
  { timeOffsetSec: 10, value: 1, curve: 'linear' },
], 5), 0.5);
assert.equal(evaluateAutomation([
  { timeOffsetSec: 0, value: 0.4, curve: 'step' },
  { timeOffsetSec: 4, value: 0.9, curve: 'linear' },
], 2), 0.4);

const invalid = structuredClone(timeline);
invalid.durationSec = 9999;
assert.throws(() => normalizeEditorTimeline(invalid), /invalid editor timeline/);
assert.equal(normalizeEditorTimeline(timeline).tracks.length, timeline.tracks.length);
const sampleAnalysis = {
  fileName: 'fixture.wav', durationSec: 24, sampleRate: 44100, channels: 2,
  bpm: 120, bpmConfidence: 90, tempoMap: [{ timeSec: 0, bpm: 120 }],
  beatOffsetSec: 0, beats: Array.from({ length: 48 }, (_, i) => i * 0.5),
  downbeats: Array.from({ length: 12 }, (_, i) => i * 2),
  onsets: [], drops: [8], key: 'C', scale: 'major' as const, keyConfidence: 80,
  rmsDb: -12, peakDb: -1, crestFactorDb: 11, spectralCentroidAvg: 1200,
  waveformPeaks: new Float32Array(64), lowTimeline: new Float32Array(64),
  midTimeline: new Float32Array(64), highTimeline: new Float32Array(64), hopSec: 0.01,
  frameLow: new Float32Array(2400).fill(0.5), frameMid: new Float32Array(2400).fill(0.4),
  frameHigh: new Float32Array(2400).fill(0.3), frameFlux: new Float32Array(2400).fill(0.2),
};
const generated = createChoreographyFromAnalysis(timeline, sampleAnalysis, 'test');
assert.ok(generated.tracks.find((track) => track.kind === 'choreography')!.clips.length > 0);
assert.ok(generated.tracks.find((track) => track.kind === 'automation')!.clips.length > 0);
assert.ok(snapEditorTime(2.13, 'beat', sampleAnalysis, timeline) === 2);
const pairTimeline = structuredClone(timeline);
const pairTrack = pairTimeline.tracks.find((track) => track.id === 'visual-main')!;
const pairSource = pairTrack.clips[0];
if (pairSource.type !== 'visual') throw new Error('Expected source visual clip.');
pairSource.visualMode = 'truchet_tiles';
pairSource.durationSec = 8;
pairTrack.clips.push({
  id: 'pair-pcb', name: 'PCB Traces', type: 'visual', startSec: 8, durationSec: 22,
  enabled: true, visualMode: 'circuit_board', seed: 'pcb-seed', opacity: 1, inverted: false,
});
const dropPair = createChoreographyFromAnalysis(pairTimeline, sampleAnalysis, 'drop-pair');
const generatedPairTrack = dropPair.tracks.find((track) => track.id === 'visual-main')!;
const generatedDestination = generatedPairTrack.clips.find((clip) => clip.id === 'pair-pcb');
assert.ok(generatedDestination?.type === 'visual' && generatedDestination.transitionIn?.generated);
assert.deepEqual(generatedDestination?.type === 'visual' ? generatedDestination.transitionIn : undefined, {
  kind: 'grid-flip', durationSec: 2, generated: true, finishOnDrop: true,
});
const normalizedPair = normalizeEditorTimeline(dropPair);
const normalizedDestination = normalizedPair.tracks.find((track) => track.id === 'visual-main')!.clips.find((clip) => clip.id === 'pair-pcb');
assert.ok(normalizedDestination?.type === 'visual' && normalizedDestination.transitionIn?.finishOnDrop);
console.log('Editor timeline and choreography tests passed.');
