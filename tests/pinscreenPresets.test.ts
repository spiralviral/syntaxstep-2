import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import { PINS, PINS_AUDIO_HEIGHTS } from '../src/visuals/styles/pins';
import { PINS_EXTRA, PINS_EXTRA_AUDIO_HEIGHTS } from '../src/visuals/styles/pinsExtra';
import type { AudioMotion } from '../src/visuals/audioMotion';
import type { Env } from '../src/visuals/styles/pins';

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


const bandNames = ['bass', 'low', 'mid', 'high', 'air', 'flux'] as const;
const samplePoints: Array<[number, number]> = [];
for (let row = 0; row <= 8; row++)
  for (let col = 0; col <= 8; col++)
    samplePoints.push([42 + col * 42, 42 + row * 42]);
for (let i = 0; i < 16; i++) {
  const angle = (i / 16) * Math.PI * 2;
  samplePoints.push([210 + Math.cos(angle) * 118, 210 + Math.sin(angle) * 118]);
}
const makeMotion = (band?: typeof bandNames[number]): AudioMotion => ({
  bass: band === 'bass' ? 0.92 : 0,
  low: band === 'low' ? 0.92 : 0,
  mid: band === 'mid' ? 0.92 : 0,
  high: band === 'high' ? 0.92 : 0,
  air: band === 'air' ? 0.92 : 0,
  rms: 0,
  centroid: 0.35,
  stereo: 0,
  flux: band === 'flux' ? 0.92 : 0,
  transient: band === 'flux' ? 0.75 : 0,
  energy: 0,
  movement: 0,
  phase: 0.37,
});
const makeEnv = (motion: AudioMotion): Env => ({
  w: 420, h: 420, u: 420, t: 0.73, hits: samplePoints.map(([x, y]) => ({ x, y, age: 0 })), drive: 0,
  bass: motion.bass, motion,
});
const responseFunctions = [...PINS_AUDIO_HEIGHTS, ...PINS_EXTRA_AUDIO_HEIGHTS];
const responseSignatures = responseFunctions.map((response, index) => {
  assert.equal(typeof response, 'function', `Pushpins response ${index} must exist.`);
  const baseline = makeEnv(makeMotion());
  const baseValues = samplePoints.map(([x, y]) => response!(x, y, baseline));
  const values = bandNames.flatMap((band) => {
    const env = makeEnv(makeMotion(band));
    return samplePoints.map(([x, y]) => response!(x, y, env));
  });
  assert.ok(values.some((value, i) => Math.abs(value - baseValues[i % samplePoints.length]) > 0.015),
    `Pushpins response ${index} must deform geometry under an isolated frequency band.`);
  assert.ok(values.every(Number.isFinite), `Pushpins response ${index} must remain finite.`);
  return values.map((value) => value.toFixed(4)).join(',');
});
assert.equal(new Set(responseSignatures).size, 60, 'Each Pushpins design must have a distinct isolated-band geometry signature.');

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
