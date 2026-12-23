export interface WavEncodeOptions {
  sampleRate?: number;
  bitDepth?: 16 | 24;
}

/**
 * Encodes stereo Float32Array PCM buffers into a valid lossless RIFF/WAVE
 * binary Uint8Array (default 24-bit / 48 kHz).
 */
export function encodeWavPcm(
  left: Float32Array,
  right: Float32Array,
  opts?: WavEncodeOptions
): Uint8Array {
  const sampleRate = opts?.sampleRate ?? 48000;
  const bitDepth: 16 | 24 = opts?.bitDepth ?? 24;
  const numChannels = 2;
  const numFrames = Math.min(left.length, right.length);
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const totalSize = 44 + dataSize;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    if (bitDepth === 16) {
      view.setInt16(offset, l < 0 ? Math.round(l * 0x8000) : Math.round(l * 0x7fff), true);
      view.setInt16(offset + 2, r < 0 ? Math.round(r * 0x8000) : Math.round(r * 0x7fff), true);
      offset += 4;
    } else {
      const write24 = (sample: number, pos: number) => {
        const val = sample < 0 ? Math.round(sample * 0x800000) : Math.round(sample * 0x7fffff);
        view.setUint8(pos, val & 0xff);
        view.setUint8(pos + 1, (val >> 8) & 0xff);
        view.setUint8(pos + 2, (val >> 16) & 0xff);
      };
      write24(l, offset);
      write24(r, offset + 3);
      offset += 6;
    }
  }

  return new Uint8Array(buffer);
}
