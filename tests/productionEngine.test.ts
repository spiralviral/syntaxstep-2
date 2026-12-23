import assert from 'node:assert/strict';
import {
  BENCHMARK_SOUND_PROFILES,
  generateFullSong,
  listCompositionGenreIds,
  selectOrchestration,
} from '../src/composer';
import { generateDeterministicRoomImpulse } from '../src/audio/fxBus';
import { INSTRUMENT_CATALOG, listInstrumentsByFamily } from '../src/audio/instruments/catalog';
import { buildLayeredBass, buildLayeredKick, buildLayeredSnare, normalizeLayerGains } from '../src/audio/instruments/layers';
import { LOCAL_SAMPLE_BANK, selectSampleAsset } from '../src/audio/samples/bank';
import { SampleChokeTracker } from '../src/audio/samples/voice';
import { computeAutoMixPlan } from '../src/audio/processing/buses';
import { applyTransparentLimiter, getMasterProfileForGenre } from '../src/audio/processing/master';
import { analyzeAudioBuffer } from '../src/audio/processing/metering';
import { buildSidechainGainCurve } from '../src/audio/processing/sidechain';
import { renderTimelineOffline } from '../src/audio/render/offlineRenderer';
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

// 2. Unified instrument catalog preserves all 20 legacy instruments + layered additions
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

// 3. Curated offline sample bank: licensing metadata, velocity layers, round-robin, choke groups
assert.ok(LOCAL_SAMPLE_BANK.every((s) => s.license.length > 0 && s.attribution.length > 0));
const rrRng = createSeedStreams('SS-RR').sound;
const loudSnare = selectSampleAsset('snare', 0.9, rrRng);
const ghostSnare = selectSampleAsset('snare', 0.25, rrRng);
assert.equal(loudSnare?.id, 'snare-tight-01');
assert.equal(ghostSnare?.id, 'snare-ghost-01');
assert.notEqual(
  selectSampleAsset('hat', 0.8, rrRng, 0)?.id,
  selectSampleAsset('hat', 0.8, rrRng, 1)?.id
);

// Sample choke group stops previous open hat when closed hat triggers
let stoppedAt = -1;
const choker = new SampleChokeTracker();
choker.register('hats', { stop: (when) => { stoppedAt = when; } }, 1.0);
choker.register('hats', { stop: () => {} }, 1.5);
assert.ok(stoppedAt > 1.0 && stoppedAt < 1.52, 'Choke group should stop prior voice cleanly.');

// 4. Orchestration selection isolated on `sound` stream across all 28 genres
for (const g of BENCHMARKS) {
  assert.ok(BENCHMARK_SOUND_PROFILES[g]);
}
for (const genreId of listCompositionGenreIds()) {
  const orch = selectOrchestration(genreId, 'SS-ORCH-28');
  const mix = computeAutoMixPlan(orch);
  assert.equal(mix.channels.kick.pan, 0, `${genreId} kick must stay centered.`);
  assert.equal(mix.channels.bass.pan, 0, `${genreId} bass must stay centered.`);
  assert.equal(mix.channels.bass.stereoMonoLock, true);
  assert.equal(mix.buses['low-end'].reverbSend, 0);
}

// 5. Event-driven deterministic sidechain ducking curve
const sc = buildSidechainGainCurve(48000, 48000, [0.1], {
  enabled: true,
  depthDb: -6,
  attackSec: 0.005,
  releaseSec: 0.12,
});
assert.ok(sc[Math.round(0.105 * 48000)] < 0.52, 'Sidechain should duck near -6 dB after kick.');
assert.ok(sc[Math.round(0.4 * 48000)] > 0.99, 'Sidechain should recover cleanly to unity.');

// 6. Offline PCM rendering, metering, determinism, cancellation & 24-bit/48kHz WAV encoding
for (const genreId of BENCHMARKS) {
  const song = generateFullSong(genreId, `P5-RENDER-${genreId}`, { lengthMode: 'short' });
  const renderA = renderTimelineOffline(song.timeline, {
    sampleRate: 24000,
    maxDurationSec: 4,
    tailSec: 0.6,
    seed: `P5-RENDER-${genreId}`,
  });
  const renderB = renderTimelineOffline(song.timeline, {
    sampleRate: 24000,
    maxDurationSec: 4,
    tailSec: 0.6,
    seed: `P5-RENDER-${genreId}`,
  });

  // Strict sample-for-sample determinism across identical renders
  assert.deepEqual(renderA.left, renderB.left, `${genreId} offline left render must be deterministic.`);
  assert.deepEqual(renderA.right, renderB.right, `${genreId} offline right render must be deterministic.`);

  const val = validateRenderedAudio(renderA);
  assert.equal(val.valid, true, `Render validation failed for ${genreId}: ${JSON.stringify(val.errors)}`);
  assert.equal(renderA.metering.clippingSamples, 0);
  assert.ok(renderA.metering.truePeakDbfs <= -0.5);
  assert.ok(renderA.metering.rmsDbfs > -50);
  assert.ok(renderA.metering.stereoCorrelation >= 0.1);
}

// Cancel support
const cancelSong = generateFullSong('house', 'P5-CANCEL', { lengthMode: 'short' });
const cancelled = renderTimelineOffline(cancelSong.timeline, {
  sampleRate: 24000,
  maxDurationSec: 2,
  signal: { aborted: true },
});
assert.equal(cancelled.cancelled, true);
assert.equal(validateRenderedAudio(cancelled).valid, false);

// Transparent limiter prevents clipping on an intentionally hot buffer
const hotL = new Float32Array(4800).fill(2.5);
const hotR = new Float32Array(4800).fill(-2.5);
applyTransparentLimiter(hotL, hotR, getMasterProfileForGenre('house').limiterCeilingDbtp, 48000);
const hotMeter = analyzeAudioBuffer(hotL, hotR, 48000);
assert.equal(hotMeter.clippingSamples, 0);
assert.ok(hotMeter.samplePeakDbfs <= -0.95);

// 24-bit / 48 kHz WAV encoder header verification
const wav = encodeWavPcm(new Float32Array(480), new Float32Array(480), { sampleRate: 48000, bitDepth: 24 });
assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE');
assert.equal(wav.length, 44 + 480 * 2 * 3);
const wavView = new DataView(wav.buffer);
assert.equal(wavView.getUint32(24, true), 48000);
assert.equal(wavView.getUint16(34, true), 24);

process.stdout.write('Production, orchestration, mixing & offline WAV tests passed (deterministic IR + 5 benchmark renders + 28 genres).\n');
