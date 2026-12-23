import type { StudioPatch } from '../types';
import { BUILTIN_PRESETS, clonePatch } from '../data/presets';
import { normalizePatch } from './normalizePatch';
import { validateStudioPatch } from './validateStudioPatch';

const STORAGE_CUSTOM_PRESETS = 'syntaxstep_custom_presets_v2';
const STORAGE_ACTIVE_PATCH = 'syntaxstep_active_patch_v2';

// Migrate untouched built-in levels to the new unity-gain default. Preserve
// user-adjusted values and custom presets exactly as saved.
const LEGACY_BUILTIN_MASTER_DEFAULTS: Record<string, number> = {
  'syntaxstep-prime': 0.58,
  'cyclo-id-00': 0.56,
  'raster-scan': 0.56,
  'bytebeat-reel': 0.56,
  'sc-1-5i2': 0.6,
  ...Object.fromEntries(
    BUILTIN_PRESETS
      .filter((preset) => Boolean(preset.genre))
      .map((preset) => [preset.id, 0.56])
  ),
};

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
      const legacyDefault = LEGACY_BUILTIN_MASTER_DEFAULTS[patch.id];
      if (legacyDefault !== undefined && Math.abs(patch.masterVolume - legacyDefault) < 0.0001) {
        patch.masterVolume = 1;
      }
      validateStudioPatch(patch, 'stored active patch');
      return patch;
    }
  } catch {
    // Invalid or outdated storage falls back to a known-good built-in preset.
  }
  return clonePatch(BUILTIN_PRESETS[0]);
}
