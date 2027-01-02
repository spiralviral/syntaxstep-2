import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { TEXTURE_BASE } from '../src/visuals/styles/texture';
import { TEXTURE_EXTRA } from '../src/visuals/styles/textureExtra';
import { resolveTextureDrive, type TextureAudioRole } from '../src/visuals/styles/textureAudio';

const motion = {
  bass: .18, low: .24, mid: .31, high: .39, air: .22, rms: .3,
  centroid: .35, stereo: .1, flux: .12, transient: .08, energy: .3,
  movement: .14, phase: 0,
};
const context = (overrides: Record<string, number> = {}) => ({
  ctx: new Proxy({}, {
    get: (_target, key) => (...args: unknown[]) => calls.push(String(key) + '(' + args.join(',') + ')'),
    set: (_target, key, value) => { calls.push(String(key) + '=' + String(value)); return true; },
  }) as CanvasRenderingContext2D,
  mx: 0, my: 0, w: 960, h: 540, s: 1, seedOffset: 17, complexity: .7, density: .6,
  phase: 1.25, energyFlux: .2, dtScale: 1, isPlaying: true, reducedMotion: false,
  motion: { ...motion, ...overrides },
  beat: { phase: .25, beatInBar: 0, beatsPerBar: 4, bar: 0, build: .2, newBeat: false, newBar: false, kick: false, snare: false, hat: false, isDrop: false },
  frame: {
    spectrum: Uint8Array.from({ length: 256 }, (_, i) => Math.round(110 + 55 * Math.sin(i * .071) + 35 * Math.cos(i * .023))),
    subPulse: .2, tonePulse: .3, clickPulse: .1, bytePulse: .15, subEnergy: .25,
    midEnergy: .3, highEnergy: .35, spectralCentroid: .35, phaseCorrelation: .1,
  },
  geometry: { growth: .4, branching: .1, deformation: .25, reconfiguration: .15, layering: .3, splitting: .2, erosion: .1 },
  pal: { bg: '#000000', fg: '#ffffff', fgHigh: '#ffffff', accent: '#ff3030' },
  memory: <T,>(init: () => T): T => init(),
}) as unknown as StyleRenderCtx;

let calls: string[] = [];
function renderTrace(renderer: (rc: StyleRenderCtx) => void, overrides: Record<string, number> = {}): string {
  calls = [];
  renderer(context(overrides));
  return calls.join('|');
}

const roles: TextureAudioRole[] = [
  'facets', 'spheres', 'dial', 'pursuit', 'ledger',
  'scales', 'quilt', 'spiral', 'monolith', 'plates',
];
const bands: Record<TextureAudioRole, string> = {
  facets: 'high', spheres: 'air', dial: 'mid', pursuit: 'bass', ledger: 'flux',
  scales: 'air', quilt: 'centroid', spiral: 'centroid', monolith: 'transient', plates: 'bass',
};
const signatures = roles.map((role) => JSON.stringify(resolveTextureDrive(context(), role)));
assert.equal(new Set(signatures).size, roles.length, 'Each texture process must have its own acoustic drive.');
for (const role of roles) {
  const band = bands[role];
  assert.notDeepEqual(resolveTextureDrive(context(), role), resolveTextureDrive(context({ [band]: .96 }), role),
    role + ' must respond to its assigned ' + band + ' signal.');
}
const renderers = [...TEXTURE_BASE, ...TEXTURE_EXTRA];
assert.equal(renderers.length, 10, 'All ten texture renderers must be registered.');
for (const [id, , , renderer] of renderers) {
  const role = id.replace('tx_', '') as TextureAudioRole;
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [bands[role]]: .96 }),
    id + ' must change actual Canvas geometry under its assigned signal.');
}
console.log('Texture process tests passed: ten distinct drives and ten Canvas geometry checks.');
