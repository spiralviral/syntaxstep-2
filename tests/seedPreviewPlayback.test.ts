import assert from 'node:assert/strict';
import {
  AudioOwnershipCoordinator,
  SeedPreviewController,
  buildCandidatePatch,
  computeBoundedDurationSec,
} from '../src/benchmark';

// 1. Bounded 8-bar duration math: T = 8 * 4 * (60 / BPM)
const dur130 = computeBoundedDurationSec({ mode: 'excerpt-8bar', bpm: 130, excerptBars: 8 });
assert.ok(Math.abs(dur130 - 14.7692) < 0.01, `Expected ~14.77s at 130 BPM, got ${dur130}`);

const dur120 = computeBoundedDurationSec({ mode: 'excerpt-8bar', bpm: 120, excerptBars: 8 });
assert.equal(dur120, 16);

const durFull = computeBoundedDurationSec({ mode: 'full', bpm: 120, totalBars: 32 });
assert.equal(durFull, 64);

const durSection = computeBoundedDurationSec({ mode: 'section', bpm: 120, sectionBars: 4 });
assert.equal(durSection, 8);

// 2. Candidate patches are immutable snapshots with live Turing mutation disabled
const patchA = buildCandidatePatch('ukg', 'P0-UKG-014', 'baseline');
const patchB = buildCandidatePatch('ukg', 'P0-UKG-014', 'candidate');
assert.equal(patchA.synth.fx.turingMutation, 0);
assert.equal(patchB.synth.fx.turingMutation, 0);
assert.notDeepEqual(patchA.patterns, patchB.patterns, 'Baseline and candidate must produce distinct patterns.');

// 3. SeedPreviewController isolates snapshot from external mutations
const ctrl = new SeedPreviewController();
const origBpm = patchB.bpm;
ctrl.loadSnapshot(patchB, { excerptBars: 8 });
patchB.bpm = 200; // mutate caller's object
const snap = ctrl.getSnapshotPatch();
assert.ok(snap);
assert.equal(snap.bpm, origBpm, 'Controller snapshot must remain immutable.');
assert.equal(snap.synth.fx.turingMutation, 0);
assert.deepEqual(snap.arrangement, []);

// Lifecycle play -> pause -> stop
ctrl.play(true);
assert.equal(ctrl.getStatus(), 'playing');
ctrl.pause();
assert.equal(ctrl.getStatus(), 'paused');
ctrl.stop();
assert.equal(ctrl.getStatus(), 'stopped');
assert.equal(ctrl.getPositionSec(), 0);
ctrl.dispose();

// 4. Audio ownership pauses previous owner when another claims it
const coord = new AudioOwnershipCoordinator();
let studioYielded = 0;
let cmpYielded = 0;
coord.register('studio', () => { studioYielded++; });
coord.register('comparison', () => { cmpYielded++; });

coord.claim('studio');
assert.equal(coord.getOwner(), 'studio');
coord.claim('comparison');
assert.equal(coord.getOwner(), 'comparison');
assert.equal(studioYielded, 1, 'Starting comparison must yield studio transport.');
coord.release('comparison');
assert.equal(coord.getOwner(), 'none');
assert.equal(cmpYielded, 0);

process.stdout.write('seedPreviewPlayback tests passed.\n');
