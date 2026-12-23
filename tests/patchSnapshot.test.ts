import assert from 'node:assert/strict';
import { GENRE_PRESETS } from '../src/data/presets';
import { parsePatchSnapshot, serializePatchSnapshot } from '../src/benchmark/patchSnapshot';

const sourcePatch = GENRE_PRESETS.find((preset) => preset.id === 'ukg-01');
assert.ok(sourcePatch, 'The UK Garage benchmark starting preset must exist.');

const serialized = serializePatchSnapshot(sourcePatch, 'Snapshot test fixture');
const restored = parsePatchSnapshot(serialized);
assert.equal(restored.sourceLabel, 'Snapshot test fixture');
assert.equal(restored.patch.genre, sourcePatch.genre);
assert.equal(restored.patch.seed, sourcePatch.seed);
assert.equal(restored.patch.bpm, sourcePatch.bpm);
assert.deepEqual(restored.patch.patterns, sourcePatch.patterns);
assert.deepEqual(restored.patch.harmony, sourcePatch.harmony, 'Patch snapshots must preserve generated harmony.');

const invalidHarmony = JSON.parse(serialized) as {
  format: string;
  version: number;
  patch: { harmony?: unknown };
};
invalidHarmony.patch.harmony = {
  version: 1,
  rootFrequencyHz: 110,
  progression: Array.from({ length: sourcePatch.stepCount / 16 }, (_, bar) => ({
    bar,
    rootRatioIndex: 0,
    chordToneRatioIndices: [0, 0, 2],
  })),
};
assert.throws(
  () => parsePatchSnapshot(JSON.stringify(invalidHarmony)),
  /invalid harmony chord/
);

assert.throws(() => parsePatchSnapshot('not json'), /not valid JSON/);
assert.throws(
  () => parsePatchSnapshot(JSON.stringify({ format: 'OTHER', version: 1, patch: {} })),
  /Unsupported file/
);

const invalidSnapshot = JSON.parse(serialized) as {
  format: string;
  version: number;
  patch: { patterns: Record<string, unknown[]> };
};
invalidSnapshot.patch.patterns.sub = [];
assert.throws(
  () => parsePatchSnapshot(JSON.stringify(invalidSnapshot)),
  /sub lane must contain exactly/
);

process.stdout.write('Patch snapshot validation passed.\\n');
