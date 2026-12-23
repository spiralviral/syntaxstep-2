import assert from 'node:assert/strict';
import { createRoomImpulseSamples } from '../src/audio/reverbImpulse';

const a = createRoomImpulseSamples(48_000, 0.25);
const b = createRoomImpulseSamples(48_000, 0.25);
assert.equal(a[0].length, 12_000);
assert.equal(a[1].length, 12_000);
assert.deepEqual(a[0], b[0], 'Left impulse must be deterministic across contexts.');
assert.deepEqual(a[1], b[1], 'Right impulse must be deterministic across contexts.');
assert.notDeepEqual(a[0], a[1], 'Stereo channels must have independent noise sequences.');
assert.ok(a[0][0] !== 0 && a[1][0] !== 0, 'Impulse must contain signal at its onset.');
assert.ok(Math.abs(a[0][a[0].length - 1]) < 1e-10, 'Tail envelope must decay to numerical zero.');
assert.ok(Math.abs(a[1][a[1].length - 1]) < 1e-10, 'Tail envelope must decay to numerical zero.');

const custom = createRoomImpulseSamples(48_000, 0.25, 'alternate-room');
assert.notDeepEqual(a[0], custom[0], 'A different explicit impulse seed must change the room response.');

process.stdout.write('Deterministic stereo reverb impulse tests passed.\n');
