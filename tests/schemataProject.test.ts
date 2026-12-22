import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import {
  createSchemataProject,
  parseSchemataProject,
  serializeSchemataProject,
} from '../src/utils/schemataProject';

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

process.stdout.write('Schemata project round-trip and validation tests passed.\n');
