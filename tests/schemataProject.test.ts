import assert from 'node:assert/strict';
import { BUILTIN_PRESETS } from '../src/data/presets';
import { validateStudioPatch } from '../src/utils/validateStudioPatch';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import {
  createSchemataProject,
  parseSchemataProject,
  serializeSchemataProject,
} from '../src/utils/schemataProject';

for (const preset of BUILTIN_PRESETS) {
  validateStudioPatch(preset, `built-in preset ${preset.id}`);
}

const patch = clonePatch(BUILTIN_PRESETS[0]);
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
assert.equal(restored.version, 1);
assert.equal(restored.project.patch.id, patch.id);
assert.equal(restored.project.patch.seed, patch.seed);
assert.deepEqual(restored.project.patch.patterns, patch.patterns);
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

process.stdout.write('Schemata project round-trip and validation tests passed.\n');
