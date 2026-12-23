import { computeAssetChecksum, validateAudioAsset } from './AudioAssetValidator';
import type { ComparisonAudioAsset } from './types';

const DB_NAME = 'syntaxstep-benchmark-audio';
const DB_VERSION = 1;
const STORE_NAME = 'wav-assets';
const MAX_CACHE_ENTRIES = 64;

interface StoredBlobEntry {
  key: string;
  bytes: Uint8Array;
  meta: ComparisonAudioAsset;
  savedAt: number;
}

/**
 * Local binary audio store backed by IndexedDB in the browser and an in-memory
 * Map fallback in headless Node.js / restricted contexts.
 * Large WAV binaries are NEVER written into localStorage or JSON manifests.
 */
export class AudioAssetStore {
  private memory = new Map<string, StoredBlobEntry>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private forceMemoryOnly: boolean;

  constructor(opts?: { memoryOnly?: boolean }) {
    this.forceMemoryOnly = Boolean(opts?.memoryOnly);
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.forceMemoryOnly || typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  public async put(asset: ComparisonAudioAsset, wavBytes: Uint8Array): Promise<void> {
    const check = validateAudioAsset(asset, wavBytes);
    if (!check.valid) {
      throw new Error(`Refusing to store invalid audio asset: ${check.errors.join(' ')}`);
    }
    const copy = new Uint8Array(wavBytes);
    const entry: StoredBlobEntry = {
      key: asset.audioBlobKey,
      bytes: copy,
      meta: { ...asset, waveformPeaks: [...asset.waveformPeaks] },
      savedAt: Date.now(),
    };
    this.memory.set(entry.key, entry);
    this.pruneMemoryCache();

    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        key: entry.key,
        bytes: entry.bytes.buffer.slice(
          entry.bytes.byteOffset,
          entry.bytes.byteOffset + entry.bytes.byteLength
        ),
        meta: entry.meta,
        savedAt: entry.savedAt,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'));
    });
  }

  public async get(audioBlobKey: string): Promise<{ meta: ComparisonAudioAsset; bytes: Uint8Array } | null> {
    const mem = this.memory.get(audioBlobKey);
    if (mem) {
      return { meta: mem.meta, bytes: mem.bytes };
    }
    const db = await this.openDb();
    if (!db) return null;
    const raw = await new Promise<{ bytes: ArrayBuffer; meta: ComparisonAudioAsset; savedAt: number } | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(audioBlobKey);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed.'));
      }
    );
    if (!raw || !raw.bytes || !raw.meta) return null;
    const bytes = new Uint8Array(raw.bytes);
    const checksum = computeAssetChecksum(bytes);
    if (checksum !== raw.meta.checksum) return null;
    this.memory.set(audioBlobKey, { key: audioBlobKey, bytes, meta: raw.meta, savedAt: raw.savedAt });
    this.pruneMemoryCache();
    return { meta: raw.meta, bytes };
  }

  public async has(audioBlobKey: string): Promise<boolean> {
    return (await this.get(audioBlobKey)) !== null;
  }

  public async delete(audioBlobKey: string): Promise<void> {
    this.memory.delete(audioBlobKey);
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(audioBlobKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  public async listKeys(): Promise<string[]> {
    const keys = new Set<string>(this.memory.keys());
    const db = await this.openDb();
    if (!db) return Array.from(keys);
    const dbKeys = await new Promise<string[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) ?? []);
      req.onerror = () => resolve([]);
    });
    for (const k of dbKeys) keys.add(String(k));
    return Array.from(keys);
  }

  public clearMemory(): void {
    this.memory.clear();
  }

  private pruneMemoryCache(): void {
    if (this.memory.size <= MAX_CACHE_ENTRIES) return;
    const sorted = Array.from(this.memory.values()).sort((a, b) => a.savedAt - b.savedAt);
    while (this.memory.size > MAX_CACHE_ENTRIES && sorted.length > 0) {
      const oldest = sorted.shift()!;
      this.memory.delete(oldest.key);
    }
  }
}

export const defaultAudioAssetStore = new AudioAssetStore();
