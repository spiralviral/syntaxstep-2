import type { CompositionProfile, PartRole, ScaleId, TransitionType } from './types';
import type { GrooveGrammar, GrooveRole } from './groove/types';
import type { ProgressionProfile } from './harmony/types';
import type { GenreSoundProfile } from './orchestration/profiles';
import type { FormSlot } from './arrangement/forms';
import type { SectionRole } from './arrangement/types';
import type { DrumKitId } from '../types';

type IdentitySpec = {
  id: string;
  label: string;
  family: string;
  bpm: [number, number];
  swing: [number, number];
  kit: DrumKitId;
  kits: DrumKitId[];
  scales: ScaleId[];
  rhythm: {
    backbeat: CompositionProfile['rhythm']['backbeat'];
    syncopation: number;
    subdivision: 8 | 16 | 32;
    hatFeel: CompositionProfile['rhythm']['hatFeel'];
    ghost: number;
  };
  bass: {
    style: CompositionProfile['bass']['style'];
    root: number;
    passing: number;
    sync: number;
    register: [number, number];
  };
  harmony: {
    behaviour: ProgressionProfile['behaviour'];
    tonic: [number, number];
    cycles: Array<1 | 2 | 4 | 8>;
    rates: number[];
    weights: number[];
    extensions: ProgressionProfile['extensionPool'];
    pedal: number;
    register: [number, number];
    articulation: ProgressionProfile['articulation'];
  };
  melody: {
    bars: 1 | 2 | 4;
    contour: CompositionProfile['melody']['contour'];
    repetition: number;
    register: [number, number];
    density: number;
  };
  groove: {
    kick: number[];
    kickExtra: number[];
    kickCount: [number, number];
    snare: number[];
    snareExtra: number[];
    hat: GrooveGrammar['hatStyle'];
    open: number[];
    openMax: number;
    ghost: number[];
    ghostDensity: number;
    perc: number[];
    percMax: number;
    bass: GrooveGrammar['bassMode'];
    suppressBass: boolean;
    timing: { subdivision: GrooveGrammar['timing']['subdivision']; amount: number; max: number; snareBias?: number; hatBias?: number; ghostBias?: number };
    density: [number, number];
    velocity: [number, number];
  };
  sound: {
    kick: string[];
    snare: string[];
    hat: string[];
    bass: string[];
    chord: string[];
    lead: string[];
    arp: string[];
    texture: string[];
    sidechain: [boolean, number, number, number];
    reverb: number;
    width: number;
    loudness: number;
  };
  sections: Array<[SectionRole, string, number]>;
  transitions: TransitionType[];
  energy: number[];
  parts: { essential: PartRole[]; optional: PartRole[]; max: number };
  production: [number, number, number, number];
};

const S: Record<string, IdentitySpec> = {
  'two-step': {
    id:'two-step',label:'Two Step',family:'UK & Breaks',bpm:[130,138],swing:[18,34],kit:'808',kits:['808','909','707'],scales:['dorian','minor','minor-pentatonic'],
    rhythm:{backbeat:'syncopated',syncopation:0.78,subdivision:16,hatFeel:'swung',ghost:0.48},
    bass:{style:'organ',root:0.62,passing:0.4,sync:0.78,register:[33,55]},
    harmony:{behaviour:'extended-loop',tonic:[52,59],cycles:[2,4,8],rates:[0.5,1],weights:[3.0,1.0,1.5,2.5,1.4,2.0,2.0],extensions:['min7','min9','sus4','maj7'],pedal:0.08,register:[53,77],articulation:'stab'},
    melody:{bars:2,contour:'call-response',repetition:0.68,register:[60,82],density:0.42},
    groove:{kick:[0,10],kickExtra:[6,7,14],kickCount:[2,4],snare:[4,12],snareExtra:[15],hat:'shuffled-16',open:[2,6,10,14],openMax:2,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.48,perc:[2,5,7,9,11,13,14],percMax:4,bass:'ukg-skip',suppressBass:true,timing:{subdivision:'shuffle',amount:0.56,max:8,snareBias:2,hatBias:2,ghostBias:3},density:[12,44],velocity:[0.78,0.5]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean','organ'],chord:['organ','rhodes'],lead:['pluck','vox'],arp:['pluck','bell'],texture:['texture-grain-air'],sidechain:[true,-6.2,0.004,0.12],reverb:0.78,width:0.88,loudness:-12.2},
    sections:[['introduction','DJ Intro',4],['establishment','Shuffle',8],['hook','Main Groove',8],['breakdown','Half-Time Break',4],['lift','Rebuild',4],['climax','Shuffle 2',8],['outro','DJ Outro',4]],
    transitions:['fill','filter-sweep','cut','riser'],energy:[0.28,0.62,0.9,0.42,0.68,1,0.25],parts:{essential:['drums','bass'],optional:['chords','lead','perc','texture','fx'],max:7},production:[0.32,0.72,0.3,0.82],
  },
  juke: {
    id:'juke',label:'Juke',family:'UK & Breaks',bpm:[155,165],swing:[0,10],kit:'808',kits:['808','707','909'],scales:['minor-pentatonic','dorian','minor'],
    rhythm:{backbeat:'broken',syncopation:0.95,subdivision:32,hatFeel:'rolling',ghost:0.6},
    bass:{style:'808',root:0.7,passing:0.34,sync:0.9,register:[31,53]},
    harmony:{behaviour:'modal-vamp',tonic:[50,57],cycles:[1,2,4],rates:[0.5,1,2],weights:[4,0.8,1.2,2,1.2,1.5,1.4],extensions:['min7','sus2','power'],pedal:0.32,register:[48,72],articulation:'stab'},
    melody:{bars:1,contour:'leaping',repetition:0.52,register:[62,88],density:0.52},
    groove:{kick:[0,3,6,10,12],kickExtra:[2,5,9,14,15],kickCount:[4,6],snare:[4,12,14],snareExtra:[7],hat:'footwork-grid',open:[2,6,10,14],openMax:1,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.5,perc:[3,5,9,11,13],percMax:3,bass:'footwork-bounce',suppressBass:false,timing:{subdivision:'straight',amount:0.08,max:3,snareBias:0,hatBias:-1,ghostBias:1},density:[22,60],velocity:[0.82,0.5]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['kick-808-warm','sub-clean'],chord:['organ','chip'],lead:['chip','pluck'],arp:['chip','bell'],texture:['crackle','texture-grain-air'],sidechain:[true,-5.5,0.002,0.08],reverb:0.52,width:0.72,loudness:-10.8},
    sections:[['introduction','Count In',2],['establishment','Footwork',8],['variation','Kick Switch',8],['hook','Juke Pattern',8],['breakdown','Empty Floor',4],['climax','Double-Time Run',8],['outro','Cut Out',2]],
    transitions:['cut','fill','snare-roll','silence'],energy:[0.3,0.8,0.9,1,0.25,1,0.15],parts:{essential:['drums','bass'],optional:['perc','lead','arp','fx'],max:6},production:[0.18,0.86,0.56,0.72],
  },
  'bass-music': {
    id:'bass-music',label:'Bass Music',family:'UK & Breaks',bpm:[125,144],swing:[0,18],kit:'808',kits:['808','909','404'],scales:['phrygian','minor','dorian'],
    rhythm:{backbeat:'halftime',syncopation:0.82,subdivision:16,hatFeel:'sparse',ghost:0.24},
    bass:{style:'wobble',root:0.78,passing:0.28,sync:0.8,register:[28,50]},
    harmony:{behaviour:'dark-modal',tonic:[48,55],cycles:[2,4],rates:[0.25,0.5],weights:[5,0.8,0.8,1.8,1.2,1.8,1.4],extensions:['power','min7','sus2'],pedal:0.42,register:[48,70],articulation:'pad'},
    melody:{bars:2,contour:'descending',repetition:0.78,register:[55,77],density:0.22},
    groove:{kick:[0,10],kickExtra:[6,14],kickCount:[2,4],snare:[8],snareExtra:[4],hat:'electro-syncopated',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.18,perc:[2,6,11,14],percMax:3,bass:'wobble-sustain',suppressBass:true,timing:{subdivision:'straight',amount:0.08,max:4},density:[9,32],velocity:[0.86,0.48]},
    sound:{kick:['kick-tight','kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-reese-layered','sub-clean'],chord:['pad','dist'],lead:['dist','hoover'],arp:['squelch','zap'],texture:['zap','texture-grain-air'],sidechain:[true,-8.5,0.003,0.14],reverb:0.7,width:0.9,loudness:-10.8},
    sections:[['introduction','Low-End Intro',4],['establishment','Sub Establishment',8],['hook','Bass Drop',8],['breakdown','Weightless Break',4],['lift','Pressure Build',4],['climax','Bass Drop 2',8],['outro','Low-End Outro',4]],
    transitions:['cut','riser','drop','silence'],energy:[0.25,0.62,1,0.28,0.65,1,0.2],parts:{essential:['drums','bass'],optional:['texture','fx','chords','lead'],max:5},production:[0.42,0.82,0.7,0.88],
  },
  breaks: {
    id:'breaks',label:'Breaks',family:'UK & Breaks',bpm:[128,138],swing:[4,16],kit:'break',kits:['break','909','808'],scales:['minor','dorian','minor-pentatonic'],
    rhythm:{backbeat:'broken',syncopation:0.78,subdivision:16,hatFeel:'rolling',ghost:0.56},
    bass:{style:'reese',root:0.7,passing:0.3,sync:0.72,register:[31,53]},
    harmony:{behaviour:'modal-vamp',tonic:[50,57],cycles:[2,4],rates:[0.5,1],weights:[3.5,1,1.4,2.2,1.4,2,1.7],extensions:['min7','min9','sus2','power'],pedal:0.2,register:[49,74],articulation:'stab'},
    melody:{bars:2,contour:'call-response',repetition:0.62,register:[59,83],density:0.35},
    groove:{kick:[0,6,10,13],kickExtra:[2,7,14],kickCount:[3,5],snare:[4,12,15],snareExtra:[7],hat:'electro-syncopated',open:[2,6,10,14],openMax:1,ghost:[1,3,5,7,9,11,13],ghostDensity:0.48,perc:[1,7,9,14],percMax:4,bass:'reese-space',suppressBass:false,timing:{subdivision:'swing16',amount:0.2,max:6,snareBias:1,hatBias:-1,ghostBias:2},density:[16,48],velocity:[0.82,0.5]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-reese-layered','sub-clean'],chord:['rhodes','pad'],lead:['pluck','dist'],arp:['chip','pluck'],texture:['crackle','texture-grain-air'],sidechain:[true,-5.8,0.003,0.12],reverb:0.68,width:0.86,loudness:-11.4},
    sections:[['introduction','Break Intro',4],['establishment','Break Loop',8],['variation','Chop & Answer',8],['hook','Main Break',8],['breakdown','Drum Pull',4],['climax','Full Break 2',8],['outro','Drum Tail',4]],
    transitions:['fill','cut','filter-sweep','snare-roll'],energy:[0.25,0.68,0.84,1,0.3,1,0.18],parts:{essential:['drums','bass'],optional:['perc','chords','lead','texture'],max:6},production:[0.34,0.78,0.5,0.86],
  },
  breakbeat: {
    id:'breakbeat',label:'Breakbeat',family:'UK & Breaks',bpm:[88,102],swing:[32,54],kit:'404',kits:['404','707','break'],scales:['minor-pentatonic','blues','dorian'],
    rhythm:{backbeat:'two-and-four',syncopation:0.62,subdivision:16,hatFeel:'swung',ghost:0.38},
    bass:{style:'sub',root:0.78,passing:0.2,sync:0.48,register:[32,51]},
    harmony:{behaviour:'modal-vamp',tonic:[50,57],cycles:[2,4],rates:[0.25,0.5],weights:[3.5,0.8,1.2,2.4,1.4,2.0,1.4],extensions:['min7','min9','maj7','sus2'],pedal:0.24,register:[50,74],articulation:'sustained'},
    melody:{bars:2,contour:'call-response',repetition:0.78,register:[58,80],density:0.28},
    groove:{kick:[0,7,10],kickExtra:[3,6,14],kickCount:[2,4],snare:[4,12],snareExtra:[15],hat:'swung-8',open:[6,14],openMax:1,ghost:[3,5,7,9,11,13,15],ghostDensity:0.3,perc:[3,6,11,15],percMax:3,bass:'syncopated-gaps',suppressBass:false,timing:{subdivision:'swing8',amount:0.56,max:9,snareBias:3,hatBias:3,ghostBias:4},density:[10,38],velocity:[0.76,0.48]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean'],chord:['rhodes','piano'],lead:['whistle','pluck'],arp:['bell','pluck'],texture:['crackle','pad'],sidechain:[false,-2,0.01,0.18],reverb:0.72,width:0.7,loudness:-13},
    sections:[['introduction','Dusty Intro',4],['establishment','Breakbeat',8],['variation','Sample Flip',8],['hook','Main Loop',8],['breakdown','Tape Pause',4],['climax','Loop Return',8],['outro','Fade Out',4]],
    transitions:['cut','fill','silence','filter-sweep'],energy:[0.2,0.65,0.9,1,0.32,1,0.16],parts:{essential:['drums','bass'],optional:['chords','lead','texture','perc'],max:6},production:[0.3,0.82,0.25,0.72],
  },
  'g-funk': {
    id:'g-funk',label:'G-Funk',family:'Hip-Hop & Bounce',bpm:[90,102],swing:[14,28],kit:'808',kits:['808','707','909'],scales:['major','dorian','minor-pentatonic'],
    rhythm:{backbeat:'two-and-four',syncopation:0.42,subdivision:16,hatFeel:'straight',ghost:0.2},
    bass:{style:'808',root:0.72,passing:0.34,sync:0.48,register:[31,53]},
    harmony:{behaviour:'extended-loop',tonic:[52,60],cycles:[2,4],rates:[0.25,0.5],weights:[3.8,1.0,1.4,2.1,1.5,2.3,1.2],extensions:['maj7','min7','dom7','maj9'],pedal:0.08,register:[52,77],articulation:'sustained'},
    melody:{bars:2,contour:'leaping',repetition:0.82,register:[65,88],density:0.42},
    groove:{kick:[0,6,10],kickExtra:[14],kickCount:[3,4],snare:[4,12],snareExtra:[],hat:'straight-pop',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.16,perc:[2,6,10,14],percMax:4,bass:'funk-glide',suppressBass:false,timing:{subdivision:'swing16',amount:0.18,max:5,snareBias:2,hatBias:1},density:[10,36],velocity:[0.78,0.48]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['kick-808-warm','sub-clean'],chord:['organ','rhodes'],lead:['whistle','brass'],arp:['bell','organ'],texture:['pad','crackle'],sidechain:[false,-2,0.01,0.18],reverb:0.68,width:0.78,loudness:-12.8},
    sections:[['introduction','Lowrider Intro',4],['verse','Verse',8],['hook','Chorus',8],['verse','Verse 2',8],['breakdown','Talkbox Break',4],['climax','Final Chorus',8],['outro','Cruise Out',4]],
    transitions:['cut','fill','filter-sweep'],energy:[0.25,0.62,0.95,0.68,0.3,1,0.18],parts:{essential:['drums','bass','lead'],optional:['chords','arp','texture'],max:6},production:[0.3,0.76,0.35,0.68],
  },
  trap: {
    id:'trap',label:'Trap',family:'Hip-Hop & Bounce',bpm:[130,150],swing:[0,10],kit:'808',kits:['808'],scales:['minor','phrygian','harmonic-minor'],
    rhythm:{backbeat:'halftime',syncopation:0.78,subdivision:32,hatFeel:'rolling',ghost:0.32},
    bass:{style:'808',root:0.86,passing:0.22,sync:0.82,register:[27,49]},
    harmony:{behaviour:'dark-modal',tonic:[48,55],cycles:[2,4],rates:[0.25,0.5],weights:[4.2,0.7,1.0,1.5,1.2,2.2,1.2],extensions:['min7','power','sus2'],pedal:0.28,register:[48,72],articulation:'sustained'},
    melody:{bars:2,contour:'leaping',repetition:0.7,register:[60,86],density:0.28},
    groove:{kick:[0,7,10],kickExtra:[3,6,14,15],kickCount:[2,5],snare:[8],snareExtra:[15],hat:'trap-ratchet',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.22,perc:[3,11],percMax:2,bass:'trap-808-slide',suppressBass:false,timing:{subdivision:'straight',amount:0.03,max:3},density:[14,48],velocity:[0.86,0.5]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['kick-808-warm','sub-clean'],chord:['pad','bell'],lead:['bell','pluck'],arp:['bell','chip'],texture:['crackle','texture-grain-air'],sidechain:[true,-4,0.006,0.16],reverb:0.64,width:0.76,loudness:-11.8},
    sections:[['introduction','Atmosphere',4],['verse','Verse 1',8],['hook','Hook',8],['verse','Verse 2',8],['breakdown','Beat Switch',4],['climax','Final Hook',8],['outro','Outro',4]],
    transitions:['cut','snare-roll','riser','drop'],energy:[0.25,0.68,1,0.72,0.35,1,0.18],parts:{essential:['drums','bass'],optional:['lead','arp','texture','fx'],max:6},production:[0.24,0.82,0.66,0.8],
  },
  drill: {
    id:'drill',label:'Drill',family:'Hip-Hop & Bounce',bpm:[138,146],swing:[0,8],kit:'808',kits:['808','404'],scales:['phrygian','minor','harmonic-minor'],
    rhythm:{backbeat:'halftime',syncopation:0.92,subdivision:32,hatFeel:'rolling',ghost:0.42},
    bass:{style:'808',root:0.8,passing:0.3,sync:0.92,register:[25,48]},
    harmony:{behaviour:'dark-modal',tonic:[48,54],cycles:[2,4],rates:[0.25,0.5],weights:[4.5,0.8,0.6,1.6,1.2,2.0,1.0],extensions:['min7','power','sus2'],pedal:0.35,register:[48,70],articulation:'stab'},
    melody:{bars:2,contour:'descending',repetition:0.72,register:[57,80],density:0.3},
    groove:{kick:[0,7,13],kickExtra:[3,10,14],kickCount:[2,4],snare:[6,12],snareExtra:[15],hat:'trap-ratchet',open:[6,14],openMax:1,ghost:[3,5,9,11,15],ghostDensity:0.3,perc:[3,10,14],percMax:3,bass:'trap-808-slide',suppressBass:false,timing:{subdivision:'straight',amount:0.02,max:3},density:[12,44],velocity:[0.88,0.48]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['kick-808-warm','sub-clean'],chord:['pad'],lead:['dist','bell'],arp:['bell','chip'],texture:['crackle'],sidechain:[true,-5.8,0.002,0.12],reverb:0.52,width:0.64,loudness:-11.2},
    sections:[['introduction','Cold Open',4],['verse','Verse 1',8],['hook','Hook',8],['verse','Verse 2',8],['breakdown','Drum Dropout',4],['climax','Last Hook',8],['outro','Outro',4]],
    transitions:['cut','silence','fill','snare-roll'],energy:[0.22,0.72,1,0.7,0.25,1,0.12],parts:{essential:['drums','bass'],optional:['lead','texture','fx'],max:5},production:[0.18,0.86,0.78,0.66],
  },
  dnb: {
    id:'dnb',label:'Drum & Bass',family:'Fast Break & IDM',bpm:[170,176],swing:[0,8],kit:'break',kits:['break','909','hard'],scales:['minor','phrygian','harmonic-minor'],
    rhythm:{backbeat:'broken',syncopation:0.86,subdivision:32,hatFeel:'rolling',ghost:0.72},
    bass:{style:'reese',root:0.72,passing:0.28,sync:0.64,register:[29,48]},
    harmony:{behaviour:'dark-modal',tonic:[48,55],cycles:[4,8],rates:[0.25,0.5],weights:[3.8,1.0,1.1,1.8,1.4,2.4,1.6],extensions:['min7','sus2','power','maj7'],pedal:0.3,register:[48,72],articulation:'pad'},
    melody:{bars:4,contour:'descending',repetition:0.62,register:[60,84],density:0.28},
    groove:{kick:[0,10],kickExtra:[2,6,14],kickCount:[2,4],snare:[4,12],snareExtra:[],hat:'rolling-dnb',open:[2,6,10,14],openMax:2,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.66,perc:[1,3,6,7,9,11,14,15],percMax:4,bass:'reese-space',suppressBass:true,timing:{subdivision:'straight',amount:0.08,max:5,snareBias:0,hatBias:-1,ghostBias:2},density:[14,52],velocity:[0.86,0.52]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-reese-layered','sub-clean'],chord:['pad','brass'],lead:['supersaw','hoover','dist'],arp:['pluck','chip'],texture:['texture-grain-air','pad'],sidechain:[true,-7.5,0.003,0.09],reverb:0.75,width:1,loudness:-10.5},
    sections:[['introduction','Intro',8],['lift','Build',4],['hook','Drop 1',8],['breakdown','Switch Break',4],['climax','Drop 2',8],['variation','Bass Variation',8],['outro','Outro',4]],
    transitions:['snare-roll','riser','drop','silence'],energy:[0.32,0.7,1,0.55,1,0.78,0.18],parts:{essential:['drums','bass'],optional:['texture','arp','perc','lead','fx'],max:7},production:[0.42,0.82,0.55,0.85],
  },
  braindance: {
    id:'braindance',label:'Braindance',family:'Fast Break & IDM',bpm:[124,162],swing:[0,22],kit:'synth',kits:['synth','707','404'],scales:['dorian','phrygian','minor','lydian'],
    rhythm:{backbeat:'broken',syncopation:0.92,subdivision:32,hatFeel:'rolling',ghost:0.58},
    bass:{style:'acid',root:0.6,passing:0.45,sync:0.82,register:[31,56]},
    harmony:{behaviour:'modal-vamp',tonic:[50,60],cycles:[1,2,4],rates:[0.5,1,2],weights:[2.4,1.2,1.8,1.5,1.7,1.3,1.8],extensions:['maj7','min7','sus2','aug','dim'],pedal:0.12,register:[50,80],articulation:'pluck'},
    melody:{bars:1,contour:'leaping',repetition:0.48,register:[58,90],density:0.55},
    groove:{kick:[0,5,11],kickExtra:[2,7,14],kickCount:[2,4],snare:[3,9,14],snareExtra:[6,12],hat:'industrial-stutter',open:[2,10,14],openMax:2,ghost:[1,5,7,11,13,15],ghostDensity:0.46,perc:[2,6,11,15],percMax:4,bass:'electro-sequence',suppressBass:false,timing:{subdivision:'straight',amount:0.12,max:6},density:[16,52],velocity:[0.74,0.5]},
    sound:{kick:['kick-tight','kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['squelch','sub-clean'],chord:['chip','rhodes'],lead:['chip','squelch','pluck'],arp:['chip','bell'],texture:['crackle','zap','texture-grain-air'],sidechain:[false,-3,0.005,0.12],reverb:0.62,width:0.92,loudness:-11.2},
    sections:[['introduction','Machine Wake',4],['establishment','Pattern Logic',8],['variation','Polyrhythm I',8],['hook','Motif Collision',8],['breakdown','Data Sleep',4],['climax','Polyrhythm II',8],['outro','Power Down',4]],
    transitions:['cut','fill','filter-sweep','silence'],energy:[0.25,0.62,0.88,0.98,0.2,1,0.1],parts:{essential:['drums','bass','arp'],optional:['chords','lead','texture','fx'],max:8},production:[0.34,0.72,0.56,0.92],
  },
  neurofunk: {
    id:'neurofunk',label:'Neurofunk',family:'Fast Break & IDM',bpm:[172,176],swing:[0,4],kit:'hard',kits:['hard','909','808'],scales:['minor','phrygian','locrian'],
    rhythm:{backbeat:'broken',syncopation:0.9,subdivision:32,hatFeel:'rolling',ghost:0.68},
    bass:{style:'reese',root:0.74,passing:0.2,sync:0.66,register:[27,48]},
    harmony:{behaviour:'dark-modal',tonic:[47,54],cycles:[4,8],rates:[0.25,0.5],weights:[4.2,0.7,0.8,1.8,1.2,2.4,1.4],extensions:['power','min7','sus2'],pedal:0.42,register:[47,70],articulation:'pad'},
    melody:{bars:4,contour:'descending',repetition:0.72,register:[55,82],density:0.24},
    groove:{kick:[0,10],kickExtra:[2,6,14],kickCount:[2,4],snare:[4,12],snareExtra:[15],hat:'rolling-dnb',open:[2,10,14],openMax:1,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.62,perc:[2,6,14],percMax:3,bass:'reese-space',suppressBass:true,timing:{subdivision:'straight',amount:0.02,max:3},density:[15,50],velocity:[0.9,0.54]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-reese-layered','dist'],chord:['pad','brass'],lead:['dist','hoover'],arp:['chip','pluck'],texture:['dist','texture-grain-air'],sidechain:[true,-8.5,0.002,0.08],reverb:0.56,width:0.98,loudness:-10.2},
    sections:[['introduction','Tension',8],['lift','Bass Reveal',4],['hook','Drop 1',8],['breakdown','Low-End Cut',4],['climax','Drop 2',8],['variation','Neuro Switch',8],['outro','Decay',4]],
    transitions:['snare-roll','riser','drop','silence'],energy:[0.25,0.68,1,0.25,1,0.92,0.12],parts:{essential:['drums','bass'],optional:['texture','lead','arp','fx'],max:6},production:[0.24,0.9,0.78,0.96],
  },
  breakcore: {
    id:'breakcore',label:'Breakcore',family:'Fast Break & IDM',bpm:[160,190],swing:[0,8],kit:'break',kits:['break','404','hard'],scales:['minor','phrygian','harmonic-minor','blues'],
    rhythm:{backbeat:'broken',syncopation:1,subdivision:32,hatFeel:'rolling',ghost:0.78},
    bass:{style:'reese',root:0.7,passing:0.38,sync:0.92,register:[28,52]},
    harmony:{behaviour:'dark-modal',tonic:[48,56],cycles:[1,2,4],rates:[0.5,1,2],weights:[3.2,0.8,1.3,2.2,1.2,2.1,1.8],extensions:['power','min7','dim','sus2'],pedal:0.2,register:[48,76],articulation:'pluck'},
    melody:{bars:1,contour:'leaping',repetition:0.35,register:[55,91],density:0.62},
    groove:{kick:[0,6,10,14],kickExtra:[2,3,5,7,9,11,13,15],kickCount:[3,7],snare:[4,12,15],snareExtra:[2,7,10,14],hat:'breakcore-chopped',open:[2,6,10,14],openMax:3,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.74,perc:[1,5,7,9,11,13,15],percMax:5,bass:'breakcore-chop',suppressBass:false,timing:{subdivision:'straight',amount:0.1,max:7},density:[26,72],velocity:[0.86,0.54]},
    sound:{kick:['kick-tight','kick-808-warm'],snare:['snare-layered','dist'],hat:['hat-crisp'],bass:['bass-reese-layered','dist'],chord:['chip','pad'],lead:['dist','chip','hoover'],arp:['chip','squelch'],texture:['crackle','dist','texture-grain-air'],sidechain:[true,-5.2,0.001,0.07],reverb:0.48,width:1.05,loudness:-9.8},
    sections:[['introduction','Found Break',2],['establishment','Break Surgery',8],['variation','Chop Grid',8],['hook','Amen Storm',8],['breakdown','Hard Cut',4],['climax','Velocity Spike',8],['outro','Tape Stop',2]],
    transitions:['cut','fill','snare-roll','silence'],energy:[0.22,0.82,0.94,1,0.12,1,0.08],parts:{essential:['drums','bass'],optional:['perc','lead','arp','texture','fx'],max:8},production:[0.18,0.92,0.84,1],
  },
  techno: {
    id:'techno',label:'Techno',family:'Four-on-the-Floor',bpm:[128,142],swing:[0,8],kit:'909',kits:['909','808','707'],scales:['phrygian','minor','dorian'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.34,subdivision:16,hatFeel:'straight',ghost:0.18},
    bass:{style:'sub',root:0.88,passing:0.12,sync:0.3,register:[29,49]},
    harmony:{behaviour:'pedal-tonic',tonic:[48,55],cycles:[4,8],rates:[0.25,0.5],weights:[5,1,0.8,1.6,1.0,1.4,1.2],extensions:['power','sus2','min7'],pedal:0.62,register:[49,72],articulation:'pad'},
    melody:{bars:4,contour:'stepwise',repetition:0.84,register:[55,77],density:0.22},
    groove:{kick:[0,4,8,12],kickExtra:[14],kickCount:[4,5],snare:[4,12],snareExtra:[],hat:'four-on-floor-tight',open:[2,6,10,14],openMax:2,ghost:[3,7,11,15],ghostDensity:0.14,perc:[3,6,11,14],percMax:3,bass:'offbeat-house',suppressBass:true,timing:{subdivision:'straight',amount:0.02,max:3},density:[12,42],velocity:[0.88,0.54]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean','organ'],chord:['pad','organ'],lead:['pluck','dist'],arp:['bell','pluck'],texture:['pad','texture-grain-air'],sidechain:[true,-7.8,0.003,0.18],reverb:0.72,width:0.84,loudness:-11},
    sections:[['introduction','DJ Intro',8],['establishment','Groove',8],['variation','Layering',8],['hook','Peak',8],['breakdown','Breakdown',8],['lift','Rebuild',4],['climax','Peak 2',8],['outro','DJ Outro',8]],
    transitions:['filter-sweep','riser','snare-roll','drop'],energy:[0.24,0.55,0.76,1,0.3,0.7,1,0.2],parts:{essential:['drums','bass'],optional:['perc','chords','texture','arp','fx'],max:7},production:[0.38,0.72,0.42,0.88],
  },
  darkpsy: {
    id:'darkpsy',label:'Darkpsy',family:'Psychedelic',bpm:[148,160],swing:[0,0],kit:'synth',kits:['synth','909'],scales:['phrygian','locrian','harmonic-minor'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.24,subdivision:16,hatFeel:'rolling',ghost:0.2},
    bass:{style:'roll',root:0.92,passing:0.12,sync:0.34,register:[28,46]},
    harmony:{behaviour:'pedal-tonic',tonic:[47,54],cycles:[4,8],rates:[0.25,0.5],weights:[6,1.4,0.6,1.0,0.8,1.4,1],extensions:['power','dim','sus2'],pedal:0.7,register:[48,72],articulation:'pluck'},
    melody:{bars:2,contour:'leaping',repetition:0.52,register:[58,88],density:0.48},
    groove:{kick:[0,4,8,12],kickExtra:[],kickCount:[4,4],snare:[4,12],snareExtra:[],hat:'rolling-psy',open:[2,6,10,14],openMax:3,ghost:[3,7,11,15],ghostDensity:0.18,perc:[2,6,10,14],percMax:4,bass:'rolling-16th',suppressBass:true,timing:{subdivision:'straight',amount:0,max:2},density:[18,54],velocity:[0.92,0.54]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-rolling-psy'],chord:['squelch','pad'],lead:['squelch','dist'],arp:['squelch','bell'],texture:['zap','texture-grain-air'],sidechain:[true,-9.5,0.002,0.06],reverb:0.72,width:1.05,loudness:-10},
    sections:[['introduction','Night Entry',8],['lift','Pressure Build',8],['establishment','Hypnotic Run',8],['variation','Twist Layer',8],['breakdown','Shadow Break',4],['climax','Dark Peak',8],['outro','Dissolve',8]],
    transitions:['riser','filter-sweep','cut','drop'],energy:[0.3,0.62,0.85,0.95,0.34,1,0.14],parts:{essential:['drums','bass'],optional:['arp','lead','perc','texture','fx'],max:7},production:[0.48,0.78,0.72,1],
  },
  psycore: {
    id:'psycore',label:'Psycore',family:'Psychedelic',bpm:[170,195],swing:[0,0],kit:'hard',kits:['hard','synth','909'],scales:['phrygian','locrian','harmonic-minor'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.3,subdivision:32,hatFeel:'rolling',ghost:0.24},
    bass:{style:'roll',root:0.9,passing:0.18,sync:0.38,register:[27,46]},
    harmony:{behaviour:'pedal-tonic',tonic:[46,53],cycles:[2,4],rates:[0.25,0.5,1],weights:[6,1.4,0.5,1.0,0.7,1.3,0.9],extensions:['power','dim','min7'],pedal:0.72,register:[46,70],articulation:'pluck'},
    melody:{bars:1,contour:'leaping',repetition:0.44,register:[58,92],density:0.58},
    groove:{kick:[0,4,8,12],kickExtra:[2,6,10,14],kickCount:[4,6],snare:[4,12],snareExtra:[2,6,10,14],hat:'breakcore-chopped',open:[2,6,10,14],openMax:4,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.44,perc:[1,3,5,7,9,11,13,15],percMax:5,bass:'rolling-16th',suppressBass:true,timing:{subdivision:'straight',amount:0,max:2},density:[28,70],velocity:[0.9,0.56]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-rolling-psy','dist'],chord:['squelch','pad'],lead:['squelch','hoover'],arp:['squelch','chip'],texture:['dist','zap','texture-grain-air'],sidechain:[true,-10,0.001,0.05],reverb:0.56,width:1.1,loudness:-9.8},
    sections:[['introduction','Rapid Ignition',4],['lift','Acceleration',4],['hook','Psycore Run',8],['variation','Double-Time Grid',8],['breakdown','Total Cut',4],['climax','Maximum Pressure',8],['outro','Power Drop',4]],
    transitions:['snare-roll','riser','cut','drop'],energy:[0.35,0.72,1,0.96,0.16,1,0.08],parts:{essential:['drums','bass'],optional:['arp','lead','texture','fx'],max:7},production:[0.25,0.92,0.9,1],
  },
  'forest-psy': {
    id:'forest-psy',label:'Forest Psy',family:'Psychedelic',bpm:[145,155],swing:[0,6],kit:'synth',kits:['synth','707','808'],scales:['phrygian','dorian','minor'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.28,subdivision:16,hatFeel:'rolling',ghost:0.3},
    bass:{style:'roll',root:0.88,passing:0.2,sync:0.42,register:[29,47]},
    harmony:{behaviour:'pedal-tonic',tonic:[48,55],cycles:[4,8],rates:[0.25,0.5],weights:[5.5,1.4,0.7,1.2,0.9,1.5,1.1],extensions:['power','sus2','min7'],pedal:0.58,register:[48,73],articulation:'pluck'},
    melody:{bars:2,contour:'stepwise',repetition:0.54,register:[57,84],density:0.4},
    groove:{kick:[0,4,8,12],kickExtra:[],kickCount:[4,4],snare:[4,12],snareExtra:[],hat:'sparse-organic',open:[2,6,10,14],openMax:3,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.32,perc:[1,3,7,11,14],percMax:4,bass:'rolling-16th',suppressBass:true,timing:{subdivision:'straight',amount:0.02,max:3},density:[16,48],velocity:[0.88,0.5]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-rolling-psy'],chord:['pad','pluck'],lead:['squelch','pluck'],arp:['squelch','bell'],texture:['texture-grain-air','crackle','zap'],sidechain:[true,-8.8,0.002,0.08],reverb:0.92,width:1.08,loudness:-10.4},
    sections:[['introduction','Organic Dawn',8],['lift','Forest Motion',8],['establishment','Rooted Pulse',8],['variation','Microtexture Bloom',8],['breakdown','Canopy Break',4],['climax','Deep Forest',8],['outro','Fade Into Leaves',8]],
    transitions:['filter-sweep','riser','cut','drop'],energy:[0.22,0.55,0.78,0.96,0.3,1,0.16],parts:{essential:['drums','bass'],optional:['arp','lead','texture','perc','fx'],max:8},production:[0.68,0.78,0.48,1],
  },
  trance: {
    id:'trance',label:'Trance',family:'Four-on-the-Floor',bpm:[132,140],swing:[0,0],kit:'909',kits:['909','707'],scales:['minor','major','dorian'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.2,subdivision:16,hatFeel:'straight',ghost:0.14},
    bass:{style:'sub',root:0.82,passing:0.18,sync:0.3,register:[31,51]},
    harmony:{behaviour:'progression',tonic:[50,58],cycles:[4,8],rates:[0.5,1],weights:[3.4,1.1,1.4,2.6,1.4,2.1,1.8],extensions:['min7','maj7','sus2','min9'],pedal:0.1,register:[52,80],articulation:'sustained'},
    melody:{bars:4,contour:'arch',repetition:0.7,register:[64,91],density:0.46},
    groove:{kick:[0,4,8,12],kickExtra:[],kickCount:[4,4],snare:[4,12],snareExtra:[],hat:'four-on-floor-tight',open:[2,6,10,14],openMax:2,ghost:[3,7,11,15],ghostDensity:0.12,perc:[7,15],percMax:2,bass:'offbeat-house',suppressBass:true,timing:{subdivision:'straight',amount:0,max:2},density:[12,40],velocity:[0.88,0.54]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean','organ'],chord:['pad','supersaw'],lead:['supersaw','pluck'],arp:['bell','pluck'],texture:['pad','texture-grain-air'],sidechain:[true,-7.5,0.003,0.18],reverb:0.92,width:1.12,loudness:-10.8},
    sections:[['introduction','Atmospheric Intro',8],['establishment','Pulse',8],['lift','Build',8],['hook','Main Theme',8],['breakdown','Emotional Break',8],['climax','Hands-Up Return',8],['outro','Long Outro',8]],
    transitions:['riser','snare-roll','filter-sweep','drop'],energy:[0.18,0.5,0.74,1,0.28,1,0.15],parts:{essential:['drums','bass','chords','lead'],optional:['arp','texture','fx'],max:8},production:[0.78,0.76,0.46,1],
  },
  electronic: {
    id:'electronic',label:'Electronic',family:'Electro & Machine Soul',bpm:[112,134],swing:[0,18],kit:'synth',kits:['synth','808','707','909'],scales:['dorian','minor','major','phrygian'],
    rhythm:{backbeat:'syncopated',syncopation:0.72,subdivision:16,hatFeel:'straight',ghost:0.32},
    bass:{style:'acid',root:0.68,passing:0.38,sync:0.66,register:[30,53]},
    harmony:{behaviour:'modal-loop',tonic:[50,59],cycles:[2,4],rates:[0.5,1],weights:[3.0,1.2,1.5,2.2,1.4,1.9,1.8],extensions:['min7','maj7','sus2','min9'],pedal:0.16,register:[50,78],articulation:'stab'},
    melody:{bars:2,contour:'leaping',repetition:0.62,register:[58,86],density:0.4},
    groove:{kick:[0,6,10],kickExtra:[3,14],kickCount:[2,4],snare:[4,12],snareExtra:[15],hat:'electro-syncopated',open:[2,6,10,14],openMax:1,ghost:[1,5,9,13],ghostDensity:0.28,perc:[2,9,14],percMax:3,bass:'electro-sequence',suppressBass:false,timing:{subdivision:'swing16',amount:0.22,max:6},density:[12,44],velocity:[0.8,0.5]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean','squelch'],chord:['organ','rhodes'],lead:['pluck','chip'],arp:['chip','bell'],texture:['zap','crackle','texture-grain-air'],sidechain:[true,-5.5,0.004,0.13],reverb:0.72,width:0.92,loudness:-11.4},
    sections:[['introduction','Circuit Start',4],['establishment','Machine Groove',8],['variation','Sequence Shift',8],['hook','Main Signal',8],['breakdown','Voltage Drop',4],['climax','Full Circuit',8],['outro','Power Off',4]],
    transitions:['fill','filter-sweep','cut','riser'],energy:[0.22,0.6,0.8,1,0.3,1,0.1],parts:{essential:['drums','bass','arp'],optional:['chords','lead','texture','fx'],max:8},production:[0.42,0.78,0.58,0.92],
  },
  dubstep: {
    id:'dubstep',label:'Dubstep',family:'Heavy & Raw',bpm:[138,142],swing:[0,6],kit:'808',kits:['808','909'],scales:['minor','phrygian','dorian'],
    rhythm:{backbeat:'halftime',syncopation:0.7,subdivision:16,hatFeel:'sparse',ghost:0.22},
    bass:{style:'wobble',root:0.8,passing:0.2,sync:0.7,register:[27,48]},
    harmony:{behaviour:'dark-modal',tonic:[48,55],cycles:[2,4],rates:[0.25,0.5],weights:[4,0.9,0.8,1.8,1.2,2.1,1.2],extensions:['power','min7','sus2'],pedal:0.36,register:[47,72],articulation:'pad'},
    melody:{bars:2,contour:'descending',repetition:0.6,register:[55,82],density:0.3},
    groove:{kick:[0,10],kickExtra:[6,14],kickCount:[2,4],snare:[8],snareExtra:[],hat:'electro-syncopated',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.18,perc:[4,14],percMax:2,bass:'wobble-sustain',suppressBass:true,timing:{subdivision:'straight',amount:0.02,max:3},density:[10,34],velocity:[0.9,0.5]},
    sound:{kick:['kick-tight','kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['bass-reese-layered','sub-clean'],chord:['pad','dist'],lead:['dist','hoover'],arp:['squelch','chip'],texture:['zap','texture-grain-air'],sidechain:[true,-9,0.002,0.12],reverb:0.82,width:0.94,loudness:-10.4},
    sections:[['introduction','Sub Intro',4],['establishment','Half-Time Pulse',8],['lift','Tension',4],['hook','Drop 1',8],['breakdown','Bass Release',4],['climax','Drop 2',8],['outro','Sub Outro',4]],
    transitions:['cut','riser','drop','silence'],energy:[0.2,0.65,0.78,1,0.22,1,0.14],parts:{essential:['drums','bass'],optional:['texture','lead','fx'],max:6},production:[0.38,0.84,0.78,0.88],
  },
  phonk: {
    id:'phonk',label:'Phonk',family:'Heavy & Raw',bpm:[125,150],swing:[0,12],kit:'808',kits:['808','404'],scales:['minor','blues','phrygian'],
    rhythm:{backbeat:'two-and-four',syncopation:0.72,subdivision:32,hatFeel:'rolling',ghost:0.26},
    bass:{style:'808',root:0.84,passing:0.18,sync:0.75,register:[28,48]},
    harmony:{behaviour:'modal-vamp',tonic:[48,56],cycles:[2,4],rates:[0.25,0.5],weights:[4.0,0.8,1.1,1.8,1.1,2.0,1.2],extensions:['min7','power','dim'],pedal:0.26,register:[48,72],articulation:'stab'},
    melody:{bars:2,contour:'descending',repetition:0.72,register:[55,80],density:0.28},
    groove:{kick:[0,6,10],kickExtra:[3,14],kickCount:[2,4],snare:[4,12],snareExtra:[15],hat:'trap-ratchet',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.22,perc:[0,2,3,6,8,10,11,14],percMax:5,bass:'phonk-cowbell',suppressBass:false,timing:{subdivision:'straight',amount:0.1,max:5},density:[16,50],velocity:[0.88,0.5]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['kick-808-warm','dist'],chord:['organ','pad'],lead:['bell','dist'],arp:['bell','chip'],texture:['crackle','dist'],sidechain:[false,-3,0.008,0.16],reverb:0.58,width:0.7,loudness:-10.6},
    sections:[['introduction','Memphis Intro',4],['establishment','Cowbell Motif',8],['hook','Drift',8],['variation','Chopped Loop',8],['breakdown','Tape Drop',4],['climax','Drift 2',8],['outro','Slowdown',4]],
    transitions:['cut','fill','filter-sweep','silence'],energy:[0.22,0.72,1,0.82,0.28,1,0.08],parts:{essential:['drums','bass','lead'],optional:['perc','texture','arp'],max:6},production:[0.22,0.9,0.8,0.76],
  },
  vaporwave: {
    id:'vaporwave',label:'Vaporwave',family:'Heavy & Raw',bpm:[70,94],swing:[12,26],kit:'707',kits:['707','404'],scales:['major','dorian','minor'],
    rhythm:{backbeat:'halftime',syncopation:0.22,subdivision:8,hatFeel:'sparse',ghost:0.12},
    bass:{style:'sub',root:0.88,passing:0.12,sync:0.2,register:[31,51]},
    harmony:{behaviour:'extended-loop',tonic:[50,60],cycles:[4,8],rates:[0.125,0.25],weights:[3.2,1.4,1.8,2.0,1.8,2.2,1.6],extensions:['maj7','min9','maj9','sus2'],pedal:0.12,register:[52,80],articulation:'pad'},
    melody:{bars:4,contour:'arch',repetition:0.88,register:[60,84],density:0.22},
    groove:{kick:[0,8],kickExtra:[12],kickCount:[2,3],snare:[4,12],snareExtra:[],hat:'lofi-house',open:[6,14],openMax:1,ghost:[3,11],ghostDensity:0.08,perc:[6,14],percMax:2,bass:'vaporwave-sustain',suppressBass:false,timing:{subdivision:'swing8',amount:0.26,max:7,snareBias:3,hatBias:3},density:[7,26],velocity:[0.7,0.4]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean'],chord:['rhodes','piano','pad'],lead:['vox','whistle'],arp:['bell','pluck'],texture:['crackle','pad','texture-grain-air'],sidechain:[false,-1,0.02,0.24],reverb:1.05,width:1.12,loudness:-14},
    sections:[['introduction','Slow Fade In',8],['establishment','Sample Drift',8],['variation','Memory Loop',8],['breakdown','Time Stretch',8],['climax','Dream Peak',8],['outro','Tape Fade',8]],
    transitions:['filter-sweep','silence','cut'],energy:[0.18,0.42,0.65,0.3,0.85,0.08],parts:{essential:['drums','chords'],optional:['bass','lead','arp','texture'],max:6},production:[0.82,0.5,0.18,1.05],
  },
  lofi: {
    id:'lofi',label:'Lo-Fi',family:'Heavy & Raw',bpm:[68,88],swing:[28,48],kit:'404',kits:['404'],scales:['minor-pentatonic','blues','dorian'],
    rhythm:{backbeat:'two-and-four',syncopation:0.42,subdivision:16,hatFeel:'swung',ghost:0.2},
    bass:{style:'sub',root:0.82,passing:0.16,sync:0.32,register:[31,51]},
    harmony:{behaviour:'extended-loop',tonic:[50,59],cycles:[2,4,8],rates:[0.25,0.5],weights:[3.4,0.9,1.4,2.2,1.5,2.1,1.5],extensions:['min7','min9','maj7','sus2'],pedal:0.16,register:[50,76],articulation:'sustained'},
    melody:{bars:2,contour:'stepwise',repetition:0.86,register:[58,79],density:0.24},
    groove:{kick:[0,7,10],kickExtra:[14],kickCount:[2,4],snare:[4,12],snareExtra:[],hat:'swung-8',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.16,perc:[6,15],percMax:2,bass:'syncopated-gaps',suppressBass:false,timing:{subdivision:'swing8',amount:0.58,max:9,snareBias:4,hatBias:3,ghostBias:4},density:[8,32],velocity:[0.68,0.38]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean'],chord:['rhodes','piano'],lead:['whistle','vox'],arp:['bell','rhodes'],texture:['crackle','texture-grain-air'],sidechain:[false,-1,0.012,0.2],reverb:0.78,width:0.72,loudness:-14},
    sections:[['introduction','Room Tone',4],['verse','Loop A',8],['variation','Loop B',8],['breakdown','Tape Hiss',4],['climax','Warm Return',8],['outro','Room Tone Out',4]],
    transitions:['cut','silence','fill'],energy:[0.16,0.58,0.72,0.22,0.9,0.12],parts:{essential:['drums','chords'],optional:['bass','lead','texture','perc'],max:6},production:[0.78,0.55,0.16,0.72],
  },
  noise: {
    id:'noise',label:'Noise',family:'Heavy & Raw',bpm:[80,160],swing:[0,16],kit:'synth',kits:['synth','404'],scales:['locrian','phrygian','chromatic' as ScaleId,'minor'],
    rhythm:{backbeat:'broken',syncopation:1,subdivision:32,hatFeel:'sparse',ghost:0.5},
    bass:{style:'wobble',root:0.58,passing:0.54,sync:0.88,register:[28,60]},
    harmony:{behaviour:'dark-modal',tonic:[45,58],cycles:[1,2,4],rates:[0.5,1,2],weights:[2.2,1.4,1.2,1.7,1.5,1.6,1.9],extensions:['dim','aug','power','sus2'],pedal:0.22,register:[45,78],articulation:'pluck'},
    melody:{bars:1,contour:'leaping',repetition:0.26,register:[48,92],density:0.58},
    groove:{kick:[0,5,9,13],kickExtra:[2,7,11,15],kickCount:[2,6],snare:[2,6,11,14],snareExtra:[0,4,8,12],hat:'industrial-stutter',open:[4,8,12,15],openMax:3,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.55,perc:[1,7,13],percMax:4,bass:'industrial-pulse',suppressBass:false,timing:{subdivision:'straight',amount:0.14,max:8},density:[18,60],velocity:[0.82,0.5]},
    sound:{kick:['kick-tight','dist'],snare:['snare-layered','dist'],hat:['hat-crisp'],bass:['dist','bass-reese-layered'],chord:['dist','pad'],lead:['dist','zap'],arp:['chip','dist'],texture:['dist','crackle','texture-grain-air'],sidechain:[false,-2,0.002,0.08],reverb:0.48,width:1.08,loudness:-10},
    sections:[['introduction','Feedback Bed',4],['establishment','Noise Pulse',8],['variation','Feedback Accumulation',8],['breakdown','Signal Drop',4],['climax','Full Noise',8],['outro','Power Collapse',4]],
    transitions:['cut','silence','filter-sweep'],energy:[0.12,0.55,0.85,0.18,1,0.06],parts:{essential:['drums','texture'],optional:['bass','lead','arp','fx'],max:7},production:[0.64,0.92,0.95,1.1],
  },
  'acid-house': {
    id:'acid-house',label:'Acid House',family:'Four-on-the-Floor',bpm:[122,134],swing:[4,16],kit:'707',kits:['707','909','808'],scales:['phrygian','minor','dorian'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.42,subdivision:16,hatFeel:'rolling',ghost:0.18},
    bass:{style:'acid',root:0.7,passing:0.34,sync:0.72,register:[29,49]},
    harmony:{behaviour:'pedal-tonic',tonic:[48,55],cycles:[2,4,8],rates:[0.25,0.5,1],weights:[5.5,1.4,0.6,1.1,0.9,1.5,1.1],extensions:['power','sus2','min7'],pedal:0.62,register:[49,74],articulation:'pluck'},
    melody:{bars:2,contour:'leaping',repetition:0.6,register:[58,87],density:0.42},
    groove:{kick:[0,4,8,12],kickExtra:[14],kickCount:[4,5],snare:[4,12],snareExtra:[],hat:'acid-electro',open:[2,6,10,14],openMax:2,ghost:[3,7,11,15],ghostDensity:0.18,perc:[3,11,14],percMax:3,bass:'acid-16th',suppressBass:true,timing:{subdivision:'swing16',amount:0.18,max:5},density:[14,48],velocity:[0.86,0.5]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['squelch','sub-clean'],chord:['pluck','organ'],lead:['squelch','zap'],arp:['squelch','bell'],texture:['zap','texture-grain-air'],sidechain:[true,-8.2,0.002,0.08],reverb:0.68,width:0.92,loudness:-10.8},
    sections:[['introduction','303 Intro',8],['establishment','Acid Pattern',8],['variation','Filter Motion',8],['breakdown','Resonance Break',4],['lift','Filter Build',4],['climax','Acid Peak',8],['outro','DJ Outro',8]],
    transitions:['filter-sweep','riser','cut','drop'],energy:[0.24,0.62,0.82,0.28,0.68,1,0.18],parts:{essential:['drums','bass','arp'],optional:['lead','perc','texture','fx'],max:7},production:[0.45,0.78,0.6,0.96],
  },
  synthpop: {
    id:'synthpop',label:'Synthpop',family:'Pop & Songcraft',bpm:[108,128],swing:[0,8],kit:'707',kits:['707','909','synth'],scales:['major','minor','dorian'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.24,subdivision:16,hatFeel:'straight',ghost:0.12},
    bass:{style:'sub',root:0.78,passing:0.28,sync:0.32,register:[31,53]},
    harmony:{behaviour:'progression',tonic:[52,60],cycles:[4,8],rates:[0.5,1],weights:[3.4,1.6,1.5,2.8,1.6,2.1,1.7],extensions:['maj7','min7','maj9','min9','sus2'],pedal:0.06,register:[52,80],articulation:'sustained'},
    melody:{bars:2,contour:'arch',repetition:0.76,register:[64,91],density:0.44},
    groove:{kick:[0,4,8,12],kickExtra:[],kickCount:[4,4],snare:[4,12],snareExtra:[],hat:'straight-pop',open:[2,6,10,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.08,perc:[3,11],percMax:2,bass:'synthpop-rooted',suppressBass:true,timing:{subdivision:'straight',amount:0,max:2},density:[12,38],velocity:[0.82,0.52]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean','organ'],chord:['piano','rhodes','pad'],lead:['supersaw','pluck'],arp:['bell','pluck'],texture:['pad','texture-grain-air'],sidechain:[true,-5.8,0.004,0.16],reverb:0.82,width:1,loudness:-11.2},
    sections:[['introduction','Intro',4],['verse','Verse 1',8],['hook','Chorus',8],['verse','Verse 2',8],['breakdown','Middle Eight',8],['climax','Final Chorus',8],['outro','Outro',4]],
    transitions:['riser','filter-sweep','fill','drop'],energy:[0.2,0.62,0.92,0.7,0.42,1,0.14],parts:{essential:['drums','bass','chords','lead'],optional:['arp','texture'],max:7},production:[0.6,0.72,0.35,0.96],
  },
  hyperpop: {
    id:'hyperpop',label:'Hyperpop',family:'Pop & Songcraft',bpm:[140,178],swing:[0,12],kit:'808',kits:['808','404','synth'],scales:['major','minor','lydian','phrygian'],
    rhythm:{backbeat:'halftime',syncopation:0.86,subdivision:32,hatFeel:'rolling',ghost:0.44},
    bass:{style:'808',root:0.72,passing:0.32,sync:0.84,register:[28,52]},
    harmony:{behaviour:'progression',tonic:[52,62],cycles:[2,4],rates:[0.5,1,2],weights:[3.2,1.0,1.4,2.2,1.5,2.3,1.6],extensions:['maj7','min7','maj9','min9','aug'],pedal:0.06,register:[55,84],articulation:'pluck'},
    melody:{bars:1,contour:'leaping',repetition:0.6,register:[67,96],density:0.64},
    groove:{kick:[0,3,7,10,14],kickExtra:[1,5,9,13],kickCount:[3,6],snare:[4,12],snareExtra:[15],hat:'trap-ratchet',open:[6,14],openMax:1,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.38,perc:[1,5,9,13],percMax:4,bass:'trap-808-slide',suppressBass:false,timing:{subdivision:'straight',amount:0.08,max:6},density:[20,60],velocity:[0.84,0.54]},
    sound:{kick:['kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['kick-808-warm','dist'],chord:['supersaw','chip'],lead:['supersaw','vox','chip'],arp:['chip','bell'],texture:['dist','crackle','texture-grain-air'],sidechain:[true,-7,0.002,0.1],reverb:0.7,width:1.12,loudness:-9.8},
    sections:[['introduction','Glitched Intro',2],['verse','Verse',8],['hook','Hyper-Chorus',8],['variation','Speed Switch',8],['breakdown','Vocal Void',4],['climax','Final Hyper-Chorus',8],['outro','Hard Reset',2]],
    transitions:['cut','riser','snare-roll','drop'],energy:[0.25,0.82,1,0.88,0.22,1,0.08],parts:{essential:['drums','bass','lead'],optional:['chords','arp','texture','fx'],max:8},production:[0.32,0.86,0.88,1.1],
  },
  'experimental-hip-hop': {
    id:'experimental-hip-hop',label:'Experimental Hip-Hop',family:'Hip-Hop & Bounce',bpm:[78,116],swing:[0,24],kit:'404',kits:['404','808','synth'],scales:['blues','minor-pentatonic','phrygian','dorian'],
    rhythm:{backbeat:'broken',syncopation:0.96,subdivision:32,hatFeel:'rolling',ghost:0.56},
    bass:{style:'808',root:0.68,passing:0.42,sync:0.9,register:[28,52]},
    harmony:{behaviour:'modal-vamp',tonic:[48,58],cycles:[1,2,4],rates:[0.5,1,2],weights:[3.0,1.2,1.5,2.0,1.2,2.2,1.5],extensions:['min7','dim','aug','power','sus2'],pedal:0.14,register:[48,76],articulation:'stab'},
    melody:{bars:1,contour:'call-response',repetition:0.34,register:[56,86],density:0.48},
    groove:{kick:[0,3,7,10,14],kickExtra:[1,5,9,13],kickCount:[2,6],snare:[4,11,14],snareExtra:[2,7,12,15],hat:'industrial-stutter',open:[6,14],openMax:1,ghost:[1,3,5,7,9,11,13,15],ghostDensity:0.44,perc:[2,5,10,15],percMax:4,bass:'breakcore-chop',suppressBass:false,timing:{subdivision:'straight',amount:0.1,max:8},density:[18,58],velocity:[0.82,0.5]},
    sound:{kick:['kick-808-warm','kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['dist','sub-clean'],chord:['rhodes','dist'],lead:['dist','vox','chip'],arp:['chip','bell'],texture:['crackle','dist','texture-grain-air'],sidechain:[false,-3,0.002,0.1],reverb:0.55,width:1.04,loudness:-10.3},
    sections:[['introduction','Cold Open',2],['verse','Verse 1',8],['hook','Abrupt Hook',4],['variation','Sample Collision',8],['breakdown','False Ending',4],['climax','Last Verse',8],['outro','Hard Cut',2]],
    transitions:['cut','silence','fill','filter-sweep'],energy:[0.18,0.74,0.92,0.68,0.16,1,0.05],parts:{essential:['drums','bass'],optional:['lead','chords','texture','perc','fx'],max:8},production:[0.32,0.88,0.76,0.94],
  },
  'industrial-hip-hop': {
    id:'industrial-hip-hop',label:'Industrial Hip-Hop',family:'Hip-Hop & Bounce',bpm:[88,132],swing:[0,10],kit:'hard',kits:['hard','808','synth'],scales:['phrygian','locrian','minor'],
    rhythm:{backbeat:'halftime',syncopation:0.88,subdivision:16,hatFeel:'sparse',ghost:0.28},
    bass:{style:'wobble',root:0.78,passing:0.18,sync:0.8,register:[27,49]},
    harmony:{behaviour:'dark-modal',tonic:[47,55],cycles:[1,2,4],rates:[0.25,0.5],weights:[4.6,0.8,0.8,1.8,1.0,2.0,1.3],extensions:['power','dim','min7'],pedal:0.42,register:[47,73],articulation:'pad'},
    melody:{bars:2,contour:'descending',repetition:0.46,register:[54,82],density:0.28},
    groove:{kick:[0,4,7,10,12],kickExtra:[2,14],kickCount:[3,5],snare:[8],snareExtra:[4,12],hat:'industrial-stutter',open:[6,14],openMax:1,ghost:[3,7,11,15],ghostDensity:0.22,perc:[1,5,9,13],percMax:4,bass:'industrial-pulse',suppressBass:false,timing:{subdivision:'straight',amount:0.04,max:5},density:[14,42],velocity:[0.9,0.5]},
    sound:{kick:['kick-tight','kick-808-warm'],snare:['snare-layered'],hat:['hat-crisp'],bass:['dist','bass-reese-layered'],chord:['dist','pad'],lead:['dist','hoover'],arp:['chip','dist'],texture:['dist','crackle','texture-grain-air'],sidechain:[true,-6.5,0.002,0.12],reverb:0.48,width:0.94,loudness:-9.9},
    sections:[['introduction','Industrial Pulse',4],['verse','Verse 1',8],['hook','Impact',8],['verse','Verse 2',8],['breakdown','Machine Pause',4],['climax','Final Impact',8],['outro','Shutdown',4]],
    transitions:['cut','silence','snare-roll','drop'],energy:[0.2,0.72,1,0.75,0.14,1,0.06],parts:{essential:['drums','bass'],optional:['lead','texture','fx'],max:6},production:[0.22,0.92,0.92,0.9],
  },
  'acid-electro': {
    id:'acid-electro',label:'Acid Electro',family:'Electro & Machine Soul',bpm:[128,148],swing:[0,16],kit:'synth',kits:['synth','707','909'],scales:['dorian','phrygian','minor'],
    rhythm:{backbeat:'broken',syncopation:0.84,subdivision:16,hatFeel:'rolling',ghost:0.34},
    bass:{style:'acid',root:0.68,passing:0.44,sync:0.84,register:[29,52]},
    harmony:{behaviour:'modal-loop',tonic:[50,60],cycles:[2,4],rates:[0.5,1],weights:[3.0,1.4,1.2,2.1,1.6,1.9,1.7],extensions:['min7','maj7','sus2','maj9'],pedal:0.15,register:[50,78],articulation:'pluck'},
    melody:{bars:2,contour:'leaping',repetition:0.58,register:[58,88],density:0.45},
    groove:{kick:[0,6,10,14],kickExtra:[3,7,11],kickCount:[3,5],snare:[4,12,15],snareExtra:[7],hat:'acid-electro',open:[2,6,10,14],openMax:2,ghost:[1,5,9,13],ghostDensity:0.32,perc:[1,5,9,13],percMax:4,bass:'acid-16th',suppressBass:false,timing:{subdivision:'straight',amount:0.06,max:4},density:[16,48],velocity:[0.8,0.52]},
    sound:{kick:['kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['squelch','sub-clean'],chord:['organ','rhodes'],lead:['squelch','pluck','chip'],arp:['squelch','bell'],texture:['crackle','texture-grain-air','zap'],sidechain:[true,-5.8,0.003,0.11],reverb:0.74,width:0.92,loudness:-10.8},
    sections:[['introduction','Tape Start',4],['establishment','Electro Pulse',8],['variation','Acid Sequence',8],['hook','Main Circuit',8],['breakdown','Melodic Interlude',4],['climax','Acid Circuit 2',8],['outro','Tape End',4]],
    transitions:['cut','filter-sweep','fill','riser'],energy:[0.24,0.62,0.82,1,0.3,1,0.1],parts:{essential:['drums','bass','arp'],optional:['lead','chords','texture','fx'],max:7},production:[0.48,0.75,0.62,0.94],
  },
  'lofi-house': {
    id:'lofi-house',label:'Lo-Fi House',family:'House & Left-Field Club',bpm:[116,128],swing:[8,24],kit:'707',kits:['707','404','909'],scales:['dorian','minor','major'],
    rhythm:{backbeat:'four-on-floor',syncopation:0.42,subdivision:16,hatFeel:'swung',ghost:0.18},
    bass:{style:'organ',root:0.76,passing:0.25,sync:0.52,register:[31,53]},
    harmony:{behaviour:'extended-loop',tonic:[50,60],cycles:[4,8],rates:[0.25,0.5,1],weights:[3.2,1.3,1.5,2.3,1.5,2.0,1.6],extensions:['maj7','min7','maj9','min9','sus2'],pedal:0.12,register:[52,78],articulation:'sustained'},
    melody:{bars:2,contour:'arch',repetition:0.72,register:[60,84],density:0.3},
    groove:{kick:[0,4,8,12],kickExtra:[14],kickCount:[4,5],snare:[4,12],snareExtra:[],hat:'lofi-house',open:[2,6,10,14],openMax:2,ghost:[3,7,11,15],ghostDensity:0.14,perc:[3,7,11,15],percMax:3,bass:'lofi-root-fifth',suppressBass:true,timing:{subdivision:'swing16',amount:0.32,max:7,snareBias:2,hatBias:2,ghostBias:3},density:[11,38],velocity:[0.72,0.44]},
    sound:{kick:['kick-808-warm','kick-tight'],snare:['snare-layered'],hat:['hat-crisp'],bass:['sub-clean','organ'],chord:['rhodes','piano','organ'],lead:['vox','pluck'],arp:['bell','rhodes'],texture:['crackle','pad','texture-grain-air'],sidechain:[true,-5.2,0.006,0.18],reverb:0.92,width:0.88,loudness:-12.8},
    sections:[['introduction','Long DJ Intro',8],['establishment','Dusty Groove',8],['variation','Sample Layer',8],['hook','Warm Hook',8],['breakdown','Soft Focus Break',4],['climax','Memory Return',8],['outro','Long Outro',8]],
    transitions:['filter-sweep','cut','fill','silence'],energy:[0.18,0.55,0.72,0.92,0.32,1,0.12],parts:{essential:['drums','bass','chords'],optional:['lead','arp','texture','perc'],max:7},production:[0.76,0.66,0.24,0.9],
  },
};

const grooveRoles: GrooveRole[] = ['kick','snare','closedHat','openHat','ghost','percussion','bassPulse'];

export function getGenreIdentitySpec(genreId: string): IdentitySpec | undefined {
  return S[genreId];
}

export function buildIdentityCompositionProfile(spec: IdentitySpec): CompositionProfile {
  const sectionLengths = Object.fromEntries(spec.sections.map(([, name, bars]) => [name, bars]));
  return {
    genreId: spec.id,
    label: spec.label,
    family: spec.family,
    bpmRange: [...spec.bpm],
    swingRange: [...spec.swing],
    defaultKit: spec.kit,
    preferredKits: [...spec.kits],
    preferredScales: [...spec.scales],
    rhythm: {
      backbeat: spec.rhythm.backbeat,
      syncopation: spec.rhythm.syncopation,
      subdivision: spec.rhythm.subdivision,
      hatFeel: spec.rhythm.hatFeel,
      ghostNoteDensity: spec.rhythm.ghost,
    },
    bass: {
      style: spec.bass.style,
      rootEmphasis: spec.bass.root,
      passingNotes: spec.bass.passing,
      syncopation: spec.bass.sync,
      register: [...spec.bass.register],
    },
    harmony: {
      chordsPerBar: spec.harmony.rates[0],
      movement: spec.harmony.behaviour === 'pedal-tonic' ? 'static-pedal' :
        spec.harmony.behaviour === 'extended-loop' ? 'modal-loop' :
        spec.harmony.behaviour === 'sparse-groove' ? 'two-chord-vamp' :
        spec.harmony.behaviour === 'modal-vamp' ? 'two-chord-vamp' : 'progression',
      modalCharacter: spec.scales[0],
      extensions: [...spec.harmony.extensions],
      voiceLead: spec.harmony.behaviour !== 'pedal-tonic',
    },
    melody: {
      motifBars: spec.melody.bars,
      contour: spec.melody.contour,
      repetition: spec.melody.repetition,
      register: [...spec.melody.register],
      density: spec.melody.density,
    },
    arrangement: {
      sectionLengths,
      energyCurve: [...spec.energy],
      preferredTransitions: [...spec.transitions],
    },
    orchestration: {
      essentialRoles: [...spec.parts.essential],
      optionalRoles: [...spec.parts.optional],
      maxSimultaneousParts: spec.parts.max,
    },
    production: {
      space: spec.production[0],
      dynamics: spec.production[1],
      drive: spec.production[2],
      stereoWidth: spec.production[3],
    },
  };
}

export function buildIdentityGrooveGrammar(spec: IdentitySpec): GrooveGrammar {
  const [lowAccent, lowHat] = spec.groove.velocity;
  const timing = spec.groove.timing;
  const laneFeel: Record<GrooveRole, number> = {
    kick: 0.08,
    snare: 0.18,
    closedHat: timing.amount > 0 ? 0.95 : 0.2,
    openHat: timing.amount > 0 ? 0.75 : 0.15,
    ghost: timing.amount > 0 ? 0.9 : 0.25,
    percussion: timing.amount > 0 ? 0.7 : 0.2,
    bassPulse: timing.amount > 0 ? 0.42 : 0.1,
  };
  const laneBiasTicks: Record<GrooveRole, number> = {
    kick: 0,
    snare: timing.snareBias ?? (timing.amount > 0 ? 1 : 0),
    closedHat: timing.hatBias ?? (timing.amount > 0 ? 2 : 0),
    openHat: timing.hatBias ?? (timing.amount > 0 ? 1 : 0),
    ghost: timing.ghostBias ?? (timing.amount > 0 ? 3 : 0),
    percussion: timing.hatBias ?? (timing.amount > 0 ? 1 : 0),
    bassPulse: timing.snareBias ?? 0,
  };
  const upper = Math.min(1, lowHat + 0.28);
  return {
    profileId: spec.id,
    label: spec.label,
    bpmRange: [...spec.bpm],
    kickAnchors: [...spec.groove.kick],
    kickOptionalPool: [...spec.groove.kickExtra],
    kickMinPerBar: spec.groove.kickCount[0],
    kickMaxPerBar: spec.groove.kickCount[1],
    snareAnchors: [...spec.groove.snare],
    snareOptionalPool: [...spec.groove.snareExtra],
    hatStyle: spec.groove.hat,
    openHatPool: [...spec.groove.open],
    openHatMaxPerBar: spec.groove.openMax,
    ghostPool: [...spec.groove.ghost],
    ghostDensity: spec.groove.ghostDensity,
    percPool: [...spec.groove.perc],
    percMaxPerBar: spec.groove.percMax,
    bassMode: spec.groove.bass,
    suppressBassOnKick: spec.groove.suppressBass,
    timing: {
      subdivision: timing.subdivision,
      amount: timing.amount,
      laneFeel,
      laneBiasTicks,
      maxMicroOffsetTicks: timing.max,
    },
    velocityBands: {
      kick: [Math.max(0.55, lowAccent), Math.min(1, lowAccent + 0.14)],
      snare: [Math.max(0.5, lowAccent - 0.08), Math.min(1, lowAccent + 0.1)],
      closedHat: [Math.max(0.25, lowHat - 0.12), upper],
      openHat: [Math.max(0.35, lowHat + 0.04), Math.min(1, upper + 0.1)],
      ghost: [0.2, 0.42],
      percussion: [Math.max(0.28, lowHat - 0.04), Math.min(1, upper + 0.02)],
      bassPulse: [Math.max(0.55, lowAccent - 0.08), Math.min(1, lowAccent + 0.08)],
    },
    densityBounds: [...spec.groove.density],
  };
}

export function buildIdentityHarmonicProfile(spec: IdentitySpec): ProgressionProfile {
  return {
    genreId: spec.id,
    label: spec.label,
    behaviour: spec.harmony.behaviour,
    permittedScales: [...spec.scales],
    tonicRange: [...spec.harmony.tonic],
    cycleBarsOptions: [...spec.harmony.cycles],
    harmonicRhythmOptions: [...spec.harmony.rates],
    degreeWeights: [...spec.harmony.weights],
    extensionPool: [...spec.harmony.extensions],
    pedalChance: spec.harmony.pedal,
    chordRegister: [...spec.harmony.register],
    articulation: spec.harmony.articulation,
    maxAvgVoiceMove: spec.harmony.behaviour === 'pedal-tonic' ? 6.5 : 5.2,
  };
}

export function buildIdentitySoundProfile(spec: IdentitySpec): GenreSoundProfile {
  return {
    genreId: spec.id,
    label: spec.label,
    preferredInstruments: {
      kick: [...spec.sound.kick],
      snare: [...spec.sound.snare],
      hat: [...spec.sound.hat],
      bass: [...spec.sound.bass],
      chord: [...spec.sound.chord],
      lead: [...spec.sound.lead],
      arp: [...spec.sound.arp],
      texture: [...spec.sound.texture],
    },
    sidechain: {
      enabled: spec.sound.sidechain[0],
      depthDb: spec.sound.sidechain[1],
      attackSec: spec.sound.sidechain[2],
      releaseSec: spec.sound.sidechain[3],
    },
    reverbSendScale: spec.sound.reverb,
    stereoWidthScale: spec.sound.width,
    targetLoudnessDbfs: spec.sound.loudness,
  };
}

function roleForSection(name: string, role: SectionRole): SectionRole {
  const lower = name.toLowerCase();
  if (lower.includes('intro') || lower.includes('open') || lower.includes('count')) return 'introduction';
  if (lower.includes('verse')) return 'verse';
  if (lower.includes('hook') || lower.includes('chorus') || lower.includes('peak') || lower.includes('drop')) return 'hook';
  if (lower.includes('break') || lower.includes('pause') || lower.includes('void') || lower.includes('cut')) return 'breakdown';
  if (lower.includes('build') || lower.includes('rebuild') || lower.includes('pressure') || lower.includes('lift')) return 'lift';
  if (lower.includes('outro') || lower.includes('fade') || lower.includes('shutdown') || lower.includes('power off')) return 'outro';
  if (lower.includes('final') || lower.includes('return') || lower.includes('2') || lower.includes('full')) return 'climax';
  return role;
}

export function buildIdentityArrangementForm(spec: IdentitySpec): FormSlot[] {
  return spec.sections.map(([role, name, bars]) => ({
    role: roleForSection(name, role),
    name,
    bars,
  }));
}

export function listExplicitGenreIdentityIds(): string[] {
  return Object.keys(S);
}
