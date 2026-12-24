import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import { PINS, PINS_AUDIO_HEIGHTS } from '../src/visuals/styles/pins';
import { PINS_EXTRA, PINS_EXTRA_AUDIO_HEIGHTS } from '../src/visuals/styles/pinsExtra';

const allPins = [...PINS, ...PINS_EXTRA];
assert.equal(PINS.length, 10, 'The original Pinscreen looks must remain available.');
assert.equal(PINS_EXTRA.length, 50, 'Exactly 50 additional Pinscreen looks must be added.');
assert.equal(allPins.length, 60);
assert.equal(new Set(allPins.map(([id]) => id)).size, 60, 'Every Pinscreen ID must be unique.');
assert.equal(new Set(allPins.map(([, label]) => label)).size, 60, 'Every Pinscreen label must be unique.');
assert.equal(new Set(allPins.map(([, , description]) => description)).size, 60, 'Every Pinscreen description must be unique.');
assert.equal(new Set(allPins.map(([, , , draw]) => draw)).size, 60, 'Every look must have its own configured renderer.');
assert.equal(PINS_AUDIO_HEIGHTS.length, 10);
assert.equal(PINS_EXTRA_AUDIO_HEIGHTS.length, 50);
assert.ok(PINS_AUDIO_HEIGHTS.every((response) => typeof response === 'function'), 'All original Pushpins designs need an authored spectral geometry response.');
assert.ok(PINS_EXTRA_AUDIO_HEIGHTS.every((response) => typeof response === 'function'), 'All 50 additional Pushpins designs need an authored spectral geometry response.');
assert.equal(new Set([...PINS_AUDIO_HEIGHTS, ...PINS_EXTRA_AUDIO_HEIGHTS]).size, 60, 'Each Pushpins design must have a distinct geometry response function.');

for (const [id, label, description, draw] of allPins) {
  assert.ok(id.startsWith('pin_'), id + ' must use the Pinscreen namespace.');
  assert.ok(label.trim().length > 0 && description.trim().length > 0);
  assert.equal(typeof draw, 'function');
  const meta = VISUAL_STYLES.find((style) => style.id === id);
  assert.ok(meta, id + ' must be registered in the Style Catalog.');
  assert.equal(meta.label, label);
  assert.equal(meta.description, description);
  assert.equal(meta.category, 'Material');
}

console.log('Pinscreen expansion passed: 50 new looks; 60 unique, registered render configurations.');
