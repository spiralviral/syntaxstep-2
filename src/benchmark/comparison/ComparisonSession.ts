import type { ComparisonSessionRecord, PreviewPlaybackMode } from '../audio/types';
import { createBlindAssignment } from './BlindAssignment';
import { createEmptyListeningCoverage } from './ListeningHistory';

const STORAGE_KEY = 'syntaxstep-comparison-sessions-v1';
const MAX_SAVED_SESSIONS = 40;

export function createComparisonSession(input: {
  genreId: string;
  seed: string;
  playbackMode?: PreviewPlaybackMode;
  excerptBars?: number;
  nonce?: string;
}): ComparisonSessionRecord {
  const playbackMode = input.playbackMode ?? 'excerpt-8bar';
  const excerptBars = input.excerptBars ?? 8;
  const sessionId = `cmp-${input.genreId}-${input.seed}-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  return {
    schemaVersion: 1,
    sessionId,
    genreId: input.genreId,
    seed: input.seed,
    playbackMode,
    excerptBars,
    reviewMode: 'composition',
    createdAt: now,
    updatedAt: now,
    blind: createBlindAssignment(sessionId, input.genreId, input.seed, input.nonce),
    assetA: null,
    assetB: null,
    listeningA: createEmptyListeningCoverage(0),
    listeningB: createEmptyListeningCoverage(0),
    assessment: null,
  };
}

/**
 * Loads saved comparison session metadata (never binary WAV bytes — those live
 * in IndexedDB via `AudioAssetStore` referenced by `audioBlobKey`).
 */
export function loadSavedComparisonSessions(): ComparisonSessionRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is ComparisonSessionRecord =>
      Boolean(s && typeof s === 'object' && (s as ComparisonSessionRecord).schemaVersion === 1)
    );
  } catch {
    return [];
  }
}

export function saveComparisonSession(session: ComparisonSessionRecord): void {
  if (typeof localStorage === 'undefined') return;
  const existing = loadSavedComparisonSessions().filter((s) => s.sessionId !== session.sessionId);
  const updated: ComparisonSessionRecord = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  const next = [updated, ...existing].slice(0, MAX_SAVED_SESSIONS);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors gracefully; binary audio stays in IndexedDB.
  }
}

export function deleteComparisonSession(sessionId: string): void {
  if (typeof localStorage === 'undefined') return;
  const next = loadSavedComparisonSessions().filter((s) => s.sessionId !== sessionId);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // noop
  }
}
