import assert from 'node:assert/strict';
import {
  createBlindAssignment,
  getVersionForSlot,
  revealBlindAssignment,
} from '../src/benchmark';

const a = createBlindAssignment('sess-1', 'ukg', 'P0-UKG-014');
const b = createBlindAssignment('sess-1', 'ukg', 'P0-UKG-014');
assert.deepEqual(a, b, 'Same sessionId must reproduce identical blind assignment.');
assert.equal(a.revealed, false);
assert.notEqual(a.aVersion, a.bVersion, 'A and B must map to distinct versions.');
assert.equal(getVersionForSlot(a, 'A'), a.aVersion);
assert.equal(getVersionForSlot(a, 'B'), a.bVersion);

const revealed = revealBlindAssignment(a);
assert.equal(revealed.revealed, true);
assert.equal(a.revealed, false, 'Reveal must not mutate prior record.');

// Across many sessions both baseline and candidate should appear in slot A
let aCandidateCount = 0;
for (let i = 0; i < 40; i++) {
  if (createBlindAssignment(`sess-${i}`, 'house', `P0-HOUSE-${i}`).aVersion === 'candidate') {
    aCandidateCount++;
  }
}
assert.ok(aCandidateCount > 8 && aCandidateCount < 32, `Blind randomization looks skewed: ${aCandidateCount}/40`);

process.stdout.write('blindAssignment tests passed.\n');
