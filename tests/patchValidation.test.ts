import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import { validateStudioPatch } from '../src/utils/validateStudioPatch';

const base = clonePatch(BUILTIN_PRESETS[0]);
base.arrangement = [{ name: 'Intro', bars: 4, off: ['lead', 'arp'] }];
base.channelFx = {
  lead: { tune: -3, attack: 1.2, decay: 0.8, cutoff: 6400, resonance: 1.4, drive: 0.2, chorus: 0.25, delay: 0.3, reverb: 0.2, pan: -0.1 },
};
base.synth.byte.bass = { type: '808', rootHz: 55, gate: 4, slide: true, cutoff: 900 };
base.visual.audioControlRoutes = [{
  id: 'low-to-glow', enabled: true, minHz: 35, maxHz: 180,
  target: 'glow', amount: 0.8, smoothing: 0.72,
}];
validateStudioPatch(base, 'valid extended patch');

const invalidAudioRange = clonePatch(base);
invalidAudioRange.visual.audioControlRoutes = [{
  id: 'bad-range', enabled: true, minHz: 300, maxHz: 120,
  target: 'glow', amount: 0.8, smoothing: 0.72,
}];
assert.throws(() => validateStudioPatch(invalidAudioRange), /maxHz must be greater/);

const invalidAudioTarget = clonePatch(base);
invalidAudioTarget.visual.audioControlRoutes = [{
  id: 'bad-target', enabled: true, minHz: 35, maxHz: 180,
  target: 'unknown' as never, amount: 0.8, smoothing: 0.72,
}];
assert.throws(() => validateStudioPatch(invalidAudioTarget), /target is not a supported/);

const excessiveAudioRoutes = clonePatch(base);
excessiveAudioRoutes.visual.audioControlRoutes = Array.from({ length: 5 }, (_, index) => ({
  id: `route-${index}`, enabled: true, minHz: 35, maxHz: 180,
  target: 'glow' as const, amount: 0.8, smoothing: 0.72,
}));
assert.throws(() => validateStudioPatch(excessiveAudioRoutes), /at most four routes/);

const badArrangement = clonePatch(base);
badArrangement.arrangement = [{ name: 'Drop', bars: 4, off: ['not-a-channel' as never] }];
assert.throws(() => validateStudioPatch(badArrangement), /unsupported channel/);

const duplicateMute = clonePatch(base);
duplicateMute.arrangement = [{ name: 'Drop', bars: 4, off: ['lead', 'lead'] }];
assert.throws(() => validateStudioPatch(duplicateMute), /duplicate channel/);

const excessiveArrangement = clonePatch(base);
excessiveArrangement.arrangement = Array.from({ length: 5 }, (_, index) => ({
  name: `Section ${index + 1}`, bars: 32, off: [],
}));
assert.throws(() => validateStudioPatch(excessiveArrangement), /128 total bars/);

const badFx = clonePatch(base);
badFx.channelFx = { lead: { tune: 25 } };
assert.throws(() => validateStudioPatch(badFx), /between -24 and 24/);

const badFxName = clonePatch(base);
badFxName.channelFx = { lead: { mystery: 0.5 } as never };
assert.throws(() => validateStudioPatch(badFxName), /unsupported effect/);

const badInstrument = clonePatch(base);
badInstrument.synth.lead.instrument = 'not-a-real-instrument';
assert.throws(() => validateStudioPatch(badInstrument), /supported instrument/);

const badBass = clonePatch(base);
badBass.synth.byte.bass = { type: 'impossible' as never, rootHz: 55, gate: 4, slide: false, cutoff: 900 };
assert.throws(() => validateStudioPatch(badBass), /bass.type is not supported/);

process.stdout.write('Extended patch validation tests passed.\n');
