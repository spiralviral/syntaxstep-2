import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_SAMPLE_BANK } from '../../src/audio/samples/bank';
import { decodePcmWav, type DecodedSampleBank } from '../../src/audio/samples/codec';

/** Loads the same checked-in WAV files used by the desktop app. */
export function loadSampleBankFromDisk(): DecodedSampleBank {
  const entries = LOCAL_SAMPLE_BANK.map((asset) => {
    const filePath = join(process.cwd(), 'public', asset.localPath.replace(/^\/+/, ''));
    const pcm = decodePcmWav(readFileSync(filePath));
    return [asset.id, pcm] as const;
  });
  return Object.fromEntries(entries);
}
