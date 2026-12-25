import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import { compileEditorTimeline, resolveCompiledEditorFrame } from '../src/editor/compiledTimeline';
import { createDefaultEditorTimeline, insertEditorClip } from '../src/editor/timeline';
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
const compiled = compileEditorTimeline(timeline);
const atStart = resolveCompiledEditorFrame(patch, compiled, 4);
const duringTitle = resolveCompiledEditorFrame(patch, compiled, 6);
const atEnd = resolveCompiledEditorFrame(patch, compiled, 12);
assert.equal(atStart.visualLayers.length, 1);
assert.equal(atStart.visualLayers[0].clipId, 'second-visual');
assert.equal(duringTitle.overlays[0].text, 'COMPILED');
assert.ok(duringTitle.patch.visual.glow > 0.2 && duringTitle.patch.visual.glow < 0.8);
assert.equal(atEnd.visualLayers.length, 0);
assert.equal(atEnd.overlays.length, 0);
assert.equal(duringTitle.visualLayers[0], resolveCompiledEditorFrame(patch, compiled, 7).visualLayers[0]);
const muted = structuredClone(timeline);
muted.tracks.find((track) => track.id === 'visual-overlay')!.muted = true;
assert.equal(resolveCompiledEditorFrame(patch, compileEditorTimeline(muted), 6).visualLayers.length, 0);
console.log('Compiled editor timeline tests passed.');
