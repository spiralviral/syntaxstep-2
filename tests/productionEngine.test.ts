import assert from 'node:assert/strict';
import {
  BENCHMARK_SOUND_PROFILES,
  generateFullSong,
  listCompositionGenreIds,
  selectOrchestration,
} from '../src/composer';
import { generateDeterministicRoomImpulse } from '../src/audio/fxBus';
import { INSTRUMENT_CATALOG, getInstrumentDefinition, listInstrumentsByFamily } from '../src/audio/instruments/catalog';
import { buildLayeredBass, buildLayeredKick, buildLayeredSnare, normalizeLayerGains } from '../src/audio/instruments/layers';
import { LOCAL_SAMPLE_BANK, selectSampleAsset } from '../src/audio/samples/bank';
import { loadSampleBankFromDisk } from '../scripts/seed-quality/sampleBank';
import { SampleChokeTracker } from '../src/audio/samples/voice';
import { computeAutoMixPlan } from '../src/audio/processing/buses';
import { applyGenreMasterProcessing, applyTransparentLimiter, getMasterProfileForGenre } from '../src/audio/processing/master';
import { analyzeAudioBuffer } from '../src/audio/processing/metering';
import { buildSidechainGainCurve } from '../src/audio/processing/sidechain';
import { renderTimelineOffline, resolveOfflinePartRole } from '../src/audio/render/offlineRenderer';
import type { CompiledArrangementTimeline } from '../src/composer/arrangement/types';
import { validateRenderedAudio } from '../src/audio/render/validate';
import { encodeWavPcm } from '../src/audio/render/wavEncoder';
import { createSeedStreams } from '../src/composer/seedStreams';

const BENCHMARKS = ['hip-hop', 'ukg', 'house', 'dnb', 'psytrance'] as const;

// 1. Deterministic room reverb impulse (no Math.random())
const irA = generateDeterministicRoomImpulse(48000, 'SS-IR-TEST', 0.25);
const irB = generateDeterministicRoomImpulse(48000, 'SS-IR-TEST', 0.25);
const irC = generateDeterministicRoomImpulse(48000, 'SS-IR-OTHER', 0.25);
assert.deepEqual(irA.left, irB.left, 'Identical seed must produce identical left IR.');
assert.deepEqual(irA.right, irB.right, 'Identical seed must produce identical right IR.');
assert.notDeepEqual(irA.left, irC.left, 'Different seeds must produce distinct IRs.');

// 2. Unified instrument catalog preserves all 20 legacy instruments + layered additions.
assert.ok(INSTRUMENT_CATALOG.length >= 28);
assert.ok(listInstrumentsByFamily('kick').length >= 2);
assert.ok(listInstrumentsByFamily('bass').length >= 2);
assert.ok(listInstrumentsByFamily('chord').length >= 4);

const kickLayers = normalizeLayerGains(buildLayeredKick({}));
const snareLayers = normalizeLayerGains(buildLayeredSnare({}));
const bassLayers = normalizeLayerGains(buildLayeredBass({}));
assert.equal(kickLayers.length, 3);
assert.equal(snareLayers.length, 3);
assert.equal(bassLayers.length, 3);

// 3. Curated offline sample bank: licensing metadata, velocity layers, round-robin, choke groups.
assert.ok(LOCAL_SAMPLE_BANK.every((s) => s.license.length > 0 && s.attribution.length > 0));
const rrRng = createSeedStreams('SS-RR').sound;
const decodedSamples = loadSampleBankFromDisk();
for (const asset of LOCAL_SAMPLE_BANK) {
  assert.ok(decodedSamples[asset.id], 'Missing decoded sample ' + asset.id);
  assert.ok(decodedSamples[asset.id].frameCount > 100, 'Sample is unexpectedly short: ' + asset.id);
}
const loudSnare = selectSampleAsset('snare', 0.9, rrRng);
const ghostSnare = selectSampleAsset('snare', 0.25, rrRng);
assert.equal(loudSnare?.id, 'snare-tight-01');
assert.equal(ghostSnare?.id, 'snare-ghost-01');
assert.notEqual(
  selectSampleAsset('hat', 0.8, rrRng, 0)?.id,
  selectSampleAsset('hat', 0.8, rrRng, 1)?.id
);

let stoppedAt = -1;
const choker = new SampleChokeTracker();
choker.register('hats', { stop: (when) => { stoppedAt = when; } }, 1.0);
choker.register('hats', { stop: () => {} }, 1.5);
assert.ok(stoppedAt > 1.0 && stoppedAt < 1.52, 'Choke group should stop prior voice cleanly.');

// 4. Orchestration selection is valid and centered for all 35 registered genres.
for (const genreId of BENCHMARKS) assert.ok(BENCHMARK_SOUND_PROFILES[genreId]);
for (const genreId of listCompositionGenreIds()) {
  const masterProfile = getMasterProfileForGenre(genreId);
  assert.equal(masterProfile.genreId, genreId, genreId + ' must resolve its own master-processing profile.');
  assert.ok(masterProfile.busRatio >= 1.4 && masterProfile.busRatio <= 3.2);
  if (!['hip-hop', 'ukg', 'house', 'dnb', 'psytrance'].includes(genreId)) {
    const house = getMasterProfileForGenre('house');
    const current = [masterProfile.inputHeadroomDb, masterProfile.lowShelfDb, masterProfile.highShelfDb,
      masterProfile.busThresholdDb, masterProfile.busRatio, masterProfile.busAttackSec,
      masterProfile.busReleaseSec, masterProfile.monoBelowHz];
    const houseValues = [house.inputHeadroomDb, house.lowShelfDb, house.highShelfDb,
      house.busThresholdDb, house.busRatio, house.busAttackSec, house.busReleaseSec, house.monoBelowHz];
    assert.ok(current.some((value, index) => value !== houseValues[index]), genreId + ' must not reuse the House processing values.');
  }
  const orch = selectOrchestration(genreId, 'SS-ORCH-35');
  const mix = computeAutoMixPlan(orch);
  assert.equal(mix.channels.kick.pan, 0, genreId + ' kick must stay centered.');
  assert.equal(mix.channels.bass.pan, 0);
  assert.equal(mix.channels.bass.stereoMonoLock, true);
  assert.equal(mix.buses['low-end'].reverbSend, 0);
  for (const role of orch.roles) {
    assert.ok(
      getInstrumentDefinition(role.instrumentId),
      genreId + ' selected missing instrument ' + role.instrumentId
    );
  }
}

// 5. Event-driven deterministic sidechain ducking curve.
const sc = buildSidechainGainCurve(48000, 48000, [0.1], {
  enabled: true,
  depthDb: -6,
  attackSec: 0.005,
  releaseSec: 0.12,
});
assert.ok(sc[Math.round(0.105 * 48000)] < 0.52);
assert.ok(sc[Math.round(0.4 * 48000)] > 0.99);

// 6. Logical part identity wins over a shared legacy playback channel.
assert.equal(resolveOfflinePartRole({ partId: 'chords', channel: 'perc' }), 'chords');
assert.equal(resolveOfflinePartRole({ partId: 'perc', channel: 'perc' }), 'perc');
assert.equal(resolveOfflinePartRole({ partId: 'bass', channel: 'byte' }), 'bass');
assert.equal(resolveOfflinePartRole({ partId: 'drums', channel: 'sub' }), 'kick');

// 7. Percussion instrument identity must change the rendered PCM.
const percussionTimeline: CompiledArrangementTimeline = {
  schemaVersion: 1,
  genreId: 'house',
  bpm: 120,
  meter: { beatsPerBar: 4, beatUnit: 4 },
  barTicks: 48,
  totalBars: 1,
  totalTicks: 48,
  totalDurationSec: 0.25,
  playbackMode: 'one-shot',
  sections: [],
  automation: [],
  events: [{
    id: 'perc-one-shot',
    kind: 'note',
    sectionId: 'section-1',
    partId: 'perc',
    channel: 'perc',
    instrument: 'shaker',
    startTick: 0,
    durationTicks: 24,
    pitchesMidi: [],
    velocity: 0.8,
  }],
};
const shakerRender = renderTimelineOffline(percussionTimeline, {
  sampleRate: 12000, tailSec: 0.1, seed: 'PERC-ROUTE',
});
const cowbellRender = renderTimelineOffline({
  ...percussionTimeline,
  events: [{ ...percussionTimeline.events[0], instrument: 'cowbell' }],
}, { sampleRate: 12000, tailSec: 0.1, seed: 'PERC-ROUTE' });
assert.notDeepEqual(shakerRender.left, cowbellRender.left);
assert.ok(shakerRender.metering.rmsDbfs > -55);
assert.ok(cowbellRender.metering.rmsDbfs > -55);
const kickSampleTimeline: CompiledArrangementTimeline = {
  ...percussionTimeline,
  events: [{ ...percussionTimeline.events[0], partId: 'drums', channel: 'sub', instrument: 'kick-tight', pitchesMidi: [36] }],
};
const kickWithoutSamples = renderTimelineOffline(kickSampleTimeline, { sampleRate: 12000, tailSec: 0.1, seed: 'SAMPLE-PCM' });
const kickWithSamples = renderTimelineOffline(kickSampleTimeline, { sampleRate: 12000, tailSec: 0.1, seed: 'SAMPLE-PCM', sampleBank: decodedSamples });
assert.notDeepEqual(kickWithSamples.left, kickWithoutSamples.left, 'Decoded sample-bank PCM must affect the render.');
assert.ok(kickWithSamples.metering.rmsDbfs > -55);

// 8. Offline rendering, metering, determinism, cancellation and WAV encoding.
for (const genreId of BENCHMARKS) {
  const song = generateFullSong(genreId, 'P5-RENDER-' + genreId, { lengthMode: 'short' });
  const renderA = renderTimelineOffline(song.timeline, {
    sampleRate: 24000, maxDurationSec: 4, tailSec: 0.6, seed: 'P5-RENDER-' + genreId,
  });
  const renderB = renderTimelineOffline(song.timeline, {
    sampleRate: 24000, maxDurationSec: 4, tailSec: 0.6, seed: 'P5-RENDER-' + genreId,
  });
  assert.deepEqual(renderA.left, renderB.left, genreId + ' offline left render must be deterministic.');
  assert.deepEqual(renderA.right, renderB.right, genreId + ' offline right render must be deterministic.');
  const validation = validateRenderedAudio(renderA);
  assert.equal(validation.valid, true, 'Render invalid for ' + genreId + ': ' + JSON.stringify(validation.errors));
  assert.equal(renderA.metering.clippingSamples, 0);
  assert.ok(renderA.metering.truePeakDbfs <= -0.5);
  assert.ok(renderA.metering.rmsDbfs > -50);
  assert.ok(renderA.metering.stereoCorrelation >= 0.1);
}

// Remaining genres are rendered too; profile metadata alone is not enough.
for (const genreId of listCompositionGenreIds().filter((id) => !BENCHMARKS.includes(id as typeof BENCHMARKS[number]))) {
  const song = generateFullSong(genreId, 'P5-35-RENDER-' + genreId, { lengthMode: 'short' });
  const rendered = renderTimelineOffline(song.timeline, {
    sampleRate: 12000, maxDurationSec: 1.5, tailSec: 0.1, seed: 'P5-35-RENDER-' + genreId,
  });
  const validation = validateRenderedAudio(rendered, { minCorrelation: -1 });
  assert.equal(validation.valid, true, genreId + ' render invalid: ' + JSON.stringify(validation.errors));
  assert.ok(rendered.metering.rmsDbfs > -55, genreId + ' offline render is silent.');
}

// Cancellation support.
const cancelSong = generateFullSong('house', 'P5-CANCEL', { lengthMode: 'short' });
const cancelled = renderTimelineOffline(cancelSong.timeline, {
  sampleRate: 24000, maxDurationSec: 2, signal: { aborted: true },
});
assert.equal(cancelled.cancelled, true);
assert.equal(validateRenderedAudio(cancelled).valid, false);

// Limiter and WAV header checks.
const hotL = new Float32Array(4800).fill(2.5);
const hotR = new Float32Array(4800).fill(-2.5);
applyTransparentLimiter(hotL, hotR, getMasterProfileForGenre('house').limiterCeilingDbtp, 48000);
const hotMeter = analyzeAudioBuffer(hotL, hotR, 48000);
assert.equal(hotMeter.clippingSamples, 0);
assert.ok(hotMeter.samplePeakDbfs <= -0.95);

const wav = encodeWavPcm(new Float32Array(480), new Float32Array(480), { sampleRate: 48000, bitDepth: 24 });
assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');
assert.equal(wav.length, 44 + 480 * 2 * 3);
const wavView = new DataView(wav.buffer);
assert.equal(wavView.getUint32(24, true), 48000);
assert.equal(wavView.getUint16(34, true), 24);

// Genre-specific master stages must produce different PCM, not only different labels.
const profileProbeL = new Float32Array(512).map((_, i) => Math.sin(i * 0.19) * 0.4);
const profileProbeR = new Float32Array(512).map((_, i) => Math.sin(i * 0.23) * 0.4);
const houseProbeL = profileProbeL.slice(), houseProbeR = profileProbeR.slice();
const genreProbeL = profileProbeL.slice(), genreProbeR = profileProbeR.slice();
applyGenreMasterProcessing(houseProbeL, houseProbeR, 48000, getMasterProfileForGenre('house'));
applyGenreMasterProcessing(genreProbeL, genreProbeR, 48000, getMasterProfileForGenre('two-step'));
assert.notDeepEqual(genreProbeL, houseProbeL, 'Genre master profiles must change the PCM master stage.');

// Complete standard-length renders for all 35 genres (not clipped short excerpts).
const completeGenreIds = listCompositionGenreIds();
assert.equal(completeGenreIds.length, 35);
for (const genreId of completeGenreIds) {
  const seed = 'P5-FULL-SONG-' + genreId;
  const song = generateFullSong(genreId, seed, { lengthMode: 'standard', playbackMode: 'one-shot' });
  assert.ok(song.timeline.totalBars >= 16, genreId + ' should contain a complete multi-section arrangement.');
  assert.ok(song.timeline.sections.length >= 3, genreId + ' should have a complete arrangement arc.');
  const rendered = renderTimelineOffline(song.timeline, {
    sampleRate: 8000,
    tailSec: 0.08,
    seed,
    sampleBank: decodedSamples,
  });
  assert.equal(rendered.cancelled, false, genreId + ' full-song render was cancelled.');
  assert.ok(rendered.durationSec >= song.timeline.totalDurationSec, genreId + ' full song was truncated.');
  assert.equal(rendered.left.length, rendered.right.length);
  assert.ok(rendered.left.length >= Math.floor(song.timeline.totalDurationSec * 8000));
  assert.ok(rendered.metering.rmsDbfs > -55, genreId + ' complete song is silent.');
  assert.ok(rendered.metering.truePeakDbfs <= 0, genreId + ' complete song clips.');
}

process.stdout.write('Offline instrument renderer passed deterministic PCM checks across all 35 genres.\n');
