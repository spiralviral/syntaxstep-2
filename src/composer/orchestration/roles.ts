import type { InstrumentFamily } from '../../audio/instruments/catalog';

export interface InstrumentRole {
  partId: string;
  family: InstrumentFamily;
  character: string[];
  register: [number, number];
  articulation: string;
  stereoRole: 'mono' | 'narrow' | 'wide';
  priority: number;
}

/** Standard role definitions separating musical intent from synthesis implementation. */
export const DEFAULT_INSTRUMENT_ROLES: InstrumentRole[] = [
  { partId: 'kick', family: 'kick', character: ['punchy', 'tight'], register: [28, 48], articulation: 'accent', stereoRole: 'mono', priority: 10 },
  { partId: 'snare', family: 'snare', character: ['crisp', 'defined'], register: [36, 60], articulation: 'accent', stereoRole: 'mono', priority: 9 },
  { partId: 'hats', family: 'hat', character: ['crisp', 'metallic'], register: [60, 88], articulation: 'closed', stereoRole: 'narrow', priority: 7 },
  { partId: 'perc', family: 'percussion', character: ['rhythmic', 'resonant'], register: [48, 84], articulation: 'normal', stereoRole: 'narrow', priority: 6 },
  { partId: 'bass', family: 'bass', character: ['deep', 'mono'], register: [28, 52], articulation: 'normal', stereoRole: 'mono', priority: 10 },
  { partId: 'chords', family: 'chord', character: ['warm', 'balanced'], register: [48, 76], articulation: 'sustained', stereoRole: 'narrow', priority: 8 },
  { partId: 'lead', family: 'lead', character: ['focused', 'expressive'], register: [57, 84], articulation: 'legato', stereoRole: 'narrow', priority: 9 },
  { partId: 'arp', family: 'lead', character: ['plucked', 'bright'], register: [57, 86], articulation: 'staccato', stereoRole: 'wide', priority: 7 },
  { partId: 'texture', family: 'texture', character: ['airy', 'wide'], register: [48, 88], articulation: 'sustained', stereoRole: 'wide', priority: 4 },
];
