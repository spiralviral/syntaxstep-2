import type { ComparisonAudioAsset } from './types';

export interface WavHeaderInfo {
  sampleRate: number;
  channels: number;
  bitDepth: number;
  dataBytes: number;
  durationSec: number;
}

/** Parses and validates a standard RIFF/WAVE PCM header. */
export function parseWavHeader(bytes: Uint8Array): WavHeaderInfo | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3)
    );
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ') return null;

  const audioFormat = view.getUint16(20, true);
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const byteRate = view.getUint32(28, true);
  const bitDepth = view.getUint16(34, true);
  if (audioFormat !== 1 || channels < 1 || sampleRate < 8000 || byteRate <= 0) return null;

  // Locate the 'data' chunk defensively in case extra chunks precede it.
  let offset = 12;
  let dataBytes = 0;
  while (offset + 8 <= bytes.byteLength) {
    const chunkId = tag(offset);
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 'data') {
      dataBytes = Math.min(chunkSize, bytes.byteLength - (offset + 8));
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  if (dataBytes <= 0) return null;

  return {
    sampleRate,
    channels,
    bitDepth,
    dataBytes,
    durationSec: dataBytes / byteRate,
  };
}

/** Computes a fast deterministic hex checksum (FNV-1a 64-bit) usable sync in browser & Node. */
export function computeAssetChecksum(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x01000193 >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= bytes[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Validates both asset metadata and underlying WAV binary bytes before playback/scoring. */
export function validateAudioAsset(
  asset: ComparisonAudioAsset | null | undefined,
  wavBytes?: Uint8Array | null
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!asset) {
    return { valid: false, errors: ['Audio asset is missing.'] };
  }
  if (asset.format !== 'wav') errors.push(`Unsupported format "${asset.format}".`);
  if (!asset.audioBlobKey) errors.push('Missing audioBlobKey.');
  if (!asset.checksum) errors.push('Missing checksum.');
  if (!Number.isFinite(asset.durationSeconds) || asset.durationSeconds <= 0) {
    errors.push('Audio duration must be > 0 seconds.');
  }
  if (!Array.isArray(asset.waveformPeaks) || asset.waveformPeaks.length === 0) {
    errors.push('Real waveform peaks are missing.');
  } else if (asset.waveformPeaks.some((p) => !Number.isFinite(p) || p < 0 || p > 1.01)) {
    errors.push('Waveform peaks contain invalid values.');
  }

  if (wavBytes !== undefined) {
    if (!wavBytes || wavBytes.byteLength < 44) {
      errors.push('Persisted WAV binary data is missing or truncated.');
    } else {
      const header = parseWavHeader(wavBytes);
      if (!header) {
        errors.push('Persisted WAV binary failed RIFF/WAVE header verification.');
      } else {
        if (header.channels !== asset.channels) {
          errors.push(`WAV channels (${header.channels}) mismatch asset metadata (${asset.channels}).`);
        }
        if (header.sampleRate !== asset.sampleRate) {
          errors.push(`WAV sampleRate (${header.sampleRate}) mismatch asset metadata (${asset.sampleRate}).`);
        }
      }
      const actualChecksum = computeAssetChecksum(wavBytes);
      if (actualChecksum !== asset.checksum) {
        errors.push('Persisted WAV checksum mismatch — asset may be corrupt.');
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Decodes a 16-bit or 24-bit PCM WAV buffer into stereo Float32Arrays (Node + browser safe). */
export function decodeWavToPcm(bytes: Uint8Array): {
  sampleRate: number;
  left: Float32Array;
  right: Float32Array;
} | null {
  const header = parseWavHeader(bytes);
  if (!header) return null;
  if (header.bitDepth !== 16 && header.bitDepth !== 24) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let dataStart = 44;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3)
    );
    if (id === 'data') {
      dataStart = offset + 8;
      break;
    }
    const sz = view.getUint32(offset + 4, true);
    offset += 8 + sz + (sz % 2);
  }

  const bytesPerSample = header.bitDepth / 8;
  const frameBytes = bytesPerSample * header.channels;
  const frames = Math.floor(header.dataBytes / frameBytes);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);

  const readSample = (pos: number): number => {
    if (header.bitDepth === 16) return view.getInt16(pos, true) / 0x8000;
    const b0 = view.getUint8(pos);
    const b1 = view.getUint8(pos + 1);
    const b2 = view.getUint8(pos + 2);
    let val = b0 | (b1 << 8) | (b2 << 16);
    if (val & 0x800000) val -= 0x1000000;
    return val / 0x800000;
  };

  for (let i = 0; i < frames; i++) {
    const base = dataStart + i * frameBytes;
    const l = readSample(base);
    left[i] = l;
    right[i] = header.channels > 1 ? readSample(base + bytesPerSample) : l;
  }

  return { sampleRate: header.sampleRate, left, right };
}
