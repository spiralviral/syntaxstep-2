import assert from 'node:assert/strict';
import { LOCAL_SAMPLE_BANK } from '../src/audio/samples/bank';
import { decodePcmWav } from '../src/audio/samples/codec';
import { loadSampleBankFromDisk } from '../scripts/seed-quality/sampleBank';

const bank = loadSampleBankFromDisk();
assert.equal(Object.keys(bank).length, LOCAL_SAMPLE_BANK.length);
for (const asset of LOCAL_SAMPLE_BANK) {
  assert.equal(asset.license, 'CC0-1.0', asset.id + ' must retain the CC0 license metadata.');
  assert.match(asset.attribution, /SYNTAXSTEP original synthesized one-shot PCM/);
  const sample = bank[asset.id];
  assert.ok(sample.frameCount > 100, asset.id + ' has no useful sample frames.');
  assert.ok(sample.sampleRate >= 8000 && sample.sampleRate <= 192000);
  assert.ok(sample.channels.length >= 1);
  assert.ok(sample.channels[0].some((value) => Math.abs(value) > 0.001), asset.id + ' is silent.');
}
assert.throws(() => decodePcmWav(new Uint8Array(44)), /RIFF\/WAVE/);
process.stdout.write('Decoded local sample-bank WAV assets successfully.\n');
