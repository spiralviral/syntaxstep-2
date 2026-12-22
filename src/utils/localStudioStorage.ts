import type { StudioPatch } from '../types';
import { BUILTIN_PRESETS, clonePatch } from '../data/presets';
import { normalizePatch } from './normalizePatch';
import { validateStudioPatch } from './validateStudioPatch';

const STORAGE_CUSTOM_PRESETS = 'syntaxstep_custom_presets_v2';
const STORAGE_ACTIVE_PATCH = 'syntaxstep_active_patch_v2';

export function loadCustomPresets(): StudioPatch[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_PRESETS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      try {
        const patch = normalizePatch(entry as Partial<StudioPatch>);
        validateStudioPatch(patch, 'stored custom preset');
        return [patch];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export function loadInitialPatch(): StudioPatch {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_PATCH);
    if (raw) {
      const patch = normalizePatch(JSON.parse(raw) as Partial<StudioPatch>);
      validateStudioPatch(patch, 'stored active patch');
      return patch;
    }
  } catch {
    // Invalid or outdated storage falls back to a known-good built-in preset.
  }
  return clonePatch(BUILTIN_PRESETS[0]);
}
