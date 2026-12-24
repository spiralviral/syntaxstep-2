import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import { PINS } from '../src/visuals/styles/pins';
import { PINS_EXTRA } from '../src/visuals/styles/pinsExtra';

const allPins = [...PINS, ...PINS_EXTRA];
assert.equal(PINS.length, 10, 'The original Pinscreen looks must remain available.');
assert.equal(PINS_EXTRA.length, 50, 'Exactly 50 additional Pinscreen looks must be added.');
assert.equal(allPins.length, 60);
assert.equal(new Set(allPins.map(([id]) => id)).size, 60, 'Every Pinscreen ID must be unique.');
assert.equal(new Set(allPins.map(([, label]) => label)).size, 60, 'Every Pinscreen label must be unique.');
assert.equal(new Set(allPins.map(([, , description]) => description)).size, 60, 'Every Pinscreen description must be unique.');
assert.equal(new Set(allPins.map(([, , , draw]) => draw)).size, 60, 'Every look must have its own configured renderer.');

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
