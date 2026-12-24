import assert from 'node:assert/strict';
import { VISUAL_STYLES } from '../src/visuals/catalog';
import {
  LIFE_SIMULATION_DURATION_SEC,
  LIFE_SIMULATION_STAGES,
  getLifeSimulationStage,
} from '../src/visuals/styles/lifeSimulation';

const style = VISUAL_STYLES.find((entry) => entry.id === 'life_simulation');
assert.ok(style, 'LIFE SIMULATION must be present in the visual style catalogue.');
assert.equal(style.label, 'LIFE SIMULATION');
assert.equal(LIFE_SIMULATION_DURATION_SEC, 55);
assert.equal(LIFE_SIMULATION_STAGES.length, 8);

const boundaries = [0, 6, 12, 18, 24, 32, 40, 48];
for (let i = 0; i < boundaries.length; i++) {
  assert.equal(getLifeSimulationStage(boundaries[i]).index, i, 'Incorrect stage at ' + boundaries[i] + 's.');
}
assert.equal(getLifeSimulationStage(54.999).index, 7);
assert.equal(getLifeSimulationStage(55).index, 7);
assert.equal(getLifeSimulationStage(120).index, 7, 'The final human node should hold after 55 seconds.');
assert.equal(getLifeSimulationStage(-10).index, 0, 'Negative time should clamp to the opening scene.');
assert.equal(getLifeSimulationStage(Number.NaN).index, 0, 'Invalid time should safely return the opening scene.');
assert.ok(getLifeSimulationStage(10).progress > 0 && getLifeSimulationStage(10).progress < 1);

console.log('LIFE SIMULATION catalogue and 55-second stage timeline passed.');
