export interface DecodedPcmSample {
  sampleRate: number;
  channels: Float32Array[];
  frameCount: number;
}

export type DecodedSampleBank = Readonly<Record<string, DecodedPcmSample>>;

/** Decodes uncompressed RIFF/WAVE PCM (8/16/24/32-bit) or IEEE float32. */
export function decodePcmWav(input: ArrayBuffer | Uint8Array): DecodedPcmSample {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const readId = (offset: number) => String.fromCharCode(
    view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3)
  );

  if (bytes.byteLength < 44 || readId(0) !== 'RIFF' || readId(8) !== 'WAVE') {
    throw new Error('Invalid WAV: expected a RIFF/WAVE file.');
  }

  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataLength = 0;
  let offset = 12;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = readId(offset);
    const chunkSize = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = Math.min(bytes.byteLength, start + chunkSize);

    if (chunkId === 'fmt ') {
      if (chunkSize < 16 || end - start < 16) throw new Error('Invalid WAV: truncated fmt chunk.');
      format = view.getUint16(start, true);
      channels = view.getUint16(start + 2, true);
      sampleRate = view.getUint32(start + 4, true);
      bitsPerSample = view.getUint16(start + 14, true);
    } else if (chunkId === 'data') {
      dataOffset = start;
      dataLength = end - start;
    }
    offset = start + chunkSize + (chunkSize & 1);
  }

  if (format !== 1 && format !== 3) throw new Error('Unsupported WAV encoding: expected PCM or IEEE float.');
  if (channels < 1 || channels > 8) throw new Error('Unsupported WAV channel count.');
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
    throw new Error('Unsupported WAV sample rate.');
  }
  if (format === 1 && ![8, 16, 24, 32].includes(bitsPerSample)) {
    throw new Error('Unsupported PCM bit depth: ' + bitsPerSample);
  }
  if (format === 3 && bitsPerSample !== 32) throw new Error('Only float32 WAV is supported.');
  if (dataOffset < 0) throw new Error('Invalid WAV: data chunk is missing.');

  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = channels * bytesPerSample;
  const frameCount = Math.floor(dataLength / blockAlign);
  if (frameCount < 1) throw new Error('Invalid WAV: data chunk is empty.');

  const decoded = Array.from({ length: channels }, () => new Float32Array(frameCount));
  let cursor = dataOffset;
  for (let frame = 0; frame < frameCount; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      let value = 0;
      if (format === 3) value = view.getFloat32(cursor, true);
      else if (bitsPerSample === 8) value = (view.getUint8(cursor) - 128) / 128;
      else if (bitsPerSample === 16) value = view.getInt16(cursor, true) / 32768;
      else if (bitsPerSample === 24) {
        let raw = view.getUint8(cursor) | (view.getUint8(cursor + 1) << 8) | (view.getUint8(cursor + 2) << 16);
        if (raw & 0x800000) raw |= 0xff000000;
        value = raw / 8388608;
      } else value = view.getInt32(cursor, true) / 2147483648;
      decoded[channel][frame] = Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
      cursor += bytesPerSample;
    }
  }
  return { sampleRate, channels: decoded, frameCount };
}
