import assert from 'node:assert/strict';
import {
  createParticleUvLattice,
  GPU_PARTICLE_COUNT,
} from '../src/visuals/gl/gpuParticleAgents';
import {
  GPU_PARTICLE_UPDATE_FRAGMENT_SHADER,
  GPU_PARTICLE_VERTEX_SHADER,
  GPU_PARTICLE_FRAGMENT_SHADER,
} from '../src/visuals/gl/gpuParticleShaders';

assert.equal(GPU_PARTICLE_COUNT, 65536);
const small = createParticleUvLattice(4);
assert.equal(small.length, 32);
assert.deepEqual(Array.from(small.slice(0, 8)), [0.125, 0.125, 0.375, 0.125, 0.625, 0.125, 0.875, 0.125]);
assert.ok(small.every(value => value > 0 && value < 1));
const large = createParticleUvLattice();
assert.equal(large.length, GPU_PARTICLE_COUNT * 2);
assert.ok(large.every(Number.isFinite));
assert.equal(large[0], 0.5 / 256);
assert.equal(large[1], 0.5 / 256);
assert.equal(large[large.length - 2], 255.5 / 256);
assert.equal(large[large.length - 1], 255.5 / 256);

assert.match(GPU_PARTICLE_UPDATE_FRAGMENT_SHADER, /sampler2D uPrevious/);
assert.match(GPU_PARTICLE_UPDATE_FRAGMENT_SHADER, /uReset/);
assert.match(GPU_PARTICLE_UPDATE_FRAGMENT_SHADER, /velocity \*= pow/);
assert.match(GPU_PARTICLE_VERTEX_SHADER, /texture2D\\(uState, aParticleUv\\)/);
assert.match(GPU_PARTICLE_VERTEX_SHADER, /gl_PointSize/);
assert.match(GPU_PARTICLE_FRAGMENT_SHADER, /gl_PointCoord/);
assert.match(GPU_PARTICLE_FRAGMENT_SHADER, /haze/);

console.log('GPU particle-agent tests passed: 65,536 independent GPU state slots, deterministic UV addressing, persistent update shader and point-sprite rendering.');
