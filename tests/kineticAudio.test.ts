import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { resolveKineticPhase, type KineticPhaseRole } from '../src/visuals/styles/kineticAudio';

const roles: KineticPhaseRole[] = [
  'walker', 'gear-train', 'pantograph', 'iris', 'levitator',
  'zoetrope', 'loom', 'epitrochoid', 'prism', 'chronophoto',
];
const neutralMotion = {
  bass: 0.18, low: 0.24, mid: 0.31, high: 0.39, air: 0.22,
  rms: 0.3, centroid: 0.35, stereo: 0.1, flux: 0.12,
  transient: 0.08, energy: 0.3, movement: 0.14, phase: 0,
};
const context = (overrides: Record<string, number> = {}) => ({
  phase: 1.25, energyFlux: 0.16,
  motion: { ...neutralMotion, ...overrides },
  geometry: {
    branching: 0.1, splitting: 0.2, layering: 0.3, erosion: 0.1,
    growth: 0.4, deformation: 0.25, reconfiguration: 0.15,
  },
  frame: { subPulse: 0.2, tonePulse: 0.3, clickPulse: 0.1, bytePulse: 0.15 },
}) as unknown as StyleRenderCtx;

const signatures = roles.map((role) => resolveKineticPhase(context(), role).toFixed(6));
assert.equal(new Set(signatures).size, roles.length,
  'Each kinetic mechanism must have a distinct phase response under the same audio input.');

const expectedBand: Record<KineticPhaseRole, string> = {
  walker: 'low',
  'gear-train': 'bass',
  pantograph: 'mid',
  iris: 'bass',
  levitator: 'high',
  zoetrope: 'high',
  loom: 'low',
  epitrochoid: 'mid',
  prism: 'air',
  chronophoto: 'movement',
};
for (const role of roles) {
  const band = expectedBand[role];
  const neutral = resolveKineticPhase(context(), role);
  const driven = resolveKineticPhase(context({ [band]: 0.96 }), role);
  assert.ok(driven > neutral + 0.04,
    `${role} must respond to its own ${band} control.`);
}

assert.notEqual(
  resolveKineticPhase(context({ bass: 0.95 }), 'gear-train'),
  resolveKineticPhase(context({ bass: 0.95 }), 'loom'),
  'A bass-heavy signal must not collapse unrelated mechanical systems onto one phase response.',
);
console.log('Kinetic audio tests passed: ten mechanisms retain distinct, role-specific phase drivers.');
