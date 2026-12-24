import type { VisualMode } from '../types';
import { VISUAL_STYLES } from './catalog';
import type { VisualCategory } from './catalogTypes';
import type { AudioMotion } from './audioMotion';
import type { StyleRenderCtx, AudioGeometryControls } from './styles/types';

type Band = 'bass' | 'low' | 'mid' | 'high' | 'air' | 'flux' | 'transient';
type Structure = keyof AudioGeometryControls;
type Archetype =
  | 'radial'
  | 'branching'
  | 'grid'
  | 'flow'
  | 'oscillatory'
  | 'fractured'
  | 'kinetic'
  | 'sculptural'
  | 'symbolic'
  | 'material'
  | 'scan'
  | 'dither';

interface Profile {
  id: VisualMode;
  category: VisualCategory;
  archetype: Archetype;
  bands: Record<Structure, Band>;
  gains: Record<Structure, number>;
}

const ARCHETYPES: Record<Archetype, Record<Structure, Band>> = {
  radial: {
    branching: 'mid', splitting: 'high', layering: 'mid', erosion: 'low',
    growth: 'bass', deformation: 'high', reconfiguration: 'flux',
  },
  branching: {
    branching: 'mid', splitting: 'transient', layering: 'high', erosion: 'flux',
    growth: 'low', deformation: 'bass', reconfiguration: 'mid',
  },
  grid: {
    branching: 'mid', splitting: 'high', layering: 'mid', erosion: 'flux',
    growth: 'low', deformation: 'air', reconfiguration: 'transient',
  },
  flow: {
    branching: 'low', splitting: 'high', layering: 'air', erosion: 'mid',
    growth: 'low', deformation: 'bass', reconfiguration: 'flux',
  },
  oscillatory: {
    branching: 'mid', splitting: 'transient', layering: 'high', erosion: 'low',
    growth: 'mid', deformation: 'low', reconfiguration: 'air',
  },
  fractured: {
    branching: 'high', splitting: 'flux', layering: 'low', erosion: 'transient',
    growth: 'high', deformation: 'mid', reconfiguration: 'transient',
  },
  kinetic: {
    branching: 'low', splitting: 'transient', layering: 'mid', erosion: 'low',
    growth: 'bass', deformation: 'high', reconfiguration: 'flux',
  },
  sculptural: {
    branching: 'mid', splitting: 'high', layering: 'mid', erosion: 'low',
    growth: 'bass', deformation: 'high', reconfiguration: 'air',
  },
  symbolic: {
    branching: 'mid', splitting: 'transient', layering: 'high', erosion: 'low',
    growth: 'mid', deformation: 'air', reconfiguration: 'flux',
  },
  material: {
    branching: 'low', splitting: 'high', layering: 'mid', erosion: 'flux',
    growth: 'bass', deformation: 'mid', reconfiguration: 'air',
  },
  scan: {
    branching: 'high', splitting: 'transient', layering: 'high', erosion: 'flux',
    growth: 'mid', deformation: 'low', reconfiguration: 'air',
  },
  dither: {
    branching: 'high', splitting: 'flux', layering: 'mid', erosion: 'high',
    growth: 'low', deformation: 'transient', reconfiguration: 'air',
  },
};

const CATEGORY_ARCHETYPES: Record<VisualCategory, Archetype> = {
  Core: 'radial',
  'Scan & Code': 'scan',
  Oscilloscope: 'oscillatory',
  Geometric: 'radial',
  'Lattice & Grid': 'grid',
  'Field & Flow': 'flow',
  Spectral: 'oscillatory',
  'Glitch & Data': 'fractured',
  Sculptural: 'sculptural',
  Symbolic: 'symbolic',
  'Kené & Tribal': 'grid',
  Dither: 'dither',
  Syntax: 'branching',
  Entheo: 'radial',
  Kinetic: 'kinetic',
  Material: 'material',
  'Build Arc': 'branching',
  'Moiré': 'radial',
  Texture: 'material',
  Depth: 'sculptural',
};

function hasAny(id: string, terms: string[]): boolean {
  return terms.some((term) => id.includes(term));
}

/** Prefer structural meaning in a style ID; otherwise use its authored catalogue family. */
function resolveArchetype(id: string, category: VisualCategory): Archetype {
  if (hasAny(id, ['fracture', 'crack', 'tear', 'shard', 'glitch', 'dropout', 'corrupt', 'fault', 'stutter', 'datamosh'])) return 'fractured';
  if (hasAny(id, ['gear', 'clock', 'pendulum', 'shutter', 'escapement', 'zoetrope', 'pantograph', 'caliper'])) return 'kinetic';
  if (hasAny(id, ['branch', 'tree', 'leaf', 'venation', 'network', 'coral', 'filament', 'bough', 'lsystem', 'neural'])) return 'branching';
  if (hasAny(id, ['radial', 'orbit', 'spiral', 'rose', 'orrery', 'vortex', 'ring', 'rosette', 'mandala', 'yantra'])) return 'radial';
  if (hasAny(id, ['grid', 'matrix', 'mesh', 'lattice', 'tile', 'board', 'weave', 'maze', 'kene', 'jacquard'])) return 'grid';
  if (hasAny(id, ['flow', 'ripple', 'wave', 'tide', 'dune', 'stream', 'river', 'wind', 'curl', 'swarm'])) return 'flow';
  if (hasAny(id, ['fft', 'spectrum', 'sonogram', 'waveform', 'scope', 'eq', 'cepstrum', 'lissajous', 'phase'])) return 'oscillatory';
  if (hasAny(id, ['monolith', 'tower', 'column', 'terrain', 'voxel', 'relief', 'canyon', 'surface', 'bottle'])) return 'sculptural';
  if (hasAny(id, ['tarot', 'rune', 'zodiac', 'astrolabe', 'alchemical', 'isotype', 'graphic_score'])) return 'symbolic';
  if (hasAny(id, ['ink', 'sandpile', 'scratch', 'paint', 'paper', 'collage', 'stitch', 'marble', 'material'])) return 'material';
  if (hasAny(id, ['scan', 'radar', 'barcode', 'qr_', 'film', 'telegraph', 'microfilm', 'reticle'])) return 'scan';
  if (hasAny(id, ['dither', 'halftone', 'bayer', 'noise', 'mezzotint', 'woodcut', 'atkinson'])) return 'dither';
  return CATEGORY_ARCHETYPES[category];
}

function makeProfile(id: VisualMode, category: VisualCategory): Profile {
  const archetype = resolveArchetype(id, category);
  const gains: Record<Structure, number> = {
    branching: 0.82,
    splitting: 0.76,
    layering: 0.78,
    erosion: 0.64,
    growth: 0.88,
    deformation: 0.72,
    reconfiguration: 0.80,
  };
  return { id, category, archetype, bands: ARCHETYPES[archetype], gains };
}

const PROFILES = new Map<VisualMode, Profile>(
  VISUAL_STYLES.map((style) => [style.id, makeProfile(style.id, style.category)])
);

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

export function getStyleAudioProfile(id: VisualMode): Readonly<Profile> | undefined {
  return PROFILES.get(id);
}

export function getStyleAudioProfileCount(): number {
  return PROFILES.size;
}

/** Useful for diagnostics; shared signatures are intentional for shared archetypes. */
export function getStyleAudioProfileSignatures(): string[] {
  return [...PROFILES.values()].map((profile) => profile.archetype);
}

function applyPhraseToMotion(
  profile: Profile,
  motion: AudioMotion,
  phrase: NonNullable<StyleRenderCtx['choreography']>
): void {
  const add = (axis: Structure, amount: number) => {
    const band = profile.bands[axis];
    motion[band] = clamp(motion[band] + amount, 0, 1);
  };
  const reduce = (axis: Structure, factor: number) => {
    const band = profile.bands[axis];
    motion[band] = clamp(motion[band] * factor, 0, 1);
  };
  const energy = phrase.intensity * 0.12 + phrase.tension * 0.14;
  switch (phrase.kind) {
    case 'build':
      add('growth', 0.14 + energy);
      add('branching', 0.08 + energy * 0.65);
      add('layering', energy * 0.45);
      motion.movement = clamp(motion.movement + 0.08 + phrase.tension * 0.10);
      break;
    case 'drop':
      add('splitting', 0.18 + phrase.transientDensity * 0.20);
      add('reconfiguration', 0.18 + phrase.contrast * 0.16);
      add('deformation', 0.10 + energy * 0.55);
      motion.flux = clamp(motion.flux + 0.12 + phrase.contrast * 0.16);
      motion.transient = clamp(motion.transient + 0.16 + phrase.transientDensity * 0.18);
      motion.movement = clamp(motion.movement + 0.16 + phrase.tension * 0.12);
      break;
    case 'peak':
      add('layering', 0.12 + energy * 0.5);
      add('growth', energy * 0.35);
      motion.energy = clamp(motion.energy + 0.08);
      break;
    case 'breakdown':
      add('erosion', 0.12 + (1 - phrase.intensity) * 0.14);
      reduce('growth', 0.58);
      reduce('layering', 0.66);
      motion.movement = clamp(motion.movement * 0.62);
      break;
    case 'release':
      add('erosion', 0.10 + phrase.contrast * 0.14);
      reduce('growth', 0.76);
      reduce('splitting', 0.68);
      motion.transient = clamp(motion.transient * 0.72);
      break;
    case 'intro':
      reduce('growth', 0.72);
      reduce('layering', 0.76);
      motion.movement = clamp(motion.movement * 0.72);
      break;
    case 'outro':
      add('erosion', 0.10);
      reduce('growth', 0.62);
      reduce('layering', 0.72);
      motion.movement = clamp(motion.movement * 0.65);
      break;
    default:
      motion.movement = clamp(motion.movement + 0.02);
      break;
  }
}

function applyPhraseChoreography(
  geometry: AudioGeometryControls,
  rc: StyleRenderCtx
): { complexity: number; density: number; energyFlux: number; phaseOffset: number } {
  const phrase = rc.choreography;
  if (!phrase) return { complexity: 0, density: 0, energyFlux: 0, phaseOffset: 0 };

  const amount = phrase.intensity * 0.22 + phrase.tension * 0.28;
  const boundary = phrase.boundary * (0.35 + phrase.contrast * 0.45);
  switch (phrase.kind) {
    case 'build':
      geometry.growth += 0.22 + amount * 0.35;
      geometry.branching += 0.16 + amount * 0.28;
      geometry.layering += amount * 0.20;
      return { complexity: amount * 0.12, density: amount * 0.10, energyFlux: boundary * 0.2, phaseOffset: boundary * 0.12 };
    case 'drop':
      geometry.splitting += 0.28 + boundary * 0.34;
      geometry.reconfiguration += 0.30 + amount * 0.32;
      geometry.deformation += 0.18 + phrase.transientDensity * 0.24;
      return { complexity: 0.10 + amount * 0.16, density: 0.08 + phrase.transientDensity * 0.12, energyFlux: 0.18 + boundary * 0.40, phaseOffset: boundary * 0.32 };
    case 'peak':
      geometry.layering += 0.22 + amount * 0.24;
      geometry.growth += amount * 0.14;
      return { complexity: amount * 0.13, density: amount * 0.16, energyFlux: phrase.flux * 0.16, phaseOffset: 0 };
    case 'breakdown':
      geometry.erosion += 0.22 + (1 - phrase.intensity) * 0.28;
      geometry.growth *= 0.60;
      geometry.layering *= 0.72;
      return { complexity: -0.12, density: -0.14, energyFlux: 0, phaseOffset: -0.08 };
    case 'release':
      geometry.erosion += 0.14 + phrase.contrast * 0.24;
      geometry.splitting *= 0.72;
      return { complexity: -0.06, density: -0.08, energyFlux: 0, phaseOffset: -0.05 };
    case 'intro':
      geometry.growth *= 0.72;
      geometry.layering *= 0.76;
      return { complexity: -0.08, density: -0.08, energyFlux: 0, phaseOffset: boundary * 0.08 };
    case 'outro':
      geometry.erosion += 0.12;
      geometry.growth *= 0.62;
      return { complexity: -0.10, density: -0.12, energyFlux: 0, phaseOffset: -0.08 };
    default:
      geometry.deformation += amount * 0.08;
      return { complexity: 0, density: 0, energyFlux: 0, phaseOffset: 0 };
  }
}

/**
 * Route spectral bands through semantic style archetypes, then apply the current
 * musical passage as a second layer of structural intent. No arbitrary per-ID
 * hash rotation: related designs may share the same authored response family.
 */
export function resolveStyleAudioControls<T extends StyleRenderCtx>(id: VisualMode, rc: T): T {
  const profile = PROFILES.get(id);
  if (!profile) return rc;

  const motion: AudioMotion = { ...rc.motion };
  if (rc.choreography) applyPhraseToMotion(profile, motion, rc.choreography);
  const geometry = Object.fromEntries(
    (Object.keys(profile.bands) as Structure[]).map((axis) => [
      axis,
      clamp(motion[profile.bands[axis]] * profile.gains[axis], 0, 1.6),
    ])
  ) as unknown as AudioGeometryControls;

  const phrase = applyPhraseChoreography(geometry, rc);
  const sustained = motion.energy * 0.18 + motion.movement * 0.10;
  const transient = Math.max(motion.flux * 0.55, motion.transient * 0.72);
  const structuralBuild = geometry.growth * 0.30 + geometry.branching * 0.18 + geometry.layering * 0.20;
  const microStructure = geometry.deformation * 0.16 + geometry.splitting * 0.16 + geometry.reconfiguration * 0.12;

  return {
    ...rc,
    motion,
    geometry,
    complexity: clamp(rc.complexity + structuralBuild * 0.34 + sustained * 0.12 + phrase.complexity, 0, 1.8),
    density: clamp(rc.density + microStructure * 0.30 + transient * 0.08 + phrase.density, 0, 1.8),
    phase: rc.phase + motion.phase * 0.18 + motion.movement * 0.08 + phrase.phaseOffset,
    energyFlux: clamp(rc.energyFlux + transient * 0.18 + sustained * 0.08 + phrase.energyFlux, 0, 1),
  };
}
