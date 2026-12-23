import assert from 'node:assert/strict';
import { BassGlideState } from '../src/audio/bassGlideState';

const first = new BassGlideState();
const second = new BassGlideState();

assert.equal(first.getPreviousFrequency(), 0);
assert.equal(second.getPreviousFrequency(), 0);

first.setPreviousFrequency(55);
assert.equal(first.getPreviousFrequency(), 55);
assert.equal(second.getPreviousFrequency(), 0, 'Bass glide history must be isolated per engine.');

first.setPreviousFrequency(Number.NaN);
assert.equal(first.getPreviousFrequency(), 0, 'Non-finite glide frequencies must be rejected.');

first.setPreviousFrequency(110);
first.reset();
assert.equal(first.getPreviousFrequency(), 0, 'Stop and seed reset must clear glide history.');

process.stdout.write('Bass glide state isolation and reset tests passed.\n');
