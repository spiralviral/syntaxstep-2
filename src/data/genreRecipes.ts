import type { ChannelId, StudioPatch } from '../types';
import type { BassType } from '../audio/bass';
import { buildPattern } from './constants';

/*
 * Hand-written grooves. Strings are 16th steps (16 = one bar, 32 = two), "|" separates variants.
 * Drums: x hit, o open hat, g ghost, r double, R triple.  Notes: 0-7 = scale degree.
 */
type Recipe = {
  bpm: [number, number]; swing: number; scale: keyof typeof SCALES; kit: '707' | '808' | '909' | '404' | 'break' | 'hard';
  k: string; s: string; h: string; c?: string; p?: string;
  bass: [BassType, number, number, number]; // type, root Hz, gate steps, cutoff
  b: string; lead?: string; arp?: string; fx?: string; slide?: boolean;
  perc?: ['stab' | 'cowbell' | 'conga' | 'tom', number]; space?: [number, number]; bits?: number;
};

const SCALES = {
  minor: [1, 1.189, 1.335, 1.498, 1.587, 1.782, 2, 2.378],
  phryg: [1, 1.059, 1.189, 1.335, 1.498, 1.587, 1.782, 2],
  dorian: [1, 1.122, 1.189, 1.335, 1.498, 1.682, 1.782, 2],
  major: [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2],
  dark: [1, 1.059, 1.26, 1.335, 1.414, 1.587, 1.888, 2],
};

const FOUR = 'x...x...x...x...';
const BACK = '....x.......x...';
const HALF = '........x.......';
const OFF = '..o...o...o...o.';

const R: Record<string, Recipe> = {
  'two-step': { bpm: [130, 134], swing: 38, scale: 'minor', kit: '909', k: 'x.........x.....|x......x..x.....|x.........x....x', s: BACK, h: 'x.o.x.x.x.o.x.xx|..x..xx...x..x.x', c: BACK, bass: ['sub', 49, 3, 500], b: '0......0..3.....0.....0...5...4.|0..0......3...2.0........5..3...', perc: ['stab', 440], p: '..x.......x.....', lead: '....7.....5.......4.....', space: [0.18, 0.22] },
  juke: { bpm: [159, 161], swing: 0, scale: 'minor', kit: '808', k: 'x..x..x.x..x..x.|x..x..x...x..x..|xx.x..x...x..x..', s: '....x.......x...|............x.x.', h: '..x...x...x...x.|x.x.x.x.x.x.RRRR', c: '....x.......x...|..x..x..x..x....', bass: ['808', 46, 3, 900], b: '0..0..0.3..3..3.|0..0..0...5..3..', perc: ['tom', 180], p: '......xxx.......|.............xxx', arp: '4..4..4.........', space: [0.08, 0.1] },
  ukg: { bpm: [132, 136], swing: 45, scale: 'dorian', kit: '909', k: 'x..x......x.....|x......x..x.....|x.........x..x..', s: BACK, h: '..x..x.x..x..x.x|..o...xx..o..xx.', c: BACK, bass: ['organ', 55, 2, 700], b: '0..0..3...4...2.|0.....7...4..3..', perc: ['stab', 523], p: '..x..x.....x....|.......x.....x..', space: [0.16, 0.24] },
  'bass-music': { bpm: [138, 142], swing: 8, scale: 'phryg', kit: '808', k: 'x.........x.....|x......x........|x..x......x.....', s: HALF, h: 'x..xx.x...xx.x..|..x...x...x..xxx', c: HALF, bass: ['wobble', 43, 6, 420], b: '0.......0.....1.0.....3.....1...|0.....0.......0.0...1.......4...', perc: ['tom', 120], p: '.......x......x.', fx: 'x...............................', space: [0.15, 0.3] },
  breaks: { bpm: [132, 136], swing: 14, scale: 'phryg', kit: '909', k: 'x.....x...x..x..|x..x......x..x..|x.x.......xx....', s: '....x..g.g..x..g|....x..x....x.g.', h: 'x.x.x.x.x.x.x.x.|x.xxx.x.x.xxx.o.', bass: ['wobble', 49, 3, 700], b: '0..0..1...0..3..|0.....7.0..5..1.', perc: ['cowbell', 620], p: '...........x..x.|.x......x.......', arp: '......7.....4...', fx: '..............x.', space: [0.12, 0.14] },
  breakbeat: { bpm: [88, 94], swing: 52, scale: 'dorian', kit: '404', k: 'x......x..x.....|x.x.......xx....|x......x.x......', s: '....x.......x...|....x..g.g..x...', h: 'x.x.x.x.x.x.x.x.|x.x.x.xxx.x.x.x.', bass: ['sub', 55, 4, 400], b: '0.....0...3.....4.....4...2.1...', perc: ['stab', 349], p: 'x.........x.....|x.....x.........', lead: '......4...5.7...........4.2.....', space: [0.14, 0.18], bits: 11 },
  'hip-hop': { bpm: [86, 94], swing: 40, scale: 'minor', kit: '404', k: 'x......xx.x.....|x.x.......x..x..|x.....x...xx....', s: BACK, h: 'x.x.x.x.x.x.x.x.|x.x.x.xxx.x.x.x.', bass: ['sub', 49, 4, 350], b: '0......00.3.....0.......4...3...', perc: ['stab', 392], p: 'x...............|........x.......', lead: '................7...5...4.......', space: [0.1, 0.12], bits: 12 },
  'g-funk': { bpm: [90, 96], swing: 34, scale: 'dorian', kit: '808', k: 'x.....x.x.......|x..x....x.x.....', s: BACK, h: 'x.x.x.x.x.x.x.x.|xxx.x.x.x.xxx.x.', c: BACK, bass: ['organ', 49, 2, 600], b: '0..0..2.3.4...6.0..0..2.3...2...', lead: '7.......6.4.....5.....4.2.......|4...5...7...........6.7.6.4.....', arp: '..4.......4.......4.......5.....', perc: ['stab', 440], p: '....x.......x...', space: [0.2, 0.22] },
  trap: { bpm: [138, 144], swing: 0, scale: 'phryg', kit: '808', k: 'x......x..x.....|x.........x..x..|x..x......x.....', s: HALF, h: 'x.x.x.x.x.x.x.r.x.x.x.x.RRx.x.x.|x.x.x.rrx.x.x.x.x.x.RRRRx.x.rrrr', c: HALF, bass: ['808', 43, 6, 1200], slide: true, b: '0......0..3.....0.........1..0..', lead: '4.....5.4.......1.....0.........', space: [0.1, 0.24] },
  drill: { bpm: [141, 144], swing: 0, scale: 'phryg', kit: '808', k: 'x......x...x....|x.....x...x.....', s: '........x...........x...........|........x....................x..', h: 'x..x..x.x..x..x.x..x..xrx..x..x.', bass: ['808', 46, 4, 1300], slide: true, b: '0..0.....70...1.0.....3..1....6.', lead: '4..3..1.........4..5..4.........', space: [0.1, 0.22] },
  dnb: { bpm: [172, 175], swing: 0, scale: 'minor', kit: '909', k: 'x.........x.....|x.x.......xx....|x.........x..x..', s: '....x.......x...|....x..g.g..x..g', h: 'x.x.x.x.x.x.x.x.|..x...x...x...x.', bass: ['reese', 46, 7, 520], b: '0.........0.....3.........1.....', arp: '7...............................', space: [0.14, 0.28] },
  braindance: { bpm: [146, 156], swing: 6, scale: 'major', kit: '808', k: 'x..x..x...x.....|x.....xx..x..x..', s: '....x.......x.g.|....x..x.g..x..R', h: 'x.xxr.x.x.xRx.x.|xxx.x.rrx.x.xxRR', bass: ['acid', 65, 1.5, 500], b: '0.7.3.0.5.2.7.4.|0..4.7.2.0.6.3..', arp: '0247024702470247', lead: '4.......6.......5.......2.......', space: [0.24, 0.2] },
  neurofunk: { bpm: [172, 176], swing: 0, scale: 'phryg', kit: '909', k: 'x.........x.....', s: BACK, h: 'x.x.x.x.x.x.x.x.|..x...x.x.x...xx', bass: ['reese', 43, 3, 1100], b: '0..0..1...0.1...0.0...3...1..6..', perc: ['tom', 210], p: '.......g.......g', fx: '............................x...', space: [0.05, 0.1] },
  breakcore: { bpm: [160, 188], swing: 0, scale: 'minor', kit: 'break', k: 'x..x..x...x..x..|x.x...x..x...x..|xx..x...x.x..x..', s: '....x.......x...|...x..x.....x..x', h: 'x.x.x.x.x.x.x.x.|x..xx.x.x..xx.x.', c: '....x.......x...|....x..g....x..g', bass: ['reese', 48, 3, 980], b: '0...0...3..0..5.|0..0...3...5...6.', perc: ['tom', 260], p: '...x.....x...x...', arp: '0..3..5..7..5..3.', lead: '...7.....5...4...', fx: 'x..............x.', space: [0.12, 0.18], bits: 11 },
  techno: { bpm: [130, 136], swing: 0, scale: 'phryg', kit: '909', k: FOUR, s: '................', h: OFF + '|x.ox..ox..ox..ox', c: BACK, bass: ['sub', 46, 1.5, 300], b: '.00..00..00..00.|..0...0...0...0.|.000.000.000.000', perc: ['tom', 150], p: '...x......x.....|......x.......x.', space: [0.12, 0.2] },
  psytrance: { bpm: [140, 145], swing: 0, scale: 'phryg', kit: '909', k: FOUR, s: '................', h: OFF, c: BACK, bass: ['roll', 46, 1, 420], b: '.000.000.000.000|.000.000.000.001', arp: '....4.7.....1.4.', fx: 'x...............................', space: [0.14, 0.16] },
  darkpsy: { bpm: [150, 156], swing: 0, scale: 'dark', kit: '909', k: FOUR, s: '................', h: '..x...x...x...xr|..x...xr..x...x.|.xx..xx..xx..xx.', bass: ['roll', 43, 1, 650], b: '.000.000.000.000|.001.000.004.010|.000.000.000.111|.004.000.001.070', arp: '1..4..1.4..1.4..', perc: ['tom', 320], p: '......x..x......', fx: '..............x.', space: [0.2, 0.26] },
  psycore: { bpm: [200, 215], swing: 0, scale: 'dark', kit: '909', k: FOUR, s: '................', h: '..x...x...x...rr', bass: ['roll', 49, 1, 900], b: '.000.000.000.000|.070.040.010.047', arp: '7041704170417041', fx: '.......x.......x', space: [0.12, 0.2] },
  'forest-psy': { bpm: [148, 152], swing: 0, scale: 'phryg', kit: '909', k: FOUR, s: '................', h: '..x..x..x..x..x.', bass: ['roll', 44, 1, 500], b: '.000.000.000.000', perc: ['conga', 380], p: 'x.x..x...x.x..x.|..x.x..x..x...xx', arp: '...1.....4.....7...5......2.....', fx: '......x.........', space: [0.3, 0.34] },
  trance: { bpm: [136, 140], swing: 0, scale: 'minor', kit: '909', k: FOUR, s: '................', h: OFF, c: BACK, bass: ['reese', 55, 1.5, 900], b: '..0...0...0...0...5...5...4...4.', arp: '0470470470470470|7420742074207420', lead: '4...............5.......2.......', space: [0.28, 0.36] },
  house: { bpm: [120, 125], swing: 18, scale: 'dorian', kit: '909', k: FOUR, s: '................', h: OFF + '|x.o.x.o.x.o.x.o.', c: BACK, bass: ['organ', 55, 2, 500], b: '..0...0...3...4.|0..0....3.4...2.', perc: ['stab', 440], p: '..x....x..x.....|...x..x......x..', space: [0.14, 0.18] },
  electronic: { bpm: [108, 122], swing: 6, scale: 'major', kit: '707', k: 'x.......x.x.....|x...x...x...x...', s: BACK, h: 'x.x.x.x.x.x.x.x.', bass: ['acid', 65, 2, 700], b: '0.0.0.0.5.5.3.3.', arp: '0.2.4.7.4.2.0.4.', lead: '4.......5...7...4.......2.......', space: [0.26, 0.26] },
  dubstep: { bpm: [140, 140], swing: 0, scale: 'phryg', kit: '808', k: 'x...............|x.........x.....', s: HALF, h: '..x...x...x...x.|..x...x...x..xx.', c: HALF, bass: ['wobble', 41, 7, 380], b: '0.......0.......1.......0...3...|0...........1...0.......4.......', fx: 'x...............................', space: [0.12, 0.3] },
  phonk: { bpm: [128, 134], swing: 0, scale: 'phryg', kit: '808', k: 'x.....x...x.....|x..x..x...x.....|x.....x.x.......', s: HALF, h: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.rr', c: BACK, bass: ['808', 46, 5, 1800], slide: true, b: '0.....0...1.....0.....0...4.3...|0...0.....3.....0...0.....1.0...|0.......1.0.....0.......5...4...', perc: ['cowbell', 800], p: 'x.x.x..x.x..x...|x..xx.x...x.x.x.', space: [0.12, 0.2], bits: 9 },
  vaporwave: { bpm: [70, 82], swing: 10, scale: 'major', kit: '707', k: 'x.......x.......|x......x..x.....', s: BACK, h: 'x...x...x...x...|x.x.x.x.x.x.x.x.', bass: ['sub', 55, 7, 500], b: '0.......5.......3.......4.......', lead: '4.......6...4...2.......1.......', perc: ['stab', 392], p: 'x.......x.......', arp: '....7.......6...', space: [0.34, 0.5], bits: 11 },
  lofi: { bpm: [72, 84], swing: 46, scale: 'dorian', kit: '404', k: 'x......x..x.....|x.........x.....', s: BACK, h: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.xxx.', bass: ['sub', 55, 5, 300], b: '0.......3.......4.......2...1...', perc: ['stab', 349], p: 'x.....x.........|x...............', lead: '..........4.5...7...........4...', space: [0.18, 0.3], bits: 10 },
  noise: { bpm: [96, 140], swing: 0, scale: 'dark', kit: '404', k: 'x.....x.....x...|x..........x....', s: '...R....x......r', h: 'R..rR.r...RRr..R', c: 'x..x...x.x....x.', bass: ['reese', 36, 15, 2400], b: '0...............1...............', fx: 'x.......x.......', perc: ['tom', 90], p: '.....R....R...R.', space: [0.35, 0.5], bits: 5 },
  'acid-house': { bpm: [122, 126], swing: 12, scale: 'phryg', kit: '808', k: FOUR, s: '................', h: OFF, c: BACK, bass: ['acid', 55, 1.3, 420], b: '0.07.00.3.07.1.0|00.7.30.0.50.07.|0.30.0.7.01.0.60|07.0.57.0.30.1.7|0.0.7.0.13.0.70.', space: [0.16, 0.14] },
};

/** Writes the genre's groove over a generated patch. `index` (0-9) picks a distinct combination. */
export function applyRecipe(patch: StudioPatch, id: string, index: number): StudioPatch {
  const r = R[id];
  if (!r) return patch;
  const choose = (src: string | undefined, n: number) => {
    const all = (src ?? '').split('|');
    const line = all[n % all.length];
    return line ? line.padEnd(16, '.').repeat(line.length > 16 ? 1 : 2).slice(0, 32) : '';
  };
  const lane = (line: string, vel: number, openAt = 0) =>
    buildPattern(
      [...line].flatMap((ch, i) => {
        if (ch === '.') return [];
        const note = ch >= '0' && ch <= '7';
        const v = ch === 'g' ? 0.35 : vel * (openAt && i % 4 ? 0.82 : 1);
        return [[i, v, ch === 'r' ? 2 : ch === 'R' ? 3 : 1, note ? +ch : ch === 'o' ? openAt : 0]] as Array<[number, number, 1 | 2 | 3, number]>;
      })
    );
  const patterns: Record<ChannelId, ReturnType<typeof lane>> = {
    sub: lane(choose(r.k, index), 0.96),
    click: lane(choose(r.s, index >> 1), 0.88),
    tone: lane(choose(r.h, index >> 1), 0.74, 5),
    noise: lane(choose(r.c, index), 0.74),
    byte: lane(choose(r.b, index + (index >> 2)), 0.9),
    perc: lane(choose(r.p, index >> 1), 0.74),
    // Melodic layers drop out on some presets so the ten differ in arrangement
    lead: lane(index % 5 === 4 ? '' : choose(r.lead, index >> 1), 0.8),
    arp: lane(index % 5 === 2 ? '' : choose(r.arp, index), 0.7),
    sfx: lane(choose(r.fx, 0), 0.7),
    grain: lane('', 0.6),
  };
  const synth = patch.synth;
  const [type, rootHz, gate, cutoff] = r.bass;
  const solid = { probability: 100, muted: false, solo: false };
  const kickDecay = r.kit === '808' ? (type === '808' ? 160 : 300) : 240;
  return {
    ...patch,
    bpm: r.bpm[0] + ((index * 7) % (r.bpm[1] - r.bpm[0] + 1)),
    swing: r.swing,
    kit: r.kit,
    stepCount: 32,
    sourceLabel: patch.sourceLabel.replace(/· .*$/, `· ${r.kit} Kit`),
    intervalRatios: [...SCALES[r.scale]],
    patterns,
    synth: {
      ...synth,
      sub: { ...synth.sub, ...solid, freqHz: 46 + (index % 4) * 2, decayMs: kickDecay, level: 0.9 },
      click: { ...synth.click, ...solid, level: 0.7 },
      tone: { ...synth.tone, ...solid, gateMs: 55, level: 0.4 },
      noise: { ...synth.noise, ...solid, level: 0.42 },
      byte: { ...synth.byte, ...solid, level: 0.8, bass: { type, rootHz: rootHz * [1, 1.122, 0.944, 1.059, 0.891][index % 5], gate, cutoff, slide: !!r.slide } },
      perc: { ...synth.perc, ...solid, mode: r.perc?.[0] ?? synth.perc.mode, freqHz: r.perc?.[1] ?? synth.perc.freqHz, level: 0.42 },
      lead: { ...synth.lead, ...solid, baseFreqHz: rootHz * 8, glideMs: id === 'g-funk' ? 110 : 30, gateMs: id === 'g-funk' || r.space![1] > 0.3 ? 420 : 200, wave: id === 'g-funk' ? 'sawtooth' : synth.lead.wave, vibratoDepth: id === 'g-funk' ? 0.55 : 0.2, level: 0.26 },
      arp: { ...synth.arp, ...solid, baseFreqHz: rootHz * 4, rate: 1, gateMs: 80, level: 0.24 },
      sfx: { ...synth.sfx, ...solid, level: 0.3 },
      drone: { ...synth.drone, enabled: id === 'noise', level: 0.2 },
      fx: { ...synth.fx, delayMix: r.space?.[0] ?? 0.12, reverbMix: r.space?.[1] ?? 0.14, bitcrushBits: r.bits ?? 16, turingMutation: 0 },
    },
    visual: { ...patch.visual, inverted: false },
  };
}

// kit, lead, arp, percussion, its pattern (blank keeps the groove's own), texture lane, its pattern
type Band = [StudioPatch['kit'], string, string, string, string, string, string];
const BANDS: Record<string, Band> = {
  'two-step': ['909', 'vox', 'pluck', 'organ', '', 'shaker', '..x...x...x...x.'],
  juke: ['808', 'vox', 'vox', '', '', 'rim', '...x..x....x..x.'],
  ukg: ['909', 'vox', 'pluck', 'organ', '', 'shaker', 'x.x.x.x.x.x.x.x.'],
  'bass-music': ['808', 'zap', 'bell', '', '', 'pad', '0...............0...............'],
  breaks: ['break', 'hoover', 'zap', 'cowbell', '', 'shaker', '..x..x..x..x..x.'],
  breakbeat: ['404', 'vox', 'bell', 'rhodes', '', 'crackle', 'x..x.x....x..x.x'],
  'hip-hop': ['404', 'brass', 'bell', 'rhodes', '0...............5...............', 'crackle', 'x....x...x.....x'],
  'g-funk': ['808', 'whistle', 'bell', 'rhodes', '', 'pad', '0...............3...............'],
  trap: ['808', 'bell', 'pluck', 'brass', '', 'pad', '0...............1...............'],
  drill: ['808', 'bell', 'pluck', 'rim', '...x......x.....', 'piano', '0.......5.......3.......1.......'],
  dnb: ['break', 'vox', 'pluck', 'ride', 'x...x...x...x...', 'pad', '0...............5...............'],
  braindance: ['808', 'bell', 'chip', 'zap', '......x....x.x..', 'pad', '0...............2...............'],
  neurofunk: ['hard', 'dist', 'zap', 'ride', '..x...x...x...x.', 'pad', '0...............................'],
  breakcore: ['break', 'hoover', 'zap', 'cowbell', '...x....x...x...', 'crackle', '..x..x..x..x..x.'],
  techno: ['909', 'squelch', 'pluck', 'ride', '..x...x...x...x.', 'rim', '...x......x.....'],
  psytrance: ['909', 'squelch', 'squelch', 'zap', '..............x.', 'shaker', 'x.x.x.x.x.x.x.x.'],
  darkpsy: ['hard', 'zap', 'squelch', 'zap', '......x..x....x.', 'pad', '0...............1...............'],
  psycore: ['hard', 'dist', 'zap', 'zap', '...x...x...x..xx', 'shaker', 'xxxxxxxxxxxxxxxx'],
  'forest-psy': ['hard', 'squelch', 'squelch', 'bell', '.....x......x...', 'pad', '0...............................'],
  trance: ['909', 'supersaw', 'supersaw', 'ride', '..x...x...x...x.', 'pad', '0.......5.......3.......4.......'],
  house: ['909', 'vox', 'pluck', 'piano', '0..0..0...3..3..', 'shaker', '..x...x...x...x.'],
  electronic: ['707', 'pluck', 'chip', 'brass', 'x.......x.......', 'pad', '0.......4.......5.......3.......'],
  dubstep: ['hard', 'zap', 'bell', 'rim', '...x.......x....', 'pad', '0...............................'],
  phonk: ['808', 'cowbell', 'cowbell', 'cowbell', '', 'vox', '0...............1...............'],
  vaporwave: ['707', 'whistle', 'bell', 'rhodes', '', 'pad', '0.......3.......4.......2.......'],
  lofi: ['404', 'bell', 'bell', 'rhodes', '0.....3.....4...', 'crackle', 'x..x....x.x....x'],
  noise: ['hard', 'dist', 'zap', 'bell', '', 'crackle', 'xxx.xx.xxxx.x.xx'],
  'acid-house': ['808', 'squelch', 'squelch', 'piano', '......0.........', 'rim', '....x.......x...'],
};

export function applyBand(patch: StudioPatch, id: string, index: number): StudioPatch {
  const band = BANDS[id];
  if (!band) return patch;
  const [kit, lead, arp, perc, percPattern, tex, texPattern] = band;
  const lane = (line: string) =>
    buildPattern(
      [...line.padEnd(16, '.').repeat(line.length > 16 ? 1 : 2)].flatMap((ch, i) =>
        ch === '.' ? [] : ([[i, 0.8, 1, ch === 'x' ? 0 : +ch]] as Array<[number, number, 1, number]>)
      )
    );
  const s = patch.synth;
  const root = s.arp.baseFreqHz / 4;
  const percHz = perc === 'cowbell' ? 540 : ['ride', 'rim', 'zap'].includes(perc) ? 420 : root * 4;
  return {
    ...patch,
    kit,
    sourceLabel: patch.sourceLabel.replace(/· .*$/, `· ${kit!.toUpperCase()} Kit`),
    patterns: {
      ...patch.patterns,
      perc: percPattern ? lane(percPattern) : patch.patterns.perc,
      // Every third preset leaves out the texture layer for space
      grain: index % 3 === 2 ? lane('') : lane(texPattern),
    },
    synth: {
      ...s,
      lead: { ...s.lead, instrument: lead, baseFreqHz: root * (lead === 'whistle' ? 4 : 8) },
      arp: { ...s.arp, instrument: arp },
      perc: { ...s.perc, instrument: perc, freqHz: percHz },
      grain: { ...s.grain, instrument: tex, baseFreqHz: root * 4, level: 0.4, probability: 100, muted: false, solo: false },
    },
  };
}
