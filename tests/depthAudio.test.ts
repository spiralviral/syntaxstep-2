import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { DEPTH } from '../src/visuals/styles/depth';
import { DEPTH_EXTRA } from '../src/visuals/styles/depthExtra';
import { resolveDepthDrive, type DepthAudioRole } from '../src/visuals/styles/depthAudio';

const motion = { bass: .18, low: .24, mid: .31, high: .39, air: .22, rms: .3, centroid: .35, stereo: .1, flux: .12, transient: .08, energy: .3, movement: .14, phase: 0 };
const makeContext = (overrides: Record<string, number> = {}, phase = 1.25) => ({
  ctx: new Proxy({}, {
    get: (_target, key) => (...args: unknown[]) => calls.push(String(key) + '(' + args.join(',') + ')'),
    set: (_target, key, value) => { calls.push(String(key) + '=' + String(value)); return true; },
  }) as CanvasRenderingContext2D,
  mx: 0, my: 0, w: 960, h: 540, s: 1, seedOffset: 17, complexity: .7, density: .6,
  phase, energyFlux: .2, dtScale: 1, isPlaying: true, reducedMotion: false,
  motion: { ...motion, ...overrides },
  beat: { phase: .25, beatInBar: 0, beatsPerBar: 4, bar: 1, build: .2, newBeat: false, newBar: false, kick: false, snare: false, hat: false, isDrop: false },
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
const renderTrace = (renderer: (rc: StyleRenderCtx) => void, overrides: Record<string, number> = {}) => {
  calls = [];
  renderer(makeContext(overrides));
  return calls.join('|');
};
const roles: DepthAudioRole[] = ['contour', 'hatch', 'slices', 'columns', 'anaglyph', 'focus', 'shadow', 'displacement', 'stipple', 'refract'];
const bands: Record<DepthAudioRole, string> = {
  contour: 'low', hatch: 'high', slices: 'flux', columns: 'bass', anaglyph: 'stereo',
  focus: 'high', shadow: 'mid', displacement: 'stereo', stipple: 'air', refract: 'centroid',
};
const signatures = roles.map((role) => JSON.stringify(resolveDepthDrive(makeContext(), role)));
assert.equal(new Set(signatures).size, roles.length, 'Each depth instrument must have a distinct acoustic drive.');
for (const role of roles) {
  const band = bands[role];
  assert.notDeepEqual(resolveDepthDrive(makeContext(), role), resolveDepthDrive(makeContext({ [band]: .96 }), role),
    role + ' must respond to its assigned ' + band + ' signal.');
}
const roleById: Record<string, DepthAudioRole> = { dp_contour_relief: 'contour', dp_normal_hatch: 'hatch', dp_z_slices: 'slices', dp_voxel_towers: 'columns', dp_anaglyph_shift: 'anaglyph', dp_dof_dots: 'focus', dp_shadow_cast: 'shadow', dp_displacement_grid: 'displacement', dp_ambient_stipple: 'stipple', dp_refract_lens: 'refract' };
const renderers = [...DEPTH, ...DEPTH_EXTRA];
assert.equal(renderers.length, 10, 'All ten depth renderers must be registered.');
for (const [id, , , renderer] of renderers) {
  const role = roleById[id];
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [bands[role]]: .96 }),
    id + ' must change actual Canvas geometry under its assigned signal.');
}
console.log('Depth process tests passed: ten distinct acoustic fields and ten Canvas geometry checks.');
