import { INSTRUMENTS } from '../instruments';
import { SYNTHESIS_RECIPES } from '../synthesisRecipes';

export type InstrumentFamily =
  | 'kick'
  | 'snare'
  | 'hat'
  | 'percussion'
  | 'sub'
  | 'bass'
  | 'chord'
  | 'lead'
  | 'pad'
  | 'texture';

export interface SoundLayer {
  id: string;
  role: 'transient' | 'body' | 'sub' | 'harmonics' | 'air' | 'sample';
  sourceType: 'oscillator' | 'noise' | 'fm' | 'sample';
  waveform?: OscillatorType;
  tuneSemitones: number;
  detuneCents?: number;
  gain: number;
  decaySec: number;
  sampleId?: string;
  sampleFamily?: InstrumentFamily;
}

export interface InstrumentDefinition {
  id: string;
  label: string;
  family: InstrumentFamily;
  source: 'procedural' | 'sample' | 'hybrid';
  layers: SoundLayer[];
  envelope: {
    attack: number;
    decay: number;
    sustain: number;
    release: number;
  };
  filter: {
    type: BiquadFilterType;
    cutoffHz: number;
    resonance: number;
    envelopeAmount: number;
  };
  modulation: Array<{ target: 'pitch' | 'cutoff' | 'amp'; rateHz: number; depth: number }>;
  articulation: string[];
  stereoRole: 'mono' | 'narrow' | 'wide';
  tags: string[];
  drive?: number;
}

function inferFamilyFromLegacy(id: string): InstrumentFamily {
  if (['rhodes', 'piano', 'organ', 'brass'].includes(id)) return 'chord';
  if (id === 'pad') return 'pad';
  if (['shaker', 'ride', 'rim', 'cowbell'].includes(id)) return 'percussion';
  if (['crackle', 'zap', 'vox'].includes(id)) return 'texture';
  return 'lead';
}

const RECIPE_IDS = new Set(Object.keys(SYNTHESIS_RECIPES));
const LEGACY_WRAPPED: InstrumentDefinition[] = Object.entries(INSTRUMENTS)
  .filter(([id]) => !RECIPE_IDS.has(id))
  .map(([id, inst]) => {
  const family = inferFamilyFromLegacy(id);
  const layers: SoundLayer[] = [];
  if (inst.osc) {
    inst.osc.forEach(([wave, mult, detune = 0], idx) => {
      layers.push({
        id: id + '-osc-' + idx,
        role: idx === 0 ? 'body' : 'harmonics',
        sourceType: inst.fm ? 'fm' : 'oscillator',
        waveform: wave,
        tuneSemitones: Math.round(12 * Math.log2(Math.max(0.125, mult))),
        detuneCents: detune,
        gain: inst.gain,
        decaySec: inst.d,
      });
    });
  }
  if (inst.noise) {
    layers.push({
      id: id + '-noise',
      role: 'transient',
      sourceType: 'noise',
      tuneSemitones: 0,
      gain: inst.gain,
      decaySec: inst.d,
    });
  }

  return {
    id,
    label: inst.label,
    family,
    source: 'procedural',
    layers,
    envelope: {
      attack: inst.a ?? 0.004,
      decay: inst.d,
      sustain: family === 'pad' ? 0.65 : 0.0,
      release: family === 'pad' ? 0.45 : Math.min(0.25, inst.d * 0.4),
    },
    filter: {
      type: inst.noise?.[0] ?? 'lowpass',
      cutoffHz: inst.noise?.[1] ?? inst.cut ?? 12000,
      resonance: inst.q ?? 0.8,
      envelopeAmount: inst.env ? inst.env - 1 : 0,
    },
    modulation: inst.vib ? [{ target: 'pitch', rateHz: inst.vib, depth: 0.015 }] : [],
    articulation: inst.chord ? ['stab', 'sustained'] : ['normal', 'accent', 'legato'],
    stereoRole: family === 'pad' ? 'wide' : family === 'chord' ? 'narrow' : 'mono',
    tags: ['legacy', family],
    drive: inst.drive,
  };
});

const RECIPE_WRAPPED: InstrumentDefinition[] = Object.values(SYNTHESIS_RECIPES).map((recipe): InstrumentDefinition => ({
  id: recipe.id, label: recipe.label, family: recipe.family, source: 'procedural',
  layers: recipe.layers.map((layer, index) => ({
    id: recipe.id + '-' + layer.id,
    role: layer.kind === 'noise' ? 'transient' : index === 0 ? 'body' : 'harmonics',
    sourceType: layer.kind === 'noise' ? 'noise' : layer.fmIndex ? 'fm' : 'oscillator',
    waveform: layer.waveform,
    tuneSemitones: Math.round(12 * Math.log2(Math.max(0.125, layer.ratio))),
    detuneCents: layer.detuneCents, gain: layer.gain, decaySec: layer.decaySec,
  })),
  envelope: recipe.envelope,
  filter: { type: recipe.filter.type, cutoffHz: recipe.filter.cutoffHz,
    resonance: recipe.filter.q, envelopeAmount: recipe.filter.envelopeAmount },
  modulation: recipe.filter.modulationHz
    ? [{ target: 'cutoff', rateHz: recipe.filter.modulationHz, depth: recipe.filter.modulationDepth ?? 0 }]
    : [],
  articulation: recipe.articulation, stereoRole: recipe.stereoRole, tags: recipe.tags, drive: recipe.drive,
}));

export const INSTRUMENT_CATALOG: InstrumentDefinition[] = [
  ...LEGACY_WRAPPED,
  ...RECIPE_WRAPPED,
  {
    id: 'kick-tight',
    label: 'Tight Club Kick',
    family: 'kick',
    source: 'hybrid',
    layers: [
      { id: 'kick-click', role: 'transient', sourceType: 'noise', tuneSemitones: 0, gain: 0.28, decaySec: 0.018 },
      { id: 'kick-body', role: 'body', sourceType: 'oscillator', waveform: 'triangle', tuneSemitones: 0, gain: 0.72, decaySec: 0.14 },
      { id: 'kick-sub', role: 'sub', sourceType: 'oscillator', waveform: 'sine', tuneSemitones: -12, gain: 0.85, decaySec: 0.24 },
      { id: 'kick-sample', role: 'sample', sourceType: 'sample', sampleFamily: 'kick', tuneSemitones: 0, gain: 0.5, decaySec: 0.52 },
    ],
    envelope: { attack: 0.002, decay: 0.52, sustain: 0, release: 0.04 },
    filter: { type: 'lowpass', cutoffHz: 4200, resonance: 0.7, envelopeAmount: 0.3 },
    modulation: [],
    articulation: ['accent', 'normal'],
    stereoRole: 'mono',
    tags: ['punchy', 'tight', 'club'],
  },
  {
    id: 'kick-808-warm',
    label: 'Warm 808 Kick',
    family: 'kick',
    source: 'procedural',
    layers: [
      { id: 'k808-click', role: 'transient', sourceType: 'noise', tuneSemitones: 0, gain: 0.16, decaySec: 0.014 },
      { id: 'k808-sub', role: 'sub', sourceType: 'oscillator', waveform: 'sine', tuneSemitones: 0, gain: 0.92, decaySec: 0.52 },
    ],
    envelope: { attack: 0.002, decay: 0.52, sustain: 0, release: 0.08 },
    filter: { type: 'lowpass', cutoffHz: 900, resonance: 0.8, envelopeAmount: 0.2 },
    modulation: [],
    articulation: ['accent', 'normal', 'slide'],
    stereoRole: 'mono',
    tags: ['warm', 'deep', 'hip-hop'],
  },
  {
    id: 'snare-layered',
    label: 'Layered Crisp Snare',
    family: 'snare',
    source: 'hybrid',
    layers: [
      { id: 'sn-snap', role: 'transient', sourceType: 'noise', tuneSemitones: 0, gain: 0.36, decaySec: 0.025 },
      { id: 'sn-body', role: 'body', sourceType: 'oscillator', waveform: 'triangle', tuneSemitones: 0, gain: 0.45, decaySec: 0.085 },
      { id: 'sn-wire', role: 'air', sourceType: 'noise', tuneSemitones: 0, gain: 0.52, decaySec: 0.18 },
      { id: 'sn-sample', role: 'sample', sourceType: 'sample', sampleFamily: 'snare', tuneSemitones: 0, gain: 0.58, decaySec: 0.34 },
    ],
    envelope: { attack: 0.001, decay: 0.34, sustain: 0, release: 0.03 },
    filter: { type: 'highpass', cutoffHz: 180, resonance: 0.7, envelopeAmount: 0 },
    modulation: [],
    articulation: ['accent', 'normal', 'ghost'],
    stereoRole: 'narrow',
    tags: ['crisp', 'layered', 'punchy'],
  },
  {
    id: 'hat-crisp',
    label: 'Crisp Metallic Hat',
    family: 'hat',
    source: 'hybrid',
    layers: [
      { id: 'ht-metal', role: 'harmonics', sourceType: 'oscillator', waveform: 'square', tuneSemitones: 0, gain: 0.24, decaySec: 0.05 },
      { id: 'ht-air', role: 'air', sourceType: 'noise', tuneSemitones: 0, gain: 0.34, decaySec: 0.06 },
      { id: 'ht-sample', role: 'sample', sourceType: 'sample', sampleId: 'hat-closed-01', tuneSemitones: 0, gain: 0.62, decaySec: 0.58 },
    ],
    envelope: { attack: 0.001, decay: 0.58, sustain: 0, release: 0.02 },
    filter: { type: 'highpass', cutoffHz: 6800, resonance: 1.0, envelopeAmount: 0 },
    modulation: [],
    articulation: ['closed', 'open', 'accent'],
    stereoRole: 'narrow',
    tags: ['crisp', 'metallic', 'tight'],
  },
  {
    id: 'sub-clean',
    label: 'Clean Mono Sub',
    family: 'sub',
    source: 'procedural',
    layers: [
      { id: 'sub-fund', role: 'sub', sourceType: 'oscillator', waveform: 'sine', tuneSemitones: 0, gain: 0.9, decaySec: 0.35 },
    ],
    envelope: { attack: 0.004, decay: 0.32, sustain: 0.65, release: 0.06 },
    filter: { type: 'lowpass', cutoffHz: 240, resonance: 0.7, envelopeAmount: 0 },
    modulation: [],
    articulation: ['normal', 'accent', 'slide'],
    stereoRole: 'mono',
    tags: ['clean', 'deep', 'mono'],
  },
  {
    id: 'bass-reese-layered',
    label: 'Layered Reese Bass',
    family: 'bass',
    source: 'procedural',
    layers: [
      { id: 'rs-sub', role: 'sub', sourceType: 'oscillator', waveform: 'sine', tuneSemitones: 0, gain: 0.65, decaySec: 0.4 },
      { id: 'rs-saw-l', role: 'harmonics', sourceType: 'oscillator', waveform: 'sawtooth', tuneSemitones: 0, detuneCents: -16, gain: 0.34, decaySec: 0.4 },
      { id: 'rs-saw-r', role: 'harmonics', sourceType: 'oscillator', waveform: 'sawtooth', tuneSemitones: 0, detuneCents: 16, gain: 0.34, decaySec: 0.4 },
    ],
    envelope: { attack: 0.008, decay: 0.35, sustain: 0.75, release: 0.09 },
    filter: { type: 'lowpass', cutoffHz: 950, resonance: 1.8, envelopeAmount: 0.5 },
    modulation: [{ target: 'cutoff', rateHz: 1.8, depth: 0.25 }],
    articulation: ['normal', 'accent', 'slide'],
    stereoRole: 'narrow',
    tags: ['dark', 'dnb', 'layered'],
  },
  {
    id: 'bass-rolling-psy',
    label: 'Rolling Psy Bass',
    family: 'bass',
    source: 'procedural',
    layers: [
      { id: 'psy-sub', role: 'sub', sourceType: 'oscillator', waveform: 'sine', tuneSemitones: 0, gain: 0.52, decaySec: 0.14 },
      { id: 'psy-saw', role: 'harmonics', sourceType: 'oscillator', waveform: 'sawtooth', tuneSemitones: 0, gain: 0.48, decaySec: 0.14 },
    ],
    envelope: { attack: 0.002, decay: 0.14, sustain: 0.15, release: 0.03 },
    filter: { type: 'lowpass', cutoffHz: 680, resonance: 3.2, envelopeAmount: 2.2 },
    modulation: [],
    articulation: ['staccato', 'accent', 'sidechained'],
    stereoRole: 'mono',
    tags: ['rolling', 'tight', 'psytrance'],
  },
  {
    id: 'texture-grain-air',
    label: 'Airy Grain Texture',
    family: 'texture',
    source: 'procedural',
    layers: [
      { id: 'tx-air', role: 'air', sourceType: 'noise', tuneSemitones: 0, gain: 0.22, decaySec: 1.8 },
    ],
    envelope: { attack: 0.4, decay: 1.6, sustain: 0.5, release: 0.6 },
    filter: { type: 'bandpass', cutoffHz: 2400, resonance: 1.6, envelopeAmount: 0.2 },
    modulation: [{ target: 'cutoff', rateHz: 0.22, depth: 0.35 }],
    articulation: ['sustained'],
    stereoRole: 'wide',
    tags: ['atmosphere', 'wide', 'texture'],
  },
];

export function getInstrumentDefinition(id: string): InstrumentDefinition | undefined {
  return INSTRUMENT_CATALOG.find((inst) => inst.id === id);
}

export function listInstrumentsByFamily(family: InstrumentFamily): InstrumentDefinition[] {
  return INSTRUMENT_CATALOG.filter((inst) => inst.family === family);
}
