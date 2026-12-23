import { LOCAL_SAMPLE_BANK } from './bank';
import { decodePcmWav, type DecodedSampleBank } from './codec';

let cachedBank: Promise<DecodedSampleBank> | null = null;

/** Fetches and decodes the bundled, local-only one-shot bank once per app session. */
export function loadLocalSampleBank(): Promise<DecodedSampleBank> {
  if (!cachedBank) {
    cachedBank = Promise.all(LOCAL_SAMPLE_BANK.map(async (asset) => {
      const response = await fetch(asset.localPath, { cache: 'force-cache' });
      if (!response.ok) {
        throw new Error('Could not load local sample "' + asset.id + '" (' + response.status + ').');
      }
      const pcm = decodePcmWav(new Uint8Array(await response.arrayBuffer()));
      return [asset.id, pcm] as const;
    })).then((entries) => Object.fromEntries(entries));
  }
  return cachedBank;
}

export function resetLocalSampleBankCache(): void {
  cachedBank = null;
}
