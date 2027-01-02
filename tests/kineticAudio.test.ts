import assert from 'node:assert/strict';
import type { StyleRenderCtx } from '../src/visuals/styles/types';
import { resolveKineticPhase, type KineticPhaseRole } from '../src/visuals/styles/kineticAudio';
import { resolveOscilloscopePhase, type OscilloscopePhaseRole } from '../src/visuals/styles/oscilloscopeAudio';
import { drawAztecBullseye, drawPdf417Stack, drawDataMatrixGrid } from '../src/visuals/styles/scanCode2';
import { drawMagstripeFlux } from '../src/visuals/styles/scanCode3';
import { resolveFieldFlowPhase, type FieldFlowRole } from '../src/visuals/styles/fieldFlowAudio';
import { drawCurlFlowfield, drawMoireInterference, drawMagneticDipoles, drawStringHarp, drawOrbitalOrrery } from '../src/visuals/styles/fieldFlow';
import { resolveFieldDynamicsPhase, type FieldDynamicsRole } from '../src/visuals/styles/fieldDynamicsAudio';
import { drawGravityStreams, drawSolarCorona, drawWeatherIsobars, drawTwinVortex, drawAcousticWavefront, drawWindTunnel, drawStarStream, drawDoublePendulum, drawPendulumWave } from '../src/visuals/styles/fieldFlow2';
import { resolveFieldMaterialPhase, type FieldMaterialRole } from '../src/visuals/styles/fieldMaterialAudio';
import { resolveLatticePhase, type LatticeAudioRole } from '../src/visuals/styles/latticeAudio';
import { resolveDitherPhase, type DitherAudioRole } from '../src/visuals/styles/ditherAudio';
import { resolveSyntaxPhase, type SyntaxAudioRole } from '../src/visuals/styles/syntaxAudio';
import { resolveMaterialDrive, type MaterialProcessRole } from '../src/visuals/styles/materialAudio';
import { resolveArcProcessDrive, type ArcProcessRole } from '../src/visuals/styles/arcAudio';
import { PINS } from '../src/visuals/styles/pins';
import { MOIRE, resolveMoireDrive } from '../src/visuals/styles/moire';
import { drawLsystemSyntaxTree, drawParseAstChoreography, drawBnfRailroadSyntax, drawBraidGroupDance } from '../src/visuals/styles/syntaxAutomataGrammar';
import { drawTuringTapeHelix, drawMarkovStateOrbit, drawLangtonAntSwarm, drawPetriTokenNet, drawElementaryRuleCylinder, drawSortingNetworkBars } from '../src/visuals/styles/syntaxAutomataMachines';
import { drawAtkinsonWaveField, drawFloydSteinbergTorus, drawBayerOrderedRelief, drawBlueNoiseCaustics, drawRiemersmaHilbertDither, drawStochasticFmVortex, drawClusteredRosettePress, drawWoodcutBurinDither, drawMezzotintRockerField, drawHalftoneMorphMask } from '../src/visuals/styles/ditherOptics';
import { drawVoronoiCells, drawHalftoneDots, drawHexHoneycomb } from '../src/visuals/styles/lattice';
import { drawCairoPentagons, drawOpartWaves } from '../src/visuals/styles/lattice2';
import { drawHilbertCurve, drawDragonFractal, drawTriangleMesh, drawKagomeLattice, drawMoireGrid, drawDotWaveMatrix, drawPlusCrossField, drawCellularCoral } from '../src/visuals/styles/lattice3';
import { drawNeuralWeb, drawBoidsSwarm, drawLightningArcs, drawSandDunes, drawPlasmaFilaments, drawPulsarJets, drawFerrofluidCrown, drawVelocityRain } from '../src/visuals/styles/fieldFlow3';
import {
  drawMaurerRose, drawLorenzOrbit, drawFourierEpicycles, drawZModRing,
  drawEcgTelemetry, drawRosslerRibbon, drawButterflyCurve, drawTorusKnotScope,
} from '../src/visuals/styles/oscilloscope2';
import {
  drawTheodolitePrismDance, drawMoebiusGearTrain, drawPantographTraceArm,
  drawCaliperIrisShutter, drawAcousticLevitator,
} from '../src/visuals/styles/kineticMechanisms';
import {
  drawZoetropeSlotWheel, drawWavePendulumLoom, drawOrbitsEpitrochoid,
  drawSplitMirrorPrism, drawChronophotoRunner,
} from '../src/visuals/styles/kineticMotionStudies';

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
  beat: { build: 0.2, kick: false, snare: false, hat: false, newBeat: false, isDrop: false },
  frame: { subPulse: 0.2, tonePulse: 0.3, clickPulse: 0.1, bytePulse: 0.15, subEnergy: 0.25, noisePulse: 0.18, phaseCorrelation: 0.1 },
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

class TestPath2D {
  constructor(private readonly calls: string[]) {}
  moveTo(x: number, y: number) { this.calls.push(`M${x.toFixed(4)},${y.toFixed(4)}`); }
  lineTo(x: number, y: number) { this.calls.push(`L${x.toFixed(4)},${y.toFixed(4)}`); }
  arc(x: number, y: number, r: number, start: number, end: number) {
    this.calls.push(`A${x.toFixed(4)},${y.toFixed(4)},${r.toFixed(4)},${start.toFixed(4)},${end.toFixed(4)}`);
  }
  rect(x: number, y: number, width: number, height: number) {
    this.calls.push(`R${x.toFixed(4)},${y.toFixed(4)},${width.toFixed(4)},${height.toFixed(4)}`);
  }
  closePath() { this.calls.push('Z'); }
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number) { this.calls.push(`Q${cpx.toFixed(4)},${cpy.toFixed(4)},${x.toFixed(4)},${y.toFixed(4)}`); }
}
const pathCalls: string[] = [];
Object.defineProperty(globalThis, 'Path2D', {
  configurable: true,
  value: class extends TestPath2D { constructor() { super(pathCalls); } },
});
function renderTrace(
  renderer: (rc: StyleRenderCtx) => void,
  overrides: Record<string, number> = {},
  phase = 1.25,
): string {
  const calls: string[] = [];
  const ctx = new Proxy({}, {
    get: (_target, key) => (...args: unknown[]) => {
      calls.push(`${String(key)}(${args.map((value) => typeof value === 'number' ? value.toFixed(4) : String(value)).join(',')})`);
    },
    set: (_target, key, value) => {
      calls.push(`${String(key)}=${String(value)}`);
      return true;
    },
  }) as CanvasRenderingContext2D;
  pathCalls.length = 0;
  const rc = {
    ctx, mx: 0, my: 0, w: 960, h: 540, s: 1, vectorScale: 1, seedOffset: 17,
    complexity: 0.7, density: 0.6, energyFlux: 0.2, phase, currentStep: 0,
    patch: { visual: { automataRule: 110 } },
    frame: {
      spectrum: Uint8Array.from({ length: 256 }, (_, i) => Math.round(110 + 55 * Math.sin(i * 0.071) + 35 * Math.cos(i * 0.023))),
      leftTime: Float32Array.from({ length: 256 }, (_, i) => Math.sin(i * 0.08)),
      rightTime: Float32Array.from({ length: 256 }, (_, i) => Math.cos(i * 0.07)),
      subPulse: 0.2, tonePulse: 0.3, clickPulse: 0.1, bytePulse: 0.15,
      phaseCorrelation: 0.1, subEnergy: 0.25, midEnergy: 0.3, highEnergy: 0.35, lastRatio: 0.2, spectralCentroid: 0.35, noisePulse: 0.18,
    },
    motion: { ...neutralMotion, ...overrides },
    beat: { phase: 0.25, beatInBar: 0, beatsPerBar: 4, bar: 0, isDrop: false, build: 0.2, newBeat: false, newBar: false, kick: false, snare: false, hat: false },
    memory: <T,>(init: () => T): T => init(),
    dtScale: 1,
    isPlaying: true,
    reducedMotion: false,
    geometry: {
      branching: 0.1, splitting: 0.2, layering: 0.3, erosion: 0.1,
      growth: 0.4, deformation: 0.25, reconfiguration: 0.15,
    },
    pal: { bg: '#000000', fg: '#ffffff', fgHigh: '#ffffff', accent: '#ff3030' },
  } as unknown as StyleRenderCtx;
  renderer(rc);
  return JSON.stringify({ calls, paths: pathCalls });
}
const renderedMechanisms: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['walker', drawTheodolitePrismDance, 'low'],
  ['gear train', drawMoebiusGearTrain, 'bass'],
  ['pantograph', drawPantographTraceArm, 'mid'],
  ['iris', drawCaliperIrisShutter, 'bass'],
  ['levitator', drawAcousticLevitator, 'high'],
  ['zoetrope', drawZoetropeSlotWheel, 'high'],
  ['loom', drawWavePendulumLoom, 'low'],
  ['epitrochoid', drawOrbitsEpitrochoid, 'mid'],
  ['prism', drawSplitMirrorPrism, 'air'],
  ['chronophoto', drawChronophotoRunner, 'movement'],
];
for (const [name, renderer, band] of renderedMechanisms) {
  const neutral = renderTrace(renderer);
  const driven = renderTrace(renderer, { [band]: 0.96 });
  assert.notEqual(driven, neutral,
    `${name} must change actual Canvas drawing commands when its assigned ${band} band changes.`);
}

const scopeRoles: OscilloscopePhaseRole[] = [
  'maurer-rose', 'lorenz', 'fourier', 'z-mod', 'ecg', 'rossler', 'butterfly', 'torus-knot',
];
const scopeSignatures = scopeRoles.map((role) => resolveOscilloscopePhase(context(), role).toFixed(6));
assert.equal(new Set(scopeSignatures).size, scopeRoles.length,
  'Mathematical and signal instruments must not share one phase signature.');
const scopeBand: Record<OscilloscopePhaseRole, string> = {
  'maurer-rose': 'mid', lorenz: 'low', fourier: 'mid', 'z-mod': 'stereo',
  ecg: 'transient', rossler: 'flux', butterfly: 'high', 'torus-knot': 'bass',
};
for (const role of scopeRoles) {
  const band = scopeBand[role];
  assert.ok(
    resolveOscilloscopePhase(context({ [band]: 0.96 }), role) >
      resolveOscilloscopePhase(context(), role) + 0.04,
    `${role} must respond to its assigned ${band} signal.`,
  );
}
const renderedScopes: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['Maurer Rose', drawMaurerRose, 'mid'],
  ['Lorenz orbit', drawLorenzOrbit, 'low'],
  ['Fourier epicycles', drawFourierEpicycles, 'mid'],
  ['Z-mod ring', drawZModRing, 'stereo'],
  ['ECG telemetry', drawEcgTelemetry, 'transient'],
  ['Rössler ribbon', drawRosslerRibbon, 'flux'],
  ['Butterfly curve', drawButterflyCurve, 'high'],
  ['Torus knot', drawTorusKnotScope, 'bass'],
];
for (const [name, renderer, band] of renderedScopes) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    `${name} must change its actual drawing geometry when ${band} changes.`);
}
for (const [name, renderer] of [
  ['Aztec', drawAztecBullseye],
  ['PDF417', drawPdf417Stack],
  ['DataMatrix', drawDataMatrixGrid],
] as const) {
  assert.equal(renderTrace(renderer, {}, 1.25), renderTrace(renderer, {}, 9.75),
    name + ' encoded cells must remain stable while the readout phase advances.');
}
console.log('Scan & Code tests passed: encoded payload geometry remains stable across readout phase.');
assert.notEqual(renderTrace(drawMagstripeFlux, {}, 1.25), renderTrace(drawMagstripeFlux, {}, 9.75),
  'Magstripe read-head geometry must move without changing the stored domain pattern.');

const fieldRoles: FieldFlowRole[] = ['vector-field', 'moire', 'dipole', 'strings', 'contour', 'orrery'];
const fieldSignatures = fieldRoles.map((role) => resolveFieldFlowPhase(context(), role).toFixed(6));
assert.equal(new Set(fieldSignatures).size, fieldRoles.length,
  'Each field system must have a distinct audio phase response.');
const fieldBands: Record<FieldFlowRole, string> = {
  'vector-field': 'low', moire: 'high', dipole: 'bass',
  strings: 'transient', contour: 'movement', orrery: 'mid',
};
for (const role of fieldRoles) {
  const band = fieldBands[role];
  assert.ok(resolveFieldFlowPhase(context({ [band]: 0.96 }), role) >
    resolveFieldFlowPhase(context(), role) + 0.04,
  role + ' must respond to its assigned ' + band + ' control.');
}
const fieldRenderers: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['Vector Flow Field', drawCurlFlowfield, 'low'],
  ['Moiré Interference', drawMoireInterference, 'high'],
  ['Magnetic Dipoles', drawMagneticDipoles, 'bass'],
  ['String Harp', drawStringHarp, 'transient'],
  ['Orbital Orrery', drawOrbitalOrrery, 'mid'],
];
for (const [name, renderer, band] of fieldRenderers) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    name + ' must change actual Canvas drawing commands when its assigned ' + band + ' band changes.');
}
console.log('Field & Flow tests passed: six distinct drivers and five renderer-level geometry checks.');

const dynamicsRoles: FieldDynamicsRole[] = [
  'gravity', 'corona', 'isobars', 'vortex', 'wavefront',
  'wind-tunnel', 'star-stream', 'double-pendulum', 'pendulum-wave',
];
const dynamicsSignatures = dynamicsRoles.map((role) => resolveFieldDynamicsPhase(context(), role).toFixed(6));
assert.equal(new Set(dynamicsSignatures).size, dynamicsRoles.length,
  'Gravity, plasma, weather, fluid, wave and pendulum systems need distinct phase signatures.');
const dynamicsBands: Record<FieldDynamicsRole, string> = {
  gravity: 'bass', corona: 'air', isobars: 'low', vortex: 'low',
  wavefront: 'transient', 'wind-tunnel': 'high', 'star-stream': 'flux',
  'double-pendulum': 'flux', 'pendulum-wave': 'movement',
};
for (const role of dynamicsRoles) {
  const band = dynamicsBands[role];
  assert.ok(resolveFieldDynamicsPhase(context({ [band]: 0.96 }), role) >
    resolveFieldDynamicsPhase(context(), role) + 0.04,
  role + ' must respond to its assigned ' + band + ' signal.');
}
const dynamicsRenderers: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['Gravity Streams', drawGravityStreams, 'bass'],
  ['Solar Corona', drawSolarCorona, 'air'],
  ['Weather Isobars', drawWeatherIsobars, 'low'],
  ['Twin Vortex', drawTwinVortex, 'low'],
  ['Acoustic Wavefront', drawAcousticWavefront, 'transient'],
  ['Wind Tunnel', drawWindTunnel, 'high'],
  ['Star Stream', drawStarStream, 'flux'],
  ['Double Pendulum', drawDoublePendulum, 'flux'],
  ['Pendulum Wave', drawPendulumWave, 'movement'],
];
for (const [name, renderer, band] of dynamicsRenderers) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    name + ' must change actual Canvas geometry when its assigned ' + band + ' band changes.');
}
console.log('Field dynamics tests passed: nine distinct drivers and nine renderer-level geometry checks.');

const materialRoles: FieldMaterialRole[] = [
  'neural', 'boids', 'lightning', 'tectonic', 'dunes',
  'filaments', 'pulsar', 'ferrofluid', 'rain',
];
const materialSignatures = materialRoles.map((role) => resolveFieldMaterialPhase(context(), role).toFixed(6));
assert.equal(new Set(materialSignatures).size, materialRoles.length,
  'Neural, swarm, electrical, tectonic and material fields must retain distinct phase signatures.');
const materialBands: Record<FieldMaterialRole, string> = {
  neural: 'transient', boids: 'stereo', lightning: 'flux', tectonic: 'bass',
  dunes: 'low', filaments: 'air', pulsar: 'transient', ferrofluid: 'bass', rain: 'movement',
};
for (const role of materialRoles) {
  const band = materialBands[role];
  assert.ok(resolveFieldMaterialPhase(context({ [band]: 0.96 }), role) >
    resolveFieldMaterialPhase(context(), role) + 0.04,
  role + ' must respond to its assigned ' + band + ' signal.');
}
const materialRenderers: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['Neural Web', drawNeuralWeb, 'transient'],
  ['Boids Swarm', drawBoidsSwarm, 'stereo'],
  ['Lightning Arcs', drawLightningArcs, 'flux'],
  ['Sand Dunes', drawSandDunes, 'low'],
  ['Plasma Filaments', drawPlasmaFilaments, 'air'],
  ['Pulsar Jets', drawPulsarJets, 'transient'],
  ['Ferrofluid Crown', drawFerrofluidCrown, 'bass'],
  ['Velocity Rain', drawVelocityRain, 'movement'],
];
for (const [name, renderer, band] of materialRenderers) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    name + ' must change actual Canvas geometry when its assigned ' + band + ' band changes.');
}
console.log('Field material tests passed: nine distinct drivers and eight renderer-level geometry checks.');

const latticeRoles: LatticeAudioRole[] = [
  'voronoi', 'halftone', 'honeycomb', 'cairo', 'op-art',
  'hilbert', 'dragon', 'mesh', 'kagome', 'moire',
  'dot-wave', 'cross-field', 'coral',
];
const latticeSignatures = latticeRoles.map((role) => resolveLatticePhase(context(), role).toFixed(6));
assert.equal(new Set(latticeSignatures).size, latticeRoles.length,
  'Each lattice construction must have a distinct continuous-audio response.');
const latticeBands: Record<LatticeAudioRole, string> = {
  voronoi: 'movement', halftone: 'bass', honeycomb: 'low', cairo: 'mid',
  'op-art': 'bass', hilbert: 'flux', dragon: 'high', mesh: 'stereo',
  kagome: 'low', moire: 'high', 'dot-wave': 'transient',
  'cross-field': 'flux', coral: 'low',
};
for (const role of latticeRoles) {
  const band = latticeBands[role];
  assert.ok(resolveLatticePhase(context({ [band]: 0.96 }), role) >
    resolveLatticePhase(context(), role) + 0.04,
  role + ' must respond to its assigned ' + band + ' signal.');
}
const latticeRenderers: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['Voronoi Cells', drawVoronoiCells, 'movement'],
  ['Halftone Dots', drawHalftoneDots, 'bass'],
  ['Hex Honeycomb', drawHexHoneycomb, 'low'],
  ['Cairo Pentagons', drawCairoPentagons, 'mid'],
  ['Op-Art Waves', drawOpartWaves, 'bass'],
  ['Hilbert Curve', drawHilbertCurve, 'flux'],
  ['Dragon Fractal', drawDragonFractal, 'high'],
  ['Triangle Mesh', drawTriangleMesh, 'stereo'],
  ['Kagome Lattice', drawKagomeLattice, 'low'],
  ['Crossed Moire Grid', drawMoireGrid, 'high'],
  ['Dot Wave Matrix', drawDotWaveMatrix, 'transient'],
  ['Plus Cross Field', drawPlusCrossField, 'flux'],
  ['Cellular Coral', drawCellularCoral, 'low'],
];
for (const [name, renderer, band] of latticeRenderers) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    name + ' must change actual Canvas geometry when its assigned ' + band + ' band changes.');
}
console.log('Lattice tests passed: 13 distinct drivers and 12 renderer-level geometry checks.');

const ditherRoles: DitherAudioRole[] = [
  'atkinson', 'torus', 'bayer', 'blue-noise', 'hilbert',
  'fm-vortex', 'rosette', 'burin', 'mezzotint', 'morph-mask',
];
const ditherSignatures = ditherRoles.map((role) => resolveDitherPhase(context(), role).toFixed(6));
assert.equal(new Set(ditherSignatures).size, ditherRoles.length,
  'Each print process must retain a distinct continuous-audio signature.');
const ditherBands: Record<DitherAudioRole, string> = {
  atkinson: 'transient', torus: 'bass', bayer: 'high', 'blue-noise': 'air',
  hilbert: 'flux', 'fm-vortex': 'high', rosette: 'mid', burin: 'mid',
  mezzotint: 'flux', 'morph-mask': 'high',
};
for (const role of ditherRoles) {
  const band = ditherBands[role];
  assert.ok(resolveDitherPhase(context({ [band]: 0.96 }), role) >
    resolveDitherPhase(context(), role) + 0.04,
  role + ' must respond to its assigned ' + band + ' signal.');
}
const ditherRenderers: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['Atkinson Diffusion', drawAtkinsonWaveField, 'transient'],
  ['Floyd-Steinberg Torus', drawFloydSteinbergTorus, 'bass'],
  ['Bayer Ordered Relief', drawBayerOrderedRelief, 'high'],
  ['Blue-Noise Caustics', drawBlueNoiseCaustics, 'air'],
  ['Hilbert Stipple', drawRiemersmaHilbertDither, 'flux'],
  ['FM Vortex Screen', drawStochasticFmVortex, 'high'],
  ['Clustered Rosette', drawClusteredRosettePress, 'mid'],
  ['Burin Engraving', drawWoodcutBurinDither, 'mid'],
  ['Mezzotint Rocker', drawMezzotintRockerField, 'flux'],
  ['Halftone Morph Mask', drawHalftoneMorphMask, 'high'],
];
for (const [name, renderer, band] of ditherRenderers) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    name + ' must change actual Canvas drawing commands when its assigned ' + band + ' signal changes.');
}
console.log('Dither and print tests passed: ten distinct drivers and ten renderer-level geometry checks.');

const syntaxRoles: SyntaxAudioRole[] = [
  'lsystem', 'ast', 'railroad', 'braid', 'turing',
  'markov', 'langton', 'petri', 'cellular', 'sorting',
];
const syntaxSignatures = syntaxRoles.map((role) => resolveSyntaxPhase(context(), role).toFixed(6));
assert.equal(new Set(syntaxSignatures).size, syntaxRoles.length,
  'Each formal/computational system must retain a distinct audio signature.');
const syntaxBands: Record<SyntaxAudioRole, string> = {
  lsystem: 'low', ast: 'transient', railroad: 'high', braid: 'stereo',
  turing: 'flux', markov: 'mid', langton: 'low', petri: 'transient',
  cellular: 'high', sorting: 'flux',
};
for (const role of syntaxRoles) {
  const band = syntaxBands[role];
  assert.ok(resolveSyntaxPhase(context({ [band]: 0.96 }), role) >
    resolveSyntaxPhase(context(), role) + 0.04,
  role + ' must respond to its assigned ' + band + ' signal.');
}
const syntaxRenderers: Array<[string, (rc: StyleRenderCtx) => void, string]> = [
  ['L-System Tree', drawLsystemSyntaxTree, 'low'],
  ['AST Choreography', drawParseAstChoreography, 'transient'],
  ['BNF Railroad', drawBnfRailroadSyntax, 'high'],
  ['Artin Braid', drawBraidGroupDance, 'stereo'],
  ['Turing Tape', drawTuringTapeHelix, 'flux'],
  ['Markov State Orbit', drawMarkovStateOrbit, 'mid'],
  ['Langton Ant Swarm', drawLangtonAntSwarm, 'low'],
  ['Petri Token Net', drawPetriTokenNet, 'transient'],
  ['Elementary CA Cylinder', drawElementaryRuleCylinder, 'high'],
  ['Sorting Network', drawSortingNetworkBars, 'flux'],
];
for (const [name, renderer, band] of syntaxRenderers) {
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    name + ' must change actual Canvas output when its assigned ' + band + ' signal changes.');
}
console.log('Formal systems tests passed: ten distinct drivers and ten renderer-level geometry checks.');

const materialProcessRoles: MaterialProcessRole[] = [
  'drip', 'crackle', 'shibori', 'scratch', 'stitch', 'cut-grid', 'scrawl',
  'string-loom', 'plumage', 'louvre', 'growth-rings', 'tall-grass', 'quarry', 'velvet',
];
const materialDriveSignatures = materialProcessRoles.map((role) => JSON.stringify(resolveMaterialDrive(context(), role)));
assert.equal(new Set(materialDriveSignatures).size, materialProcessRoles.length,
  'Each material process must retain its own force, growth and pulse profile.');
const materialDriveBands: Record<MaterialProcessRole, string> = {
  drip: 'bass', crackle: 'flux', shibori: 'stereo', scratch: 'high',
  stitch: 'mid', 'cut-grid': 'transient', scrawl: 'movement',
  'string-loom': 'stereo', plumage: 'air', louvre: 'mid',
  'growth-rings': 'low', 'tall-grass': 'air', quarry: 'bass', velvet: 'low',
};
for (const role of materialProcessRoles) {
  const band = materialDriveBands[role];
  const neutral = resolveMaterialDrive(context(), role);
  const driven = resolveMaterialDrive(context({ [band]: 0.96 }), role);
  assert.ok(driven.growth > neutral.growth + 0.04,
    role + ' must grow under its assigned ' + band + ' force.');
}
console.log('Material process tests passed: 14 distinct force profiles and assigned-band growth checks.');

const arcProcessRoles: ArcProcessRole[] = [
  'growth', 'venation', 'frost', 'maze', 'circuit',
  'reaction', 'attractor', 'fracture', 'packing', 'ribbons',
];
const arcProcessSignatures = arcProcessRoles.map((role) => JSON.stringify(resolveArcProcessDrive(context(), role)));
assert.equal(new Set(arcProcessSignatures).size, arcProcessRoles.length,
  'Each morphogenesis system must have a distinct physical/acoustic force profile.');
const arcProcessBands: Record<ArcProcessRole, string> = {
  growth: 'low', venation: 'stereo', frost: 'high', maze: 'transient',
  circuit: 'flux', reaction: 'centroid', attractor: 'bass',
  fracture: 'bass', packing: 'centroid', ribbons: 'movement',
};
for (const role of arcProcessRoles) {
  const band = arcProcessBands[role];
  const neutral = resolveArcProcessDrive(context(), role);
  const driven = resolveArcProcessDrive(context({ [band]: 0.96 }), role);
  assert.ok(driven.advance > neutral.advance + 0.04,
    role + ' must advance under its assigned ' + band + ' signal.');
}
assert.notEqual(
  resolveArcProcessDrive(context({ bass: 0.96 }), 'fracture').branch,
  resolveArcProcessDrive(context({ bass: 0.96 }), 'growth').branch,
  'A bass transient must not produce the same branching response in differential growth and crack propagation.',
);
console.log('Morphogenesis tests passed: ten distinct process forces and assigned-band advance checks.');

const pinBands: Record<string, string> = {
  pin_vortex: 'low', pin_tide: 'bass', pin_studs: 'high', pin_fur: 'flux',
  pin_craters: 'bass', pin_mandala: 'mid', pin_eye: 'high', pin_hatch: 'stereo',
  pin_cross: 'high', pin_tower: 'bass',
};
const pinRenderers = PINS.filter(([id]) => Object.hasOwn(pinBands, id));
assert.equal(pinRenderers.length, 10, 'The first ten pin-board presets must be present.');
for (const [id, , , renderer] of pinRenderers) {
  const band = pinBands[id];
  assert.notEqual(renderTrace(renderer), renderTrace(renderer, { [band]: 0.96 }),
    id + ' must alter actual pin geometry under its own ' + band + ' signal.');
}
console.log('Pin-board tests passed: ten presets have distinct assigned-band geometry responses.');

const moireBands: Record<string, string> = {
  mo_twin_rings: 'bass', mo_cross_grid: 'high', mo_fans: 'air',
  mo_vortex: 'mid', mo_halftone: 'centroid', mo_liquid: 'movement',
  mo_box_orbit: 'low', mo_zone_plate: 'high', mo_red_tide: 'bass', mo_iris: 'stereo',
};
const moireRenderers = MOIRE.filter(([id]) => id in moireBands);
assert.equal(moireRenderers.length, 10, 'All ten interference systems must be registered.');
for (const [id, , , renderer] of moireRenderers) {
  const band = moireBands[id];
  const neutral = renderTrace(renderer);
  const driven = renderTrace(renderer, { [band]: 0.96 });
  assert.notEqual(driven, neutral,
    id + ' must change actual grating geometry under its assigned ' + band + ' signal.');
}
const moireRoles = ['rings', 'grid', 'fans', 'vortex', 'halftone', 'liquid', 'boxes', 'zone', 'tide', 'iris'] as const;
const moireSignatures = moireRoles.map((role) => JSON.stringify(resolveMoireDrive(context(), role)));
assert.equal(new Set(moireSignatures).size, moireRoles.length,
  'Each interference system must retain a distinct spectral drive.');
console.log('Interference tests passed: ten role-specific grating drivers and ten Canvas geometry checks.');
