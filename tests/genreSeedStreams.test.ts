import assert from 'node:assert/strict';
import { createGenreSeedStreams, GENRE_GENERATOR_VERSION } from '../src/data/seedStreams';
import { generateGenrePatch, GENRE_PROFILES } from '../src/data/genrePresets';

assert.equal(GENRE_GENERATOR_VERSION, 4);

const first = createGenreSeedStreams('STREAM-ISOLATION-01', 'house');
const repeat = createGenreSeedStreams('STREAM-ISOLATION-01', 'house');
const otherSeed = createGenreSeedStreams('STREAM-ISOLATION-02', 'house');

const expectedKick = Array.from({ length: 8 }, () => first.groove.sub.next());
for (let i = 0; i < 100; i++) {
  repeat.sound.lead.next();
  repeat.visual.next();
}
const actualKick = Array.from({ length: 8 }, () => repeat.groove.sub.next());
assert.deepEqual(actualKick, expectedKick, 'Sound and visual draws must not perturb the kick stream.');

const expectedSnare = Array.from({ length: 8 }, () => first.groove.click.next());
const actualSnare = Array.from({ length: 8 }, () => otherSeed.groove.click.next());
assert.notDeepEqual(actualSnare, expectedSnare, 'Different seed identities must produce different stream sequences.');

const harmonyA = createGenreSeedStreams('STREAM-ISOLATION-01', 'house');
const harmonyB = createGenreSeedStreams('STREAM-ISOLATION-01', 'house');
assert.deepEqual(
  Array.from({ length: 8 }, () => harmonyA.harmony.next()),
  Array.from({ length: 8 }, () => harmonyB.harmony.next()),
  'Harmony stream must be deterministic and independent.'
);

const profile = GENRE_PROFILES.find((item) => item.id === 'house');
assert.ok(profile, 'House profile must exist.');
const meta = { id: 'house-stream-test', name: 'Stream Test', subtitle: 'Regression', index: 3 };
const patchA = generateGenrePatch(profile, 'HOUSE-STREAM-TEST', meta);
const patchB = generateGenrePatch(profile, 'HOUSE-STREAM-TEST', meta);
assert.deepEqual(patchA, patchB, 'A seed and generator version must reproduce the exact same patch.');
assert.equal(patchA.generatorVersion, GENRE_GENERATOR_VERSION);

process.stdout.write('Genre seed stream isolation and deterministic patch tests passed.\n');
