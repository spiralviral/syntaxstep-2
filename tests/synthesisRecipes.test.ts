import assert from 'node:assert/strict';
import { SeededRNG } from '../src/utils/prng';
import { SYNTHESIS_RECIPES, getSynthesisRecipeDurationSamples, renderSynthesisRecipe } from '../src/audio/synthesisRecipes';
import { getInstrumentDefinition } from '../src/audio/instruments/catalog';
import { renderCatalogInstrument } from '../src/audio/render/offlineVoice';

const ids = Object.keys(SYNTHESIS_RECIPES);
assert.deepEqual(ids.sort(), ['sc-bass', 'sc-glitch', 'sc-kick', 'sc-pluck', 'sc-snare'].sort());
function render(id: string, seed: string): Float32Array {
  const recipe = SYNTHESIS_RECIPES[id];
  const sampleRate = 24_000;
  const frames = getSynthesisRecipeDurationSamples(recipe, 0.16, sampleRate);
  const output = new Float32Array(frames);
  renderSynthesisRecipe(recipe, {
    sampleRate, gateSec: 0.16, maxSamples: frames, baseHz: 110,
    velocity: 0.9, gain: 0.8, rng: new SeededRNG(seed),
  }, (offset, sample) => { output[offset] = sample; });
  return output;
}
const signatures = new Set<string>();
for (const id of ids) {
  const first = render(id, 'repeatable-seed');
  const second = render(id, 'repeatable-seed');
  assert.deepEqual(first, second, id + ' must render deterministically.');
  assert.ok(first.length > 100);
  let peak = 0;
  for (const sample of first) {
    assert.ok(Number.isFinite(sample));
    peak = Math.max(peak, Math.abs(sample));
  }
  assert.ok(peak > 0.002, id + ' must produce a non-silent signal.');
  signatures.add(Array.from(first.slice(0, 64), (v) => v.toFixed(5)).join(','));
}
assert.equal(signatures.size, ids.length, 'Each recipe must have its own signal identity.');
assert.notDeepEqual(render('sc-glitch', 'seed-a'), render('sc-glitch', 'seed-b'));
console.log('Synthesis recipe tests passed.');

function renderOffline(id: string): Float32Array {
  const instrument = getInstrumentDefinition(id);
  assert.ok(instrument, id + ' must be registered in the instrument catalogue.');
  const output = new Float32Array(7_000);
  renderCatalogInstrument(instrument, {
    sampleRate: 24_000,
    gateSec: 0.12,
    maxSamples: output.length,
    pitchesMidi: [36],
    velocity: 0.9,
    gain: 0.8,
    rng: new SeededRNG('offline:' + id),
  }, (offset, sample) => { output[offset] += sample; });
  return output;
}

for (const id of ids) {
  const offline = renderOffline(id);
  let peak = 0;
  for (const sample of offline) {
    assert.ok(Number.isFinite(sample), id + ' offline renderer must stay finite.');
    peak = Math.max(peak, Math.abs(sample));
  }
  assert.ok(peak > 0.001, id + ' must produce audio through the real offline catalogue renderer.');
}
