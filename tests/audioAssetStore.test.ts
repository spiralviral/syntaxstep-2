import assert from 'node:assert/strict';
import {
  AudioAssetStore,
  decodeWavToPcm,
  renderAndStoreCandidateAsset,
  validateAudioAsset,
} from '../src/benchmark';

const store = new AudioAssetStore({ memoryOnly: true });

// 1. Render and persist a real 8-bar WAV excerpt (at 24 kHz for fast CI runtime)
const loaded = await renderAndStoreCandidateAsset({
  genreId: 'ukg',
  seed: 'P0-UKG-014',
  version: 'candidate',
  playbackMode: 'excerpt-8bar',
  excerptBars: 2,
  sampleRate: 24000,
  bitDepth: 24,
  store,
});

assert.equal(loaded.asset.format, 'wav');
assert.equal(loaded.asset.sampleRate, 24000);
assert.equal(loaded.asset.bitDepth, 24);
assert.equal(loaded.asset.channels, 2);
assert.ok(loaded.asset.durationSeconds > 1);
assert.equal(loaded.asset.waveformPeaks.length, 160);
assert.ok(loaded.asset.waveformPeaks.some((p) => p > 0.05), 'Waveform peaks must come from real non-silent audio.');

// 2. Round-trip retrieval & header/checksum verification
const fetched = await store.get(loaded.asset.audioBlobKey);
assert.ok(fetched, 'Persisted WAV asset must be retrievable by audioBlobKey.');
const validCheck = validateAudioAsset(fetched.meta, fetched.bytes);
assert.equal(validCheck.valid, true, validCheck.errors.join('; '));

// Decode back to PCM
const decoded = decodeWavToPcm(fetched.bytes);
assert.ok(decoded);
assert.equal(decoded.sampleRate, 24000);
assert.ok(decoded.left.length > 24000);

// 3. Corrupt WAV binary is rejected
const corrupted = new Uint8Array(fetched.bytes);
corrupted[corrupted.length - 10] ^= 0xff;
assert.equal(validateAudioAsset(fetched.meta, corrupted).valid, false);
await assert.rejects(() => store.put(fetched.meta, corrupted));

// 4. Cancellation aborts cleanly without storing fake audio
await assert.rejects(() =>
  renderAndStoreCandidateAsset({
    genreId: 'house',
    seed: 'P0-HOUSE-001',
    version: 'baseline',
    playbackMode: 'excerpt-8bar',
    sampleRate: 24000,
    store,
    signal: { aborted: true },
  })
);

// 5. Delete works
await store.delete(loaded.asset.audioBlobKey);
assert.equal(await store.has(loaded.asset.audioBlobKey), false);

process.stdout.write('audioAssetStore tests passed.\n');
