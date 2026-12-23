import assert from 'node:assert/strict';
import { encodePcm16Wav } from '../src/audio/offlineRender';

const left = new Float32Array([-1, -0.5, 0, 0.5, 1]);
const right = new Float32Array([1, 0.5, 0, -0.5, -1]);
const wav = encodePcm16Wav(left, right, 48_000);
assert.equal(wav.type, 'audio/wav');
assert.equal(wav.size, 44 + 5 * 4);

const bytes = await wav.arrayBuffer();
const view = new DataView(bytes);
const ascii = (offset: number, length: number) =>
  String.fromCharCode(...new Uint8Array(bytes, offset, length));
assert.equal(ascii(0, 4), 'RIFF');
assert.equal(ascii(8, 4), 'WAVE');
assert.equal(ascii(12, 4), 'fmt ');
assert.equal(view.getUint16(20, true), 1, 'WAV must use PCM encoding.');
assert.equal(view.getUint16(22, true), 2, 'WAV must have two channels.');
assert.equal(view.getUint32(24, true), 48_000);
assert.equal(view.getUint16(34, true), 16);
assert.equal(ascii(36, 4), 'data');
assert.equal(view.getUint32(40, true), 20);
assert.equal(view.getInt16(44, true), -32768);
assert.equal(view.getInt16(46, true), 32767);
assert.equal(view.getInt16(48, true), -16384);
assert.equal(view.getInt16(50, true), 16384);
assert.equal(view.getInt16(52, true), 0);
assert.equal(view.getInt16(54, true), 0);

assert.throws(
  () => encodePcm16Wav(new Float32Array(0), new Float32Array(0), 48_000),
  /non-empty, equal-length stereo/
);
assert.throws(
  () => encodePcm16Wav(new Float32Array(2), new Float32Array(1), 48_000),
  /non-empty, equal-length stereo/
);
assert.throws(
  () => encodePcm16Wav(new Float32Array(1), new Float32Array(1), 12_345.5),
  /sample rate must be an integer/
);

process.stdout.write('PCM WAV encoder tests passed.\n');
