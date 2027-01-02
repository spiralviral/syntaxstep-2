import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import { compileEditorTimeline, resolveCompiledEditorFrame } from '../src/editor/compiledTimeline';
import { createDefaultEditorTimeline, insertEditorClip } from '../src/editor/timeline';
import { getGridFlipCellProgress } from '../src/editor/transitionRender';
import type { EditorTimeline } from '../src/editor/types';

const patch = clonePatch(BUILTIN_PRESETS[0]);
let timeline: EditorTimeline = createDefaultEditorTimeline(20, patch);
timeline = insertEditorClip(timeline, 'visual-overlay', {
  id: 'second-visual', name: 'Second visual', type: 'visual', startSec: 4, durationSec: 8,
  enabled: true, visualMode: 'barcode', seed: 'layer-seed', opacity: 0.65, inverted: false,
});
timeline = insertEditorClip(timeline, 'overlay-main', {
  id: 'title-smoke', name: 'Title', type: 'overlay', startSec: 5, durationSec: 3,
  enabled: true, text: 'COMPILED', x: 0.5, y: 0.8, fontSize: 48, opacity: 1, color: 'white',
});
timeline = insertEditorClip(timeline, 'automation-main', {
  id: 'glow-smoke', name: 'Glow', type: 'automation', target: 'glow', generated: false,
  startSec: 4, durationSec: 8, enabled: true,
  points: [
    { timeOffsetSec: 0, value: 0.2, curve: 'linear' },
    { timeOffsetSec: 4, value: 0.8, curve: 'ease' },
    { timeOffsetSec: 8, value: 0.4, curve: 'step' },
  ],
});
const transitionTimeline = createDefaultEditorTimeline(20, patch);
const transitionTrack = transitionTimeline.tracks.find((track) => track.id === 'visual-main')!;
const sourceClip = transitionTrack.clips[0];
if (sourceClip.type !== 'visual') throw new Error('Expected default visual clip.');
sourceClip.durationSec = 10;
sourceClip.visualMode = 'truchet_tiles';
transitionTrack.clips.push({
  id: 'pcb-drop', name: 'PCB Traces at drop', type: 'visual', startSec: 10, durationSec: 10,
  enabled: true, visualMode: 'circuit_board', seed: 'pcb-drop', opacity: 1, inverted: false,
});
transitionTimeline.transitions = [{
  id: 'drop-grid-flip', kind: 'grid-flip', fromClipId: sourceClip.id, toClipId: 'pcb-drop',
  fromMode: 'truchet_tiles', toMode: 'circuit_board', fromSeed: sourceClip.seed, toSeed: 'pcb-drop',
  fromInverted: false, toInverted: false, startSec: 8, endSec: 10, generated: true, finishOnDrop: true,
}];
const transitionCompiled = compileEditorTimeline(transitionTimeline);
const beforeTransition = resolveCompiledEditorFrame(patch, transitionCompiled, 7.9);
const halfwayTransition = resolveCompiledEditorFrame(patch, transitionCompiled, 9);
const atDrop = resolveCompiledEditorFrame(patch, transitionCompiled, 10);
const afterDrop = resolveCompiledEditorFrame(patch, transitionCompiled, 10.1);
assert.equal(beforeTransition.visualLayers.length, 1);
assert.equal(halfwayTransition.patch.visual.mode, 'circuit_board');
assert.equal(halfwayTransition.visualLayers[0].visualMode, 'truchet_tiles');
assert.equal(halfwayTransition.visualLayers[1].visualMode, 'circuit_board');
assert.deepEqual(halfwayTransition.visualLayers[1].transition, { kind: 'grid-flip', progress: 0.5 });
assert.equal(atDrop.visualLayers[1].transition?.progress, 1);
assert.equal(afterDrop.visualLayers.length, 1);
assert.equal(afterDrop.visualLayers[0].visualMode, 'circuit_board');
assert.equal(getGridFlipCellProgress(0, 0, 0), 0);
assert.equal(getGridFlipCellProgress(1, 0, 0), 1);
assert.ok(getGridFlipCellProgress(0.75, 3, 2) >= getGridFlipCellProgress(0.25, 3, 2));

const compiled = compileEditorTimeline(timeline);
const atStart = resolveCompiledEditorFrame(patch, compiled, 4);
const duringTitle = resolveCompiledEditorFrame(patch, compiled, 6);
const atEnd = resolveCompiledEditorFrame(patch, compiled, 12);
assert.equal(atStart.visualLayers.length, 2);
assert.equal(atStart.visualLayers[1].clipId, 'second-visual');
assert.equal(duringTitle.overlays[0].text, 'COMPILED');
assert.ok(duringTitle.patch.visual.glow > 0.2 && duringTitle.patch.visual.glow < 0.8);
assert.equal(atEnd.visualLayers.length, 1);
assert.equal(atEnd.overlays.length, 0);
assert.equal(duringTitle.visualLayers[0], resolveCompiledEditorFrame(patch, compiled, 7).visualLayers[0]);
const muted = structuredClone(timeline);
muted.tracks.find((track) => track.id === 'visual-overlay')!.muted = true;
assert.equal(resolveCompiledEditorFrame(patch, compileEditorTimeline(muted), 6).visualLayers.length, 1);
console.log('Compiled editor timeline tests passed.');
