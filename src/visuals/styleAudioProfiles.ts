import type { VisualMode } from '../types';
import { VISUAL_STYLES } from './catalog';
import type { VisualCategory } from './catalogTypes';
import type { AudioMotion } from './audioMotion';
import type { StyleRenderCtx } from './styles/types';

type Band = 'bass' | 'low' | 'mid' | 'high' | 'air' | 'flux' | 'transient';
type Structure = 'branching' | 'splitting' | 'layering' | 'erosion' | 'growth' | 'deformation' | 'reconfiguration';
type Profile = {
  structureBands: Record<Structure, Band>;
  structureGains: Record<Structure, number>;
  id: VisualMode;
  category: VisualCategory;
  growthBand: Band;
  detailBand: Band;
  phaseBand: Band;
  spreadBand: Band;
  eventBand: Band;
  growthGain: number;
  detailGain: number;
  phaseGain: number;
  spreadGain: number;
  eventGain: number;
};

const BANDS: Band[] = ['bass', 'low', 'mid', 'high', 'air', 'flux', 'transient'];
const BASE: Record<VisualCategory, Pick<Profile, 'growthBand' | 'detailBand' | 'phaseBand' | 'spreadBand' | 'eventBand'>> = {
  Core: { growthBand: 'bass', detailBand: 'high', phaseBand: 'mid', spreadBand: 'air', eventBand: 'flux' },
  'Scan & Code': { growthBand: 'mid', detailBand: 'high', phaseBand: 'air', spreadBand: 'low', eventBand: 'flux' },
  Oscilloscope: { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'air', eventBand: 'transient' },
  Geometric: { growthBand: 'bass', detailBand: 'mid', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  'Lattice & Grid': { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  'Field & Flow': { growthBand: 'low', detailBand: 'mid', phaseBand: 'bass', spreadBand: 'air', eventBand: 'transient' },
  Spectral: { growthBand: 'high', detailBand: 'mid', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  'Glitch & Data': { growthBand: 'high', detailBand: 'flux', phaseBand: 'mid', spreadBand: 'low', eventBand: 'transient' },
  Sculptural: { growthBand: 'bass', detailBand: 'mid', phaseBand: 'low', spreadBand: 'high', eventBand: 'flux' },
  Symbolic: { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'air', eventBand: 'transient' },
  'Kené & Tribal': { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  Dither: { growthBand: 'high', detailBand: 'mid', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  Syntax: { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'bass', eventBand: 'transient' },
  Entheo: { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  Kinetic: { growthBand: 'low', detailBand: 'high', phaseBand: 'mid', spreadBand: 'air', eventBand: 'transient' },
  Material: { growthBand: 'bass', detailBand: 'mid', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  'Build Arc': { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'bass', eventBand: 'flux' },
  'Moiré': { growthBand: 'mid', detailBand: 'high', phaseBand: 'low', spreadBand: 'air', eventBand: 'flux' },
  Texture: { growthBand: 'low', detailBand: 'high', phaseBand: 'mid', spreadBand: 'air', eventBand: 'transient' },
  Depth: { growthBand: 'bass', detailBand: 'high', phaseBand: 'mid', spreadBand: 'low', eventBand: 'flux' },
};

function hashId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function includesAny(id: string, words: string[]): boolean {
  return words.some((word) => id.includes(word));
}

function makeProfile(id: VisualMode, category: VisualCategory): Profile {
  const hash = hashId(id);
  const base = { ...BASE[category] };
  // Semantic geometry wins over category defaults: growth systems branch,
  // fractured systems split, radial systems accrete, and mechanisms articulate.
  if (includesAny(id, ['branch', 'tree', 'leaf', 'venation', 'network', 'coral', 'filament', 'bough'])) {
    base.growthBand = 'mid'; base.detailBand = 'high'; base.phaseBand = 'low'; base.eventBand = 'flux';
  } else if (includesAny(id, ['fracture', 'crack', 'tear', 'shard', 'glitch', 'dropout', 'corrupt', 'fault'])) {
    base.growthBand = 'high'; base.detailBand = 'flux'; base.phaseBand = 'mid'; base.eventBand = 'transient';
  } else if (includesAny(id, ['radial', 'orbit', 'spiral', 'rose', 'orrery', 'vortex', 'ring', 'rosette'])) {
    base.growthBand = 'bass'; base.detailBand = 'mid'; base.phaseBand = 'low'; base.spreadBand = 'air';
  } else if (includesAny(id, ['grid', 'matrix', 'mesh', 'lattice', 'tile', 'board', 'weave', 'maze'])) {
    base.growthBand = 'mid'; base.detailBand = 'high'; base.phaseBand = 'low'; base.spreadBand = 'air';
  } else if (includesAny(id, ['gear', 'clock', 'pendulum', 'shutter', 'kinetic', 'escapement'])) {
    base.growthBand = 'low'; base.detailBand = 'high'; base.phaseBand = 'mid'; base.eventBand = 'transient';
  } else if (includesAny(id, ['tower', 'monolith', 'column', 'terrain', 'voxel', 'relief', 'canyon'])) {
    base.growthBand = 'bass'; base.detailBand = 'mid'; base.phaseBand = 'low'; base.spreadBand = 'air';
  } else if (includesAny(id, ['fft', 'spectrum', 'sonogram', 'waveform', 'scope', 'eq', 'cepstrum'])) {
    base.growthBand = 'high'; base.detailBand = 'mid'; base.phaseBand = 'low'; base.eventBand = 'flux';
  } else if (includesAny(id, ['flow', 'ripple', 'wave', 'tide', 'dune', 'stream', 'river', 'wind'])) {
    base.growthBand = 'low'; base.detailBand = 'mid'; base.phaseBand = 'bass'; base.spreadBand = 'air';
  }

  // A small per-design rotation prevents same-category presets from sharing a
  // fixed band assignment. Keep semantic primary roles while varying secondary
  // channels and the amount of structural response.
  const rotate = (band: Band, offset: number): Band => {
    const index = BANDS.indexOf(band);
    return BANDS[(index + (hash % 3) + offset) % BANDS.length];
  };
  const unit = (shift: number): number => ((hash >>> shift) & 1023) / 1023;
  const growthBand = base.growthBand;
  const structureNames: Structure[] = ['branching', 'splitting', 'layering', 'erosion', 'growth', 'deformation', 'reconfiguration'];
  const structureBands = Object.fromEntries(structureNames.map((name, index) => [
    name, BANDS[(hash + index * 2 + Math.floor(hash / 7)) % BANDS.length]
  ])) as Record<Structure, Band>;
  const structureGains = Object.fromEntries(structureNames.map((name, index) => [
    name, 0.32 + unit((index * 7) % 22) * 0.92
  ])) as Record<Structure, number>;
  const detailBand = rotate(base.detailBand, 1);
  const phaseBand = rotate(base.phaseBand, 2);
  const spreadBand = rotate(base.spreadBand, 3);
  const eventBand = base.eventBand;
  return {
    id, category, growthBand, detailBand, phaseBand, spreadBand, eventBand, structureBands, structureGains,
    growthGain: 0.34 + unit(0) * 0.34,
    detailGain: 0.24 + unit(10) * 0.38,
    phaseGain: 0.62 + unit(20) * 0.72,
    spreadGain: 0.18 + unit(5) * 0.32,
    eventGain: 0.22 + unit(15) * 0.46,
  };
}

const PROFILES = new Map<VisualMode, Profile>(
  VISUAL_STYLES.map((style) => [style.id, makeProfile(style.id, style.category)])
);

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

export function getStyleAudioProfile(id: VisualMode): Readonly<Profile> | undefined {
  return PROFILES.get(id);
}

export function getStyleAudioProfileCount(): number {
  return PROFILES.size;
}

export function getStyleAudioProfileSignatures(): string[] {
  return [...PROFILES.values()].map((profile) =>
    [profile.growthBand, profile.detailBand, profile.phaseBand, profile.spreadBand, profile.eventBand,
      profile.growthGain.toFixed(4), profile.detailGain.toFixed(4), profile.phaseGain.toFixed(4),
      profile.spreadGain.toFixed(4), profile.eventGain.toFixed(4),
      ...Object.entries(profile.structureBands).flatMap(([key, band]) => [key, band, profile.structureGains[key as Structure].toFixed(4)])].join('|')
  );
}

/**
 * Route independent spectral bands into each renderer's own structural controls.
 * No canvas-wide transform is applied: each preset consumes these values through
 * its existing subdivision, strand-count, spacing, and phase geometry.
 */
export function resolveStyleAudioControls<T extends StyleRenderCtx>(id: VisualMode, rc: T): T {
  const profile = PROFILES.get(id);
  if (!profile) return rc;
  const motion: AudioMotion = rc.motion;
  const growth = motion[profile.growthBand];
  const detail = motion[profile.detailBand];
  const phaseDrive = motion[profile.phaseBand];
  const spread = motion[profile.spreadBand];
  const event = Math.max(motion[profile.eventBand], motion.flux * 0.55, motion.transient * 0.7);
  const structuralBuild = growth * profile.growthGain + detail * profile.detailGain * 0.72;
  const microStructure = detail * profile.detailGain + spread * profile.spreadGain;
  const geometry = Object.fromEntries(
    (Object.keys(profile.structureBands) as Structure[]).map((name) => [
      name, Math.max(0, Math.min(1.6, motion[profile.structureBands[name]] * profile.structureGains[name]))
    ])
  ) as Record<Structure, number>;
  const phaseOffset = (phaseDrive * 0.42 + motion.flux * 0.3 + motion.movement * 0.2) * profile.phaseGain;
  return {
    ...rc,
    geometry,
    complexity: clamp(rc.complexity + structuralBuild * 0.62 + event * profile.eventGain * 0.16, 0, 1.8),
    density: clamp(rc.density + microStructure * 0.36 + event * profile.eventGain * 0.12, 0, 1.8),
    phase: rc.phase + phaseOffset,
    energyFlux: clamp(rc.energyFlux + event * profile.eventGain * 0.35, 0, 1),
  };
}
