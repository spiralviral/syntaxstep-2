import assert from 'node:assert/strict';
import { PreviewTransportStateMachine } from '../src/benchmark';

const tm = new PreviewTransportStateMachine(16);

// Play A -> advance -> pause -> resume without restarting
tm.play('A');
tm.tick(5.5);
assert.equal(tm.getState().activeSlot, 'A');
assert.equal(tm.getState().status, 'playing');
assert.equal(tm.getState().positionSec, 5.5);

tm.pause();
assert.equal(tm.getState().status, 'paused');
assert.equal(tm.getState().positionSec, 5.5);

tm.resume();
assert.equal(tm.getState().status, 'playing');
assert.equal(tm.getState().positionSec, 5.5);

// Switch A -> B preserves equivalent musical position (scaled to B's duration)
const switched = tm.switchSlot('B', 20);
assert.equal(switched.activeSlot, 'B');
assert.ok(Math.abs(switched.positionSec - (5.5 / 16) * 20) < 0.001);

// Seek
tm.seek(10);
assert.equal(tm.getState().positionSec, 10);

// Natural stop at excerpt boundary when loop is off
const endRes = tm.tick(12);
assert.equal(endRes.ended, true);
assert.equal(tm.getState().status, 'ended');
assert.equal(tm.getState().positionSec, 20);

// Restart from bar 1
tm.restart('A');
assert.equal(tm.getState().activeSlot, 'A');
assert.equal(tm.getState().positionSec, 0);
assert.equal(tm.getState().status, 'playing');

// Loop wraps around cleanly
tm.setDuration(10);
tm.setLoop(true);
const loopRes = tm.tick(12.5);
assert.equal(loopRes.looped, true);
assert.equal(tm.getState().status, 'playing');
assert.ok(Math.abs(tm.getState().positionSec - 2.5) < 0.001);

// Stop resets to 0
tm.stop();
assert.equal(tm.getState().status, 'stopped');
assert.equal(tm.getState().positionSec, 0);

process.stdout.write('comparisonTransport tests passed.\n');
