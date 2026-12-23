import assert from 'node:assert/strict';
import {
  createEmptyListeningCoverage,
  evaluateListeningGate,
  recordHeardInterval,
} from '../src/benchmark';

let covA = createEmptyListeningCoverage(16);
let covB = createEmptyListeningCoverage(16);

// Initially blocked
assert.equal(evaluateListeningGate(covA, covB, 'excerpt-8bar').allowed, false);

// Partial listening of A (50%) still blocked
covA = recordHeardInterval(covA, 0, 8, 16);
assert.equal(covA.coverageRatio, 0.5);
assert.equal(covA.completed, false);
assert.equal(evaluateListeningGate(covA, covB, 'excerpt-8bar').allowed, false);

// Skipping ahead sets skipped flag and tracks disjoint ranges
covA = recordHeardInterval(covA, 12, 16, 16);
assert.equal(covA.skipped, true);
assert.equal(covA.heardRanges.length, 2);

// Filling the middle merges cleanly and satisfies 85% gate for A
covA = recordHeardInterval(covA, 7, 13, 16, { isReplay: true });
assert.equal(covA.heardRanges.length, 1);
assert.equal(covA.coverageRatio, 1);
assert.equal(covA.completed, true);
assert.equal(covA.replays, 1);

// Still blocked until B is also heard
assert.equal(evaluateListeningGate(covA, covB, 'excerpt-8bar').allowed, false);

// Listening to 90% of B unlocks submission
covB = recordHeardInterval(covB, 0, 14.4, 16);
assert.equal(evaluateListeningGate(covA, covB, 'excerpt-8bar').allowed, true);

// Full song requires at least 50% coverage
const half = recordHeardInterval(createEmptyListeningCoverage(60), 0, 32, 60);
assert.equal(evaluateListeningGate(half, half, 'full').allowed, true);

process.stdout.write('listeningHistory tests passed.\n');
