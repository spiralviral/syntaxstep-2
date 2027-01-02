import type { VisualMode } from '../types';
import { VISUAL_STYLES } from './catalog';
import type { VisualCategory, VisualStyleMeta } from './catalogTypes';
import type { AudioMotion } from './audioMotion';
import type { StyleRenderCtx, AudioGeometryControls } from './styles/types';

type Band = 'bass' | 'low' | 'mid' | 'high' | 'air' | 'flux' | 'transient';
type Structure = keyof AudioGeometryControls;
type Archetype =
  | 'radial' | 'branching' | 'grid' | 'flow' | 'oscillatory' | 'fractured'
  | 'kinetic' | 'sculptural' | 'symbolic' | 'material' | 'scan' | 'dither'
  | 'fractal' | 'textile' | 'acoustic' | 'topographic' | 'optical' | 'orbital'
  | 'cellular' | 'mechanical' | 'electromagnetic' | 'telemetry' | 'crystalline' | 'biological';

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
  fractal: {
    branching: 'mid', splitting: 'flux', layering: 'high', erosion: 'transient',
    growth: 'low', deformation: 'mid', reconfiguration: 'air',
  },
  textile: {
    branching: 'low', splitting: 'mid', layering: 'high', erosion: 'high',
    growth: 'bass', deformation: 'air', reconfiguration: 'flux',
  },
  acoustic: {
    branching: 'low', splitting: 'mid', layering: 'air', erosion: 'low',
    growth: 'bass', deformation: 'high', reconfiguration: 'flux',
  },
  topographic: {
    branching: 'low', splitting: 'flux', layering: 'mid', erosion: 'high',
    growth: 'bass', deformation: 'air', reconfiguration: 'transient',
  },
  optical: {
    branching: 'high', splitting: 'air', layering: 'low', erosion: 'mid',
    growth: 'mid', deformation: 'high', reconfiguration: 'flux',
  },
  orbital: {
    branching: 'low', splitting: 'high', layering: 'mid', erosion: 'air',
    growth: 'bass', deformation: 'flux', reconfiguration: 'transient',
  },
  cellular: {
    branching: 'mid', splitting: 'high', layering: 'low', erosion: 'flux',
    growth: 'bass', deformation: 'air', reconfiguration: 'transient',
  },
  mechanical: {
    branching: 'low', splitting: 'transient', layering: 'mid', erosion: 'low',
    growth: 'bass', deformation: 'high', reconfiguration: 'flux',
  },
  electromagnetic: {
    branching: 'mid', splitting: 'air', layering: 'low', erosion: 'flux',
    growth: 'bass', deformation: 'high', reconfiguration: 'transient',
  },
  telemetry: {
    branching: 'high', splitting: 'transient', layering: 'mid', erosion: 'flux',
    growth: 'low', deformation: 'air', reconfiguration: 'high',
  },
  crystalline: {
    branching: 'mid', splitting: 'high', layering: 'air', erosion: 'flux',
    growth: 'bass', deformation: 'low', reconfiguration: 'transient',
  },
  biological: {
    branching: 'mid', splitting: 'transient', layering: 'air', erosion: 'low',
    growth: 'bass', deformation: 'mid', reconfiguration: 'flux',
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
  'Generative Systems': 'biological',
};

function hasAny(id: string, terms: string[]): boolean {
  return terms.some((term) => id.includes(term));
}


/** Resolve by the visual's actual form and material, not catalogue order or a hash. */
function resolveArchetype(id: string, label: string, description: string, category: VisualCategory): Archetype {
  const text = `${id} ${label} ${description}`.toLowerCase();
  if (id === 'blob_hunter') return 'telemetry';
  if (id === 'curl_smoke') return 'flow';
  if (id === 'latent_atlas') return 'electromagnetic';
  if (id === 'slice_scanner') return 'telemetry';
  if (id === 'schlieren') return 'optical';
  if (id === 'electron_scope') return 'scan';
  if (id === 'shape_migration') return 'sculptural';
  if (id === 'mycelium_volume') return 'biological';
  if (id === 'lenia_bestiary') return 'cellular';
  if (id === 'fractal_flame') return 'fractal';
  if (id === 'powder_chamber') return 'material';
  if (id === 'ct_stack') return 'scan';
  if (id === 'splat_dissolve') return 'material';
  if (id === 'voxel_decay') return 'fractured';
  if (id === 'cable_harness') return 'mechanical';
  if (id === 'rutt_etra_relief') return 'optical';
  if (id === 'exploded_assembly') return 'mechanical';
  if (id === 'fold_engine') return 'sculptural';
  if (id === 'mercury_studio') return 'optical';
  if (id === 'macroblock_rot') return 'fractured';
  if (id === 'time_cube') return 'fractured';
  if (id === 'monitor_loop') return 'fractured';
  if (id === 'stride_break') return 'fractured';
  if (id === 'machine_archaeology') return 'mechanical';
  if (id === 'circuit_organisms') return 'electromagnetic';
  if (id === 'mechanical_metamorphosis') return 'mechanical';
  if (id === 'fractured_architecture') return 'fractured';
  if (id === 'synthetic_nervous_system') return 'biological';
  if (hasAny(text, ['fracture', 'crack', 'tear', 'shard', 'glitch', 'dropout', 'corrupt', 'fault', 'stutter', 'datamosh'])) return 'fractured';
  if (hasAny(text, ['fractal', 'sierpinski', 'hilbert', 'dragon', 'turing', 'recursive', 'lsystem', 'mandelbrot'])) return 'fractal';
  if (hasAny(text, ['gear', 'clock', 'pendulum', 'shutter', 'escapement', 'zoetrope', 'pantograph', 'caliper', 'louvre', 'rotor'])) return 'mechanical';
  if (hasAny(text, ['weave', 'thread', 'stitch', 'loom', 'silk', 'braid', 'cloth', 'warp', 'weft', 'tapestry'])) return 'textile';
  if (hasAny(text, ['chladni', 'cymatic', 'waveguide', 'sonar', 'resonance', 'acoustic', 'harmonograph'])) return 'acoustic';
  if (hasAny(text, ['topo', 'contour', 'strata', 'canyon', 'dune', 'terrain', 'mountain', 'elevation', 'sediment'])) return 'topographic';
  if (hasAny(text, ['prism', 'lens', 'caustic', 'diffraction', 'moire', 'iris', 'refraction', 'anaglyph', 'parallax'])) return 'optical';
  if (hasAny(text, ['satellite', 'planet', 'orrery', 'orbit', 'eclipse', 'ephemeris', 'armillary'])) return 'orbital';
  if (hasAny(text, ['voronoi', 'honeycomb', 'foam', 'cellular', 'quadtree', 'tessellation', 'mosaic', 'cell '])) return 'cellular';
  if (hasAny(text, ['magnetic', 'dipole', 'plasma', 'corona', 'ferrofluid', 'electromagnetic'])) return 'electromagnetic';
  if (hasAny(text, ['radar', 'reticle', 'telemetry', 'gauge', 'seismo', 'eeg', 'ecg', 'vu wall', 'meter', 'microfilm', 'scanline'])) return 'telemetry';
  if (hasAny(text, ['crystal', 'quartz', 'geodesic', 'mineral', 'facet', 'octahedron', 'icosahedron'])) return 'crystalline';
  if (hasAny(text, ['leaf', 'venation', 'coral', 'filament', 'bough', 'neural', 'dna', 'palm', 'muscle', 'biological'])) return 'biological';
  if (hasAny(text, ['branch', 'tree', 'network', 'root', 'fork', 'delta'])) return 'branching';
  if (hasAny(text, ['radial', 'orbit', 'spiral', 'rose', 'vortex', 'ring', 'rosette', 'mandala', 'yantra'])) return 'radial';
  if (hasAny(text, ['grid', 'matrix', 'mesh', 'lattice', 'tile', 'board', 'maze', 'kene', 'jacquard'])) return 'grid';
  if (hasAny(text, ['flow', 'ripple', 'wave', 'tide', 'stream', 'river', 'wind', 'curl', 'swarm'])) return 'flow';
  if (hasAny(text, ['fft', 'spectrum', 'sonogram', 'waveform', 'scope', 'eq', 'cepstrum', 'lissajous', 'phase'])) return 'oscillatory';
  if (hasAny(text, ['monolith', 'tower', 'column', 'voxel', 'relief', 'surface', 'bottle', 'plinth'])) return 'sculptural';
  if (hasAny(text, ['tarot', 'rune', 'zodiac', 'astrolabe', 'alchemical', 'isotype', 'graphic score'])) return 'symbolic';
  if (hasAny(text, ['ink', 'sandpile', 'scratch', 'paint', 'paper', 'collage', 'marble', 'material'])) return 'material';
  if (hasAny(text, ['scan', 'barcode', 'qr', 'film', 'telegraph', 'reticle'])) return 'scan';
  if (hasAny(text, ['dither', 'halftone', 'bayer', 'noise', 'mezzotint', 'woodcut', 'atkinson'])) return 'dither';
  return CATEGORY_ARCHETYPES[category];
}

const STRUCTURE_CUES: Record<Structure, string[]> = {
  branching: ['branch', 'tree', 'leaf', 'vein', 'network', 'coral', 'filament', 'root', 'fork', 'delta'],
  splitting: ['fracture', 'crack', 'tear', 'shard', 'split', 'rupture', 'fault', 'fissure', 'break', 'separate'],
  layering: ['layer', 'stack', 'strata', 'ribbon', 'band', 'weave', 'fold', 'sheet', 'ridge', 'plate', 'overlap'],
  erosion: ['erode', 'sand', 'grain', 'scratch', 'etch', 'cut', 'crumble', 'abrasion', 'quarry', 'dune', 'weather'],
  growth: ['growth', 'bloom', 'expand', 'rise', 'accrete', 'grow', 'swell', 'crown', 'plasma', 'sprout'],
  deformation: ['warp', 'fold', 'bend', 'distort', 'shear', 'twist', 'refraction', 'curve', 'ripple', 'displace'],
  reconfiguration: ['rewire', 'flip', 'maze', 'tile', 'switch', 'morph', 'reshape', 'reconfigure', 'transition', 'transform'],
};

const BAND_CUES: Record<Band, string[]> = {
  bass: ['bass', 'sub', 'heavy', 'pressure', 'tower', 'monolith', 'mountain', 'foundation'],
  low: ['flow', 'wind', 'wave', 'ripple', 'tide', 'river', 'dune', 'stream', 'drift', 'pendulum'],
  mid: ['harmonic', 'geometry', 'grid', 'mesh', 'field', 'array', 'matrix', 'orbit', 'cell', 'chord'],
  high: ['grain', 'stipple', 'micro', 'fine', 'detail', 'texture', 'needle', 'tooth', 'peak', 'pixel', 'hatch'],
  air: ['cloud', 'mist', 'curtain', 'silk', 'bloom', 'plume', 'corona', 'light', 'atmosphere', 'veil'],
  flux: ['fracture', 'crack', 'fault', 'glitch', 'corrupt', 'tear', 'split', 'collapse', 'error'],
  transient: ['hit', 'strike', 'impact', 'snap', 'punch', 'strobe', 'kick', 'burst', 'spike', 'pulse', 'attack'],
};

function countCues(text: string, terms: string[]): number {
  return terms.reduce((count, term) => count + (text.includes(term) ? 1 : 0), 0);
}

const clamp = (value: number, min = 0, max = 1): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

function makeProfile(style: VisualStyleMeta): Profile {
  const { id, category, label, description } = style;
  const text = `${id} ${label} ${description}`.toLowerCase();
  const archetype = resolveArchetype(id, label, description, category);
  const baseGains: Record<Structure, number> = {
    branching: 0.82, splitting: 0.76, layering: 0.78, erosion: 0.64,
    growth: 0.88, deformation: 0.72, reconfiguration: 0.80,
  };
  const bands = { ...ARCHETYPES[archetype] };
  const gains = Object.fromEntries((Object.keys(baseGains) as Structure[]).map((axis) => {
    const formHits = countCues(text, STRUCTURE_CUES[axis]);
    const spectralHits = countCues(text, BAND_CUES[bands[axis]]);
    const gain = baseGains[axis] + Math.min(3, formHits) * 0.045 + Math.min(2, spectralHits) * 0.025;
    return [axis, Math.min(1.22, Math.max(0.58, gain))];
  })) as Record<Structure, number>;
  return { id, category, archetype, bands, gains };
}

const PROFILES = new Map<VisualMode, Profile>(
  VISUAL_STYLES.map((style) => [style.id, makeProfile(style)])
);

export function getStyleAudioProfile(id: VisualMode): Readonly<Profile> | undefined {
  return PROFILES.get(id);
}

export function getStyleAudioProfileCount(): number {
  return PROFILES.size;
}

/** Stable fingerprints of actual band routing and semantic gain calibration. */
export function getStyleAudioProfileSignatures(): string[] {
  return [...PROFILES.values()].map((profile) =>
    [profile.archetype, ...Object.values(profile.bands), ...Object.values(profile.gains).map((gain) => gain.toFixed(3))].join('|')
  );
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
 * Route bands through semantic form archetypes and per-design catalogue cues,
 * then apply musical phrase intent. No hash- or catalogue-order-driven routing.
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
