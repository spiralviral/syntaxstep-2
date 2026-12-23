import type { GenreProfile } from './genreTypes';

const MINOR = [1, 1.0595, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2];
const DORIAN = [1, 1.1225, 1.1892, 1.3348, 1.4983, 1.6818, 1.7818, 2];
const MAJOR = [1, 1.1225, 1.2599, 1.3348, 1.4983, 1.6818, 1.8877, 2];
const PHRYGIAN = [1, 1.0595, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2];
const BLUES = [1, 1.1892, 1.3348, 1.4142, 1.4983, 1.7818, 2, 2.3784];
const PARTIALS = [1, 1.0625, 1.125, 1.25, 1.3333, 1.5, 1.6667, 2];

const DEFAULT_VOICE: GenreProfile['voice'] = {
  subHz: [40, 54], subDecay: [180, 360], subDrop: [42, 84], subDrive: [0.16, 0.42],
  hatRate: 0.24, percHz: [260, 620], leadHz: [220, 587], leadGlide: [25, 100],
  leadCut: [1500, 5200], leadLevel: 0.28, arpHz: [196, 440], arpRate: 2,
  arpCut: [1300, 4200], arpLevel: 0.28, sfxLevel: 0.22, grainLevel: 0.18,
  byteLevel: 0.08, droneLevel: 0.14, bitcrush: [12, 16], delayMix: 0.22,
  reverbMix: 0.24, mutation: 3, hatRatchetProb: 0.16,
};

type NewGenre = Pick<GenreProfile,
  'id' | 'label' | 'family' | 'note' | 'bpmRange' | 'swingRange' | 'kits' |
  'ratios' | 'visuals' | 'skeleton' | 'titles'
> & {
  voice?: Partial<GenreProfile['voice']>;
  percModes?: GenreProfile['percModes'];
  leadWaves?: GenreProfile['leadWaves'];
  arpWaves?: GenreProfile['arpWaves'];
  arpDirs?: GenreProfile['arpDirs'];
  sfxModes?: GenreProfile['sfxModes'];
};

function defineGenre(spec: NewGenre): GenreProfile {
  return {
    ...spec,
    stepCount: 32,
    percModes: spec.percModes ?? ['conga', 'cowbell', 'stab'],
    leadWaves: spec.leadWaves ?? ['sawtooth', 'triangle'],
    arpWaves: spec.arpWaves ?? ['sawtooth', 'square'],
    arpDirs: spec.arpDirs ?? ['up', 'updown', 'random'],
    sfxModes: spec.sfxModes ?? ['riser', 'laser', 'down'],
    voice: { ...DEFAULT_VOICE, ...spec.voice },
  };
}

/** Additional catalogue identities with distinct tempo, rhythm, harmony and sound profiles. */
export const GENRES_C: GenreProfile[] = [
  defineGenre({
    id: 'synthpop', label: 'Synthpop', family: 'Pop & Songcraft',
    note: 'Sequenced synth bass, bright hooks & verse/chorus lift',
    bpmRange: [108, 128], swingRange: [0, 8], kits: ['707', '909', 'synth'],
    ratios: MAJOR, visuals: ['vector', 'mo_liquid', 'tx_spiral', 'pin_tide'],
    skeleton: {
      kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14],
      noise: [4, 12], perc: [3, 11], lead: [0, 4, 8, 12], arp: [0, 2, 4, 6, 8, 10, 12, 14],
      sfx: [0, 15], grain: [4, 12], byte: [],
    },
    voice: {
      subHz: [46, 56], subDecay: [180, 300], subDrop: [48, 78], subDrive: [0.12, 0.26],
      leadHz: [330, 784], leadGlide: [12, 36], leadCut: [3200, 7800], leadLevel: 0.34,
      arpHz: [261, 523], arpRate: 2, arpCut: [2800, 6800], arpLevel: 0.36,
      sfxLevel: 0.18, grainLevel: 0.1, delayMix: 0.28, reverbMix: 0.3, mutation: 1, hatRatchetProb: 0.06,
    },
    titles: ['Neon Avenue', 'Glass Hearts', 'Digital Romance', 'Blue Telephone', 'After the Rain', 'Satellite Love', 'Soft Focus', 'Night Transit', 'Electric Youth', 'Parallel Lines'],
  }),
  defineGenre({
    id: 'hyperpop', label: 'Hyperpop', family: 'Pop & Songcraft',
    note: 'Maximal pop hooks, clipped drums, extreme pitch & saturation',
    bpmRange: [140, 178], swingRange: [0, 12], kits: ['808', '404', 'synth'],
    ratios: MAJOR, visuals: ['barcode', 'automata', 'living_network', 'vector'],
    skeleton: {
      kick: [0, 3, 7, 10, 14], snare: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      noise: [2, 6, 10, 14], perc: [1, 5, 9, 13], lead: [0, 3, 6, 9, 12, 15],
      arp: [0, 2, 4, 6, 8, 10, 12, 14], sfx: [3, 7, 11, 15], grain: [0, 4, 8, 12], byte: [2, 6, 10, 14],
    },
    voice: {
      subHz: [38, 52], subDecay: [90, 240], subDrop: [68, 128], subDrive: [0.5, 0.82],
      hatRate: 0.82, percHz: [440, 1500], leadHz: [440, 1100], leadGlide: [8, 42],
      leadCut: [3200, 9000], leadLevel: 0.34, arpHz: [330, 880], arpRate: 4,
      arpCut: [2600, 9000], arpLevel: 0.34, sfxLevel: 0.38, grainLevel: 0.36, byteLevel: 0.34,
      bitcrush: [5, 11], delayMix: 0.26, reverbMix: 0.22, mutation: 12, hatRatchetProb: 0.62,
    },
    titles: ['Angel.exe', 'Sugar Crash', 'Chrome Halo', 'Pink Static', 'Perfect Error', 'Plastic Heaven', 'Pixel Tears', 'Heartware', 'Hyperreal', 'Too Much Feeling'],
  }),
  defineGenre({
    id: 'experimental-hip-hop', label: 'Experimental Hip-Hop', family: 'Hip-Hop & Bounce',
    note: 'Sample collisions, abrasive edits, odd pockets & hard cuts',
    bpmRange: [78, 116], swingRange: [0, 24], kits: ['404', '808', 'synth'],
    ratios: BLUES, visuals: ['barcode', 'scrawl', 'automata', 'sandpile'],
    percModes: ['cowbell', 'conga', 'stab'], leadWaves: ['sawtooth', 'triangle'],
    skeleton: {
      kick: [0, 3, 7, 10, 14], snare: [4, 11, 14], hat: [0, 2, 3, 6, 8, 9, 12, 14, 15],
      noise: [1, 5, 9, 13], perc: [2, 5, 10, 15], lead: [0, 5, 9, 13],
      arp: [0, 3, 7, 11, 14], sfx: [0, 6, 12, 15], grain: [1, 4, 8, 12, 15], byte: [3, 10, 14],
    },
    voice: {
      subHz: [38, 50], subDecay: [160, 320], subDrop: [56, 110], subDrive: [0.52, 0.84],
      hatRate: 0.6, percHz: [360, 1100], leadHz: [160, 740], leadGlide: [12, 74],
      leadCut: [900, 6200], leadLevel: 0.34, arpHz: [196, 587], arpRate: 2,
      arpCut: [1400, 5400], arpLevel: 0.24, sfxLevel: 0.4, grainLevel: 0.38, byteLevel: 0.3,
      droneLevel: 0.2, bitcrush: [5, 12], delayMix: 0.24, reverbMix: 0.18, mutation: 12, hatRatchetProb: 0.42,
    },
    titles: ['Sample Collision', 'Open Wound', 'Newsfeed', 'Cut the Lights', 'Bad Reception', 'Rubber Room', 'Signal Theft', 'Wrong Channel', 'No Context', 'Hard Reset'],
  }),
  defineGenre({
    id: 'industrial-hip-hop', label: 'Industrial Hip-Hop', family: 'Hip-Hop & Bounce',
    note: 'Martial drums, metallic repetition, noise pressure & hostile space',
    bpmRange: [88, 132], swingRange: [0, 10], kits: ['hard', '808', 'synth'],
    ratios: PHRYGIAN, visuals: ['barcode', 'dp_voxel_towers', 'scrawl', 'tx_monolith'],
    percModes: ['tom', 'cowbell', 'stab'], leadWaves: ['sawtooth'],
    skeleton: {
      kick: [0, 4, 7, 10, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14],
      noise: [0, 4, 8, 12, 15], perc: [1, 5, 9, 13], lead: [0, 6, 10, 14],
      arp: [0, 3, 6, 9, 12, 15], sfx: [0, 4, 8, 12], grain: [0, 4, 8, 12], byte: [2, 6, 10, 14],
    },
    voice: {
      subHz: [36, 48], subDecay: [220, 520], subDrop: [72, 132], subDrive: [0.62, 0.92],
      hatRate: 0.4, percHz: [180, 880], leadHz: [110, 440], leadGlide: [8, 48],
      leadCut: [700, 3000], leadLevel: 0.34, arpHz: [130, 392], arpRate: 2,
      arpCut: [900, 3200], arpLevel: 0.22, sfxLevel: 0.42, grainLevel: 0.32, byteLevel: 0.32,
      droneLevel: 0.2, bitcrush: [4, 10], delayMix: 0.18, reverbMix: 0.16, mutation: 8, hatRatchetProb: 0.26,
    },
    titles: ['Concrete Choir', 'Riot Frequency', 'Pressure System', 'Black Glass', 'No Exit', 'Metal Teeth', 'Ritual Machine', 'Red Room', 'Hostile Signal', 'Body Count'],
  }),
  defineGenre({
    id: 'acid-electro', label: 'Acid Electro', family: 'Electro & Machine Soul',
    note: 'Braindance, acid electro, fast breaks & tape-worn melody',
    bpmRange: [128, 148], swingRange: [0, 16], kits: ['synth', '707', '909'],
    ratios: DORIAN, visuals: ['vector', 'barcode', 'tx_spiral', 'pin_vortex'],
    percModes: ['cowbell', 'conga', 'stab'], leadWaves: ['sawtooth', 'triangle'],
    skeleton: {
      kick: [0, 6, 10, 14], snare: [4, 12, 15], hat: [0, 2, 3, 6, 8, 10, 11, 14],
      noise: [4, 12], perc: [1, 5, 9, 13], lead: [1, 5, 9, 13],
      arp: [0, 2, 4, 6, 8, 10, 12, 14], sfx: [3, 7, 11, 15], grain: [0, 5, 10, 15], byte: [2, 6, 10, 14],
    },
    voice: {
      subHz: [42, 54], subDecay: [100, 220], subDrop: [52, 96], subDrive: [0.28, 0.56],
      hatRate: 0.38, percHz: [360, 900], leadHz: [196, 587], leadGlide: [24, 88],
      leadCut: [1400, 6200], leadLevel: 0.3, arpHz: [147, 330], arpRate: 2,
      arpCut: [1200, 5200], arpLevel: 0.34, sfxLevel: 0.28, grainLevel: 0.28, byteLevel: 0.22,
      droneLevel: 0.16, bitcrush: [9, 15], delayMix: 0.32, reverbMix: 0.26, mutation: 7, hatRatchetProb: 0.28,
    },
    titles: ['Infinite Summer', 'Pitteurs FM', 'Melancholy Circuit', 'Acid Postcard', 'Monomachine Diary', 'Soft Voltage', 'Low Orbit', 'Summer Logic', 'Pattern 5', 'Tape Weather'],
  }),
  defineGenre({
    id: 'left-field-house', label: 'Left-Field House', family: 'House & Left-Field Club',
    note: 'Dusty self-sampled loops, swing, soulful chords & emotional lift',
    bpmRange: [116, 128], swingRange: [8, 24], kits: ['707', '404', '909'],
    ratios: DORIAN, visuals: ['flow_ribbons', 'vector', 'mo_liquid', 'pin_tide'],
    percModes: ['conga', 'tom', 'stab'], leadWaves: ['triangle', 'sine'],
    skeleton: {
      kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14],
      noise: [4, 12], perc: [3, 7, 11, 15], lead: [0, 6, 10, 14],
      arp: [0, 2, 4, 6, 8, 10, 12, 14], sfx: [15], grain: [0, 4, 8, 12], byte: [],
    },
    voice: {
      subHz: [44, 54], subDecay: [180, 340], subDrop: [38, 68], subDrive: [0.12, 0.28],
      hatRate: 0.12, percHz: [240, 540], leadHz: [220, 523], leadGlide: [45, 120],
      leadCut: [1200, 3600], leadLevel: 0.28, arpHz: [196, 392], arpRate: 2,
      arpCut: [1000, 2800], arpLevel: 0.3, sfxLevel: 0.14, grainLevel: 0.32, byteLevel: 0.04,
      droneLevel: 0.22, bitcrush: [8, 13], delayMix: 0.3, reverbMix: 0.4, mutation: 1, hatRatchetProb: 0.06,
    },
    titles: ['Self Sample', 'Window Light', 'Tread Marks', 'Warm Circuit', 'Love Divide', 'Memory Foam', 'Soft Focus', 'Tape Bloom', 'The Daisy', 'Home Video'],
  }),

  defineGenre({
    id: 'microsound', label: 'Microsound', family: 'Experimental & Minimal',
    note: 'Pure-tone pulses, data-like sequences, clicks & sparse micro-events',
    bpmRange: [108, 168], swingRange: [0, 0], kits: ['synth', '707', '404'],
    ratios: PARTIALS, visuals: ['barcode', 'vector', 'automata', 'tx_spiral'],
    percModes: ['stab', 'tom'], leadWaves: ['sine', 'triangle'], arpWaves: ['triangle', 'sawtooth'],
    skeleton: {
      kick: [0, 8], snare: [4, 12], hat: [0, 3, 5, 8, 11, 13],
      noise: [0, 8], perc: [2, 6, 10, 14], lead: [0, 8],
      arp: [0, 1, 4, 6, 8, 9, 12, 14], sfx: [15], grain: [1, 5, 9, 13], byte: [3, 7, 11, 15],
    },
    voice: {
      subHz: [58, 70], subDecay: [70, 150], subDrop: [22, 45], subDrive: [0.02, 0.12],
      hatRate: 0.46, percHz: [1400, 4800], leadHz: [760, 2200], leadGlide: [0, 4],
      leadCut: [6000, 12000], leadLevel: 0.16, arpHz: [880, 2400], arpRate: 4,
      arpCut: [6000, 12000], arpLevel: 0.12, sfxLevel: 0.06, grainLevel: 0.4, byteLevel: 0.3,
      droneLevel: 0.16, bitcrush: [12, 16], delayMix: 0.05, reverbMix: 0.15, mutation: 1, hatRatchetProb: 0.18,
    },
    titles: ['Pure Signal', 'Zero Crossing', 'Frequency Table', 'Null Set', 'White Grid', 'Pulse Width', 'Fixed Point', 'Phase Error', 'No Carrier', 'Bit Depth'],
  }),
];
