import assert from 'node:assert/strict';
import { generateGenrePatch, GENRE_PROFILES } from '../src/data/genrePresets';
import { GENRE_GENERATOR_VERSION } from '../src/data/seedStreams';
import { ALL_CHANNELS } from '../src/data/constants';

assert.equal(GENRE_GENERATOR_VERSION, 4);

function profile(id: string) {
  const found = GENRE_PROFILES.find((item) => item.id === id);
  assert.ok(found, `Missing genre profile ${id}`);
  return found;
}

const meta = { id: 'groove-test', name: 'Groove Test', subtitle: 'Regression', index: 3 };
const houseA = generateGenrePatch(profile('house'), 'HOUSE-GROOVE-001', meta);
const houseRepeat = generateGenrePatch(profile('house'), 'HOUSE-GROOVE-001', meta);
const houseB = generateGenrePatch(profile('house'), 'HOUSE-GROOVE-002', meta);

assert.deepEqual(houseA, houseRepeat, 'Same seed must reproduce the same refined groove.');
assert.notDeepEqual(houseA.patterns, houseB.patterns, 'Different seeds must change the final groove, not just overwritten intermediate lanes.');
assert.equal(houseA.patterns.sub[0].active, true, 'Four-on-the-floor kick downbeat must remain.');
assert.equal(houseA.patterns.sub[4].active, true, 'Four-on-the-floor quarter-note anchor must remain.');
assert.equal(houseA.patterns.sub[8].active, true, 'Four-on-the-floor half-bar anchor must remain.');

for (const genre of ['house', 'ukg', 'hip-hop', 'dnb', 'psytrance']) {
  const generated = generateGenrePatch(profile(genre), `GROOVE-CORPUS-${genre}`, {
    ...meta,
    id: `groove-${genre}`,
  });
  for (const channel of ALL_CHANNELS) {
    assert.equal(generated.patterns[channel].length, 32, `${genre}/${channel} must retain a 32-step pattern`);
    for (const cell of generated.patterns[channel]) {
      assert.ok(cell.velocity >= 0.18 && cell.velocity <= 1, `${genre}/${channel} velocity out of range`);
      assert.ok(Number.isInteger(cell.ratioIndex) && cell.ratioIndex >= 0 && cell.ratioIndex < generated.intervalRatios.length);
    }
  }
}

const dnb = generateGenrePatch(profile('dnb'), 'DNB-GROOVE-001', { ...meta, id: 'dnb-groove' });
assert.equal(dnb.patterns.sub[0].active, true, 'DnB kick downbeat must remain intact.');
assert.equal(dnb.patterns.click[4].active, true, 'DnB backbeat must remain intact.');

process.stdout.write('Genre-conditioned groove grammar tests passed.\n');
