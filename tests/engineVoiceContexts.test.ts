import assert from 'node:assert/strict';
import { GENRE_PRESETS } from '../src/data/presets';
import { SeededRNG } from '../src/utils/prng';
import {
  refreshExtendedVoiceContext,
  refreshVoiceContext,
  type ExtendedVoiceContextInputs,
  type VoiceContextInputs,
} from '../src/audio/engineVoiceContexts';

const patchA = GENRE_PRESETS[0];
const patchB = GENRE_PRESETS[1];
assert.ok(patchA && patchB, 'Voice-context tests require built-in patches.');

const ctx = {} as BaseAudioContext;
const ctxB = {} as BaseAudioContext;
const destA = {} as AudioNode;
const destB = {} as AudioNode;
const limiterA = {} as AudioNode;
const limiterB = {} as AudioNode;
const rngA = new SeededRNG('voice-context-a');
const rngB = new SeededRNG('voice-context-b');
const pulseA = () => undefined;
const pulseB = () => undefined;
const panA = () => 1;
const panB = () => -1;
const bytebeatA = () => null;
const bytebeatB = () => null;

const baseA: VoiceContextInputs = {
  ctx,
  dest: destA,
  limiter: limiterA,
  patch: patchA,
  rng: rngA,
  impulseBuffer: null,
  whiteBuffer: null,
  pinkBuffer: null,
  modActive: false,
  modX: 0.5,
  modY: 0.5,
  nextTonePan: panA,
  getBytebeatBuffer: bytebeatA,
  onPulse: pulseA,
};
const baseFirst = refreshVoiceContext(null, baseA);
const baseB: VoiceContextInputs = {
  ...baseA,
  ctx: ctxB,
  dest: destB,
  limiter: limiterB,
  patch: patchB,
  rng: rngB,
  modActive: true,
  modX: 0.2,
  modY: 0.8,
  nextTonePan: panB,
  getBytebeatBuffer: bytebeatB,
  onPulse: pulseB,
};
const baseSecond = refreshVoiceContext(baseFirst, baseB);
assert.equal(baseSecond, baseFirst, 'Base context refresh must preserve the cached object.');
assert.equal(baseSecond.ctx, ctx, 'Base context refresh must preserve the original audio context.');
assert.equal(baseSecond.limiter, limiterA, 'Base context refresh must preserve the original limiter.');
assert.equal(baseSecond.dest, destB);
assert.equal(baseSecond.patch, patchB);
assert.equal(baseSecond.rng, rngB);
assert.equal(baseSecond.modActive, true);
assert.equal(baseSecond.modX, 0.2);
assert.equal(baseSecond.modY, 0.8);
assert.equal(baseSecond.nextTonePan, panA, 'Stable callbacks must not be replaced on refresh.');
assert.equal(baseSecond.getBytebeatBuffer, bytebeatA);
assert.equal(baseSecond.onPulse, pulseA);

const lastLeadA = () => 100;
const lastLeadB = () => 200;
const previousBassA = () => 48;
const previousBassB = () => 52;
const setBassA = () => undefined;
const setBassB = () => undefined;
const arpA = () => 1;
const arpB = () => 2;
const extendedA: ExtendedVoiceContextInputs = {
  ctx,
  dest: destA,
  patch: patchA,
  rng: rngA,
  whiteBuffer: null,
  pinkBuffer: null,
  modActive: false,
  modX: 0.5,
  modY: 0.5,
  lastLeadFreq: 110,
  setLastLeadFreq: lastLeadA,
  getPreviousBassFrequency: previousBassA,
  setPreviousBassFrequency: setBassA,
  arpStepCounter: 4,
  nextArpStep: arpA,
  onPulse: pulseA,
};
const extendedFirst = refreshExtendedVoiceContext(null, extendedA);
const extendedB: ExtendedVoiceContextInputs = {
  ...extendedA,
  ctx: ctxB,
  dest: destB,
  patch: patchB,
  rng: rngB,
  modActive: true,
  modX: 0.25,
  modY: 0.75,
  lastLeadFreq: 220,
  setLastLeadFreq: lastLeadB,
  getPreviousBassFrequency: previousBassB,
  setPreviousBassFrequency: setBassB,
  arpStepCounter: 9,
  nextArpStep: arpB,
  onPulse: pulseB,
};
const extendedSecond = refreshExtendedVoiceContext(extendedFirst, extendedB);
assert.equal(extendedSecond, extendedFirst, 'Extended context refresh must preserve the cached object.');
assert.equal(extendedSecond.ctx, ctx, 'Extended refresh must preserve the original audio context.');
assert.equal(extendedSecond.dest, destB);
assert.equal(extendedSecond.patch, patchB);
assert.equal(extendedSecond.rng, rngB);
assert.equal(extendedSecond.modActive, true);
assert.equal(extendedSecond.modX, 0.25);
assert.equal(extendedSecond.modY, 0.75);
assert.equal(extendedSecond.lastLeadFreq, 220);
assert.equal(extendedSecond.arpStepCounter, 9);
assert.equal(extendedSecond.setLastLeadFreq, lastLeadA);
assert.equal(extendedSecond.getPreviousBassFrequency, previousBassA);
assert.equal(extendedSecond.setPreviousBassFrequency, setBassA);
assert.equal(extendedSecond.nextArpStep, arpA);
assert.equal(extendedSecond.onPulse, pulseA);

process.stdout.write('Cached audio voice-context refresh tests passed.\\n');
