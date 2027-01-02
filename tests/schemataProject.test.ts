import assert from 'node:assert/strict';
import { validateStudioPatch } from '../src/utils/validateStudioPatch';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import type { TrackAnalysis } from '../src/types';
import {
  createEmbeddedTrackAsset,
  createSchemataProject,
  parseSchemataProject,
  restoreEmbeddedTrackAsset,
  serializeSchemataProject,
} from '../src/utils/schemataProject';

for (const preset of BUILTIN_PRESETS) {
  validateStudioPatch(preset, `built-in preset ${preset.id}`);
}

const patch = clonePatch(BUILTIN_PRESETS[0]);
patch.exportConfig.aspectRatio = '9:16';
patch.visual.audioControlRoutes = [{
  id: 'sub-to-glow', enabled: true, minHz: 30, maxHz: 160,
  target: 'glow', amount: 0.65, smoothing: 0.8,
}];
const project = createSchemataProject({
  patch,
  customPresets: [{ ...clonePatch(patch), id: 'custom-roundtrip', isCustom: true }],
  bpmLocked: true,
  trackSettings: {
    gain: 1.12,
    sensitivity: 1.35,
    loopEnabled: true,
    bpmMultiplier: 0.5,
  },
});

const source = serializeSchemataProject(project);
const restored = parseSchemataProject(source);
assert.equal(restored.format, 'schemata-project');
assert.equal(restored.version, 4);
assert.ok(restored.project.editorTimeline, 'the v4 editor timeline is persisted');
assert.equal(restored.project.patch.id, patch.id);
assert.equal(restored.project.patch.seed, patch.seed);
assert.deepEqual(restored.project.patch.visual.audioControlRoutes, patch.visual.audioControlRoutes);
assert.deepEqual(restored.project.patch.patterns, patch.patterns);
assert.equal(restored.project.patch.exportConfig.aspectRatio, '9:16', 'The selected composition profile round-trips without a schema change.');
assert.equal(restored.project.customPresets[0].id, 'custom-roundtrip');
assert.equal(restored.project.bpmLocked, true);
assert.deepEqual(restored.project.trackSettings, {
  gain: 1.12,
  sensitivity: 1.35,
  loopEnabled: true,
  bpmMultiplier: 0.5,
});

assert.throws(() => parseSchemataProject('{broken'), /valid JSON/);
assert.throws(() => parseSchemataProject(JSON.stringify({ format: 'other', version: 1 })), /not a Schemata project/);
assert.throws(() => parseSchemataProject(JSON.stringify({ ...project, version: 99 })), /Unsupported Schemata project version/);
assert.throws(
  () => parseSchemataProject(JSON.stringify({ ...project, project: { patch: {}, customPresets: [], bpmLocked: true, trackSettings: {} } })),
  /missing required studio data/
);

// Reject structurally complete files whose nested values would poison audio/render state.
const invalidVolume = structuredClone(project);
invalidVolume.project.patch.masterVolume = 2;
assert.throws(
  () => parseSchemataProject(JSON.stringify(invalidVolume)),
  /masterVolume/
);

const invalidPattern = structuredClone(project);
invalidPattern.project.patch.patterns.sub[0].ratioIndex = 99;
assert.throws(
  () => parseSchemataProject(JSON.stringify(invalidPattern)),
  /ratioIndex/
);

const invalidVisual = structuredClone(project);
invalidVisual.project.patch.visual.mode = 'missing_renderer' as typeof invalidVisual.project.patch.visual.mode;
assert.throws(
  () => parseSchemataProject(JSON.stringify(invalidVisual)),
  /registered visual style/
);

const invalidCustomPreset = structuredClone(project);
invalidCustomPreset.project.customPresets[0].bpm = 500;
assert.throws(
  () => parseSchemataProject(JSON.stringify(invalidCustomPreset)),
  /customPresets\[0\].bpm/
);

const invalidTrackSettings = structuredClone(project);
invalidTrackSettings.project.trackSettings.gain = 3;
assert.throws(
  () => parseSchemataProject(JSON.stringify(invalidTrackSettings)),
  /invalid track-reactive settings/
);


const legacyV1Project = structuredClone(project);
legacyV1Project.version = 1;
assert.equal(parseSchemataProject(JSON.stringify(legacyV1Project)).version, 4, 'Version 1 projects remain readable and migrate to v4.');

const legacyV2Project = structuredClone(project);
legacyV2Project.version = 2;
assert.equal(parseSchemataProject(JSON.stringify(legacyV2Project)).version, 4, 'Version 2 projects remain readable and migrate to v4.');
const legacyV3Project = structuredClone(project);
legacyV3Project.version = 3;
delete legacyV3Project.project.editorTimeline;
assert.equal(parseSchemataProject(JSON.stringify(legacyV3Project)).version, 4, 'Version 3 projects receive a default editor timeline.');


const routedPatch = structuredClone(project.project.patch);
routedPatch.visual.audioControlRoutes = [{
  id: 'sub-to-glow', enabled: true, minHz: 30, maxHz: 160,
  target: 'glow', amount: 0.65, smoothing: 0.8,
}];
const routedProject = createSchemataProject({ ...project.project, patch: routedPatch });
const reopenedRouted = parseSchemataProject(serializeSchemataProject(routedProject));
assert.deepEqual(reopenedRouted.project.patch.visual.audioControlRoutes, routedPatch.visual.audioControlRoutes);

const sampleAnalysis = {
  fileName: 'sample.wav',
  durationSec: 2,
  sampleRate: 44100,
  channels: 2,
  bpm: 120,
  bpmConfidence: 88,
  tempoMap: [{ timeSec: 0, bpm: 120 }, { timeSec: 1, bpm: 90 }],
  beatOffsetSec: 0,
  beats: [0, 0.5, 1, 1.5],
  downbeats: [0, 1],
  onsets: [0.1],
  drops: [1],
  key: 'C',
  scale: 'major',
  keyConfidence: 80,
  rmsDb: -12,
  peakDb: -1,
  crestFactorDb: 11,
  spectralCentroidAvg: 1200,
  waveformPeaks: new Float32Array([0.1, 0.5, 0.9]),
  lowTimeline: new Float32Array([0.2, 0.3]),
  midTimeline: new Float32Array([0.4, 0.5]),
  highTimeline: new Float32Array([0.6, 0.7]),
  hopSec: 0.01,
  frameLow: new Float32Array([0.1, 0.2, 0.3]),
  frameMid: new Float32Array([0.2, 0.3, 0.4]),
  frameHigh: new Float32Array([0.3, 0.4, 0.5]),
  frameFlux: new Float32Array([0.4, 0.5, 0.6]),
} satisfies TrackAnalysis;
const uploaded = new File([new Uint8Array([0, 1, 2, 3, 254, 255])], 'sample.wav', { type: 'audio/wav' });
const embedded = await createEmbeddedTrackAsset(uploaded, sampleAnalysis);
const withAudio = createSchemataProject({ ...project.project, trackAsset: embedded });
const opened = parseSchemataProject(serializeSchemataProject(withAudio));
assert.ok(opened.project.trackAsset, 'The project contains its uploaded audio and analysis.');
const restoredAsset = restoreEmbeddedTrackAsset(opened.project.trackAsset);
assert.equal(restoredAsset.file.name, 'sample.wav');
assert.equal(restoredAsset.file.type, 'audio/wav');
assert.deepEqual(Array.from(new Uint8Array(await restoredAsset.file.arrayBuffer())), [0, 1, 2, 3, 254, 255]);
assert.deepEqual(restoredAsset.analysis.waveformPeaks, sampleAnalysis.waveformPeaks);
assert.deepEqual(restoredAsset.analysis.tempoMap, sampleAnalysis.tempoMap);
assert.deepEqual(restoredAsset.analysis.frameFlux, sampleAnalysis.frameFlux);
assert.equal(restoredAsset.analysis.durationSec, sampleAnalysis.durationSec);

const damagedAsset = structuredClone(withAudio);
damagedAsset.project.trackAsset!.byteLength += 1;
assert.throws(() => restoreEmbeddedTrackAsset(damagedAsset.project.trackAsset!), /audio is incomplete/);

process.stdout.write('Schemata project round-trip and validation tests passed.\n');
