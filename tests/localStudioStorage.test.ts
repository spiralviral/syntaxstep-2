import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, clonePatch } from '../src/data/presets';
import { loadInitialPatch } from '../src/utils/localStudioStorage';

const STORAGE_ACTIVE_PATCH = 'syntaxstep_active_patch_v2';
const values = new Map<string, string>();
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => values.get(key) ?? null,
  } as Storage,
});

try {
  const genrePresets = BUILTIN_PRESETS.filter((preset) => Boolean(preset.genre));
  assert.equal(genrePresets.length, 350, 'All 350 stored genre presets must be covered by the migration.');

  for (const preset of genrePresets) {
    const legacy = clonePatch(preset);
    legacy.masterVolume = 0.56;
    values.set(STORAGE_ACTIVE_PATCH, JSON.stringify(legacy));
    const loaded = loadInitialPatch();
    assert.equal(loaded.masterVolume, 1, `${preset.id} must migrate from the old 56% default to unity gain.`);
  }

  const adjustedBuiltin = clonePatch(genrePresets[0]);
  adjustedBuiltin.masterVolume = 0.42;
  values.set(STORAGE_ACTIVE_PATCH, JSON.stringify(adjustedBuiltin));
  assert.equal(loadInitialPatch().masterVolume, 0.42, 'A user-adjusted built-in level must be preserved.');

  const customPreset = clonePatch(genrePresets[0]);
  customPreset.id = 'custom-legacy-volume';
  customPreset.isCustom = true;
  customPreset.masterVolume = 0.56;
  values.set(STORAGE_ACTIVE_PATCH, JSON.stringify(customPreset));
  assert.equal(loadInitialPatch().masterVolume, 0.56, 'A custom preset level must not be migrated.');
} finally {
  if (originalStorage) {
    Object.defineProperty(globalThis, 'localStorage', originalStorage);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
}

process.stdout.write('Saved genre master-volume migration tests passed.\\n');
