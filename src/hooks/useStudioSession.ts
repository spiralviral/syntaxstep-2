import { useCallback, useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { StudioPatch } from '../types';
import { loadCustomPresets, loadInitialPatch } from '../utils/localStudioStorage';

const STORAGE_CUSTOM_PRESETS = 'syntaxstep_custom_presets_v2';
const STORAGE_ACTIVE_PATCH = 'syntaxstep_active_patch_v2';
const STORAGE_BPM_LOCKED = 'syntaxstep_bpm_locked_v1';
const STORAGE_GENRE_LOCKED = 'syntaxstep_genre_locked_v1';

function loadBpmLock(): boolean {
  try {
    return localStorage.getItem(STORAGE_BPM_LOCKED) === '1';
  } catch {
    return false;
  }
}

function loadGenreLock(): boolean {
  try {
    const val = localStorage.getItem(STORAGE_GENRE_LOCKED);
    return val === null ? true : val === '1';
  } catch {
    return true;
  }
}

function persist(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Local persistence is best-effort; project-file export remains available.
  }
}

export interface StudioSessionState {
  patch: StudioPatch;
  setPatch: Dispatch<SetStateAction<StudioPatch>>;
  customPresets: StudioPatch[];
  setCustomPresets: Dispatch<SetStateAction<StudioPatch[]>>;
  bpmLocked: boolean;
  setBpmLocked: Dispatch<SetStateAction<boolean>>;
  toggleBpmLock: () => void;
  genreLocked: boolean;
  toggleGenreLock: () => void;
}

/**
 * Owns the editable studio session and its LocalStorage persistence boundary.
 * Audio transport and project-file I/O are intentionally managed elsewhere.
 */
export function useStudioSession(): StudioSessionState {
  const [patch, setPatch] = useState<StudioPatch>(loadInitialPatch);
  const [customPresets, setCustomPresets] = useState<StudioPatch[]>(loadCustomPresets);
  const [bpmLocked, setBpmLocked] = useState<boolean>(loadBpmLock);
  const [genreLocked, setGenreLocked] = useState<boolean>(loadGenreLock);

  useEffect(() => {
    persist(STORAGE_ACTIVE_PATCH, JSON.stringify(patch));
  }, [patch]);

  useEffect(() => {
    persist(STORAGE_CUSTOM_PRESETS, JSON.stringify(customPresets));
  }, [customPresets]);

  useEffect(() => {
    persist(STORAGE_BPM_LOCKED, bpmLocked ? '1' : '0');
  }, [bpmLocked]);

  useEffect(() => {
    persist(STORAGE_GENRE_LOCKED, genreLocked ? '1' : '0');
  }, [genreLocked]);

  const toggleBpmLock = useCallback(() => {
    setBpmLocked((previous) => !previous);
  }, []);

  const toggleGenreLock = useCallback(() => {
    setGenreLocked((previous) => !previous);
  }, []);

  return {
    patch,
    setPatch,
    customPresets,
    setCustomPresets,
    bpmLocked,
    setBpmLocked,
    toggleBpmLock,
    genreLocked,
    toggleGenreLock,
  };
}
