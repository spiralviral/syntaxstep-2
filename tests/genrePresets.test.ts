import assert from 'node:assert/strict';
import {
  ALL_CHANNELS,
  BUILTIN_PRESETS,
  DRUM_KITS,
  GENRE_PRESETS,
  GENRE_PROFILES,
  applySeedToPatch,
  clonePatch,
} from '../src/data/presets';
import { normalizePatch } from '../src/utils/normalizePatch';
import { validateStudioPatch } from '../src/utils/validateStudioPatch';
import type { StudioPatch } from '../src/types';

assert.equal(GENRE_PROFILES.length, 28, 'Expected 28 genre profiles.');
assert.equal(GENRE_PRESETS.length, 280, 'Expected 280 genre presets (10 per genre).');
assert.equal(BUILTIN_PRESETS.length, 285, 'Expected 5 studio studies + 280 genre presets.');

const kitIds = new Set(DRUM_KITS.map((k) => k.id));
assert.deepEqual(
  Array.from(kitIds).sort(),
  ['404', '707', '808', '909', 'break', 'hard', 'synth'],
  'Expected synth, 707, 808, 909, and 404 kits.'
);

const genreIds = new Set(GENRE_PROFILES.map((g) => g.id));
assert.ok(genreIds.has('breaks'), 'Breaks genre must exist.');
assert.ok(genreIds.has('breakbeat'), 'Breakbeat genre must exist separately from breaks.');

for (const profile of GENRE_PROFILES) {
  const presets = GENRE_PRESETS.filter((p) => p.genre === profile.id);
  assert.equal(presets.length, 10, `Expected exactly 10 presets for genre ${profile.id}.`);
  const uniqueIds = new Set(presets.map((p) => p.id));
  assert.equal(uniqueIds.size, 10, `Preset IDs must be unique for genre ${profile.id}.`);
  const uniqueTitles = new Set(presets.map((p) => p.name));
  assert.equal(uniqueTitles.size, 10, `Preset names must be unique for genre ${profile.id}.`);

  for (const preset of presets) {
    validateStudioPatch(preset, `genre preset ${preset.id}`);
    assert.equal(preset.masterVolume, 1, `New genre preset ${preset.id} must start at 100% master volume.`);
    assert.ok(kitIds.has(preset.kit ?? 'synth'), `Valid kit required on ${preset.id}`);
    assert.ok(
      preset.bpm >= profile.bpmRange[0] && preset.bpm <= profile.bpmRange[1],
      `BPM ${preset.bpm} out of range [${profile.bpmRange[0]}, ${profile.bpmRange[1]}] for ${preset.id}`
    );
    for (const ch of ALL_CHANNELS) {
      assert.ok(Array.isArray(preset.patterns[ch]), `Channel ${ch} missing on ${preset.id}`);
      assert.ok(preset.synth[ch], `Synth voice ${ch} missing on ${preset.id}`);
    }
  }
}

// Genre-locked seed roll preserves genre, kit, and BPM inside genre range.
const gfunkProfile = GENRE_PROFILES.find((g) => g.id === 'g-funk')!;
const gfunkBase = clonePatch(GENRE_PRESETS.find((p) => p.genre === 'g-funk')!);
const rolledLocked = applySeedToPatch(gfunkBase, 'GFUNK-ROLL-01', false, true);
assert.equal(rolledLocked.genre, 'g-funk');
assert.equal(rolledLocked.kit, gfunkBase.kit);
assert.equal(rolledLocked.seed, 'GFUNK-ROLL-01');
assert.equal(rolledLocked.masterVolume, 1, 'A newly seeded composition must start at 100% master volume.');
assert.ok(rolledLocked.bpm >= gfunkProfile.bpmRange[0] && rolledLocked.bpm <= gfunkProfile.bpmRange[1]);
assert.notDeepEqual(rolledLocked.patterns, gfunkBase.patterns, 'New seed should change patterns.');

// BPM lock overrides tempo change even when genre is locked.
const rolledBpmLocked = applySeedToPatch(gfunkBase, 'GFUNK-ROLL-02', true, true);
assert.equal(rolledBpmLocked.bpm, gfunkBase.bpm);

// Unlocked seed roll diverges from genre-locked roll with the same seed.
const rolledLockedSame = applySeedToPatch(gfunkBase, 'FREE-ROLL-99', false, true);
const rolledUnlocked = applySeedToPatch(gfunkBase, 'FREE-ROLL-99', false, false);
assert.equal(rolledUnlocked.seed, 'FREE-ROLL-99');
assert.notDeepEqual(rolledUnlocked.patterns, rolledLockedSame.patterns, 'Free seed roll should bypass genre skeleton.');

// Legacy 6-channel patch remains readable and upgrades cleanly to 10 channels.
const legacyPatch = clonePatch(BUILTIN_PRESETS[0]) as unknown as Record<string, unknown>;
delete legacyPatch.kit;
delete legacyPatch.genre;
const legacyPatterns = { ...(legacyPatch.patterns as Record<string, unknown>) };
delete legacyPatterns.perc;
delete legacyPatterns.lead;
delete legacyPatterns.arp;
delete legacyPatterns.sfx;
legacyPatch.patterns = legacyPatterns;
const legacySynth = { ...(legacyPatch.synth as Record<string, unknown>) };
delete legacySynth.perc;
delete legacySynth.lead;
delete legacySynth.arp;
delete legacySynth.sfx;
legacyPatch.synth = legacySynth;

validateStudioPatch(legacyPatch, 'legacy 6-channel patch');
const upgraded = normalizePatch(legacyPatch as unknown as StudioPatch);
validateStudioPatch(upgraded, 'upgraded 10-channel patch');
assert.equal(upgraded.kit, 'synth');
for (const ch of ALL_CHANNELS) {
  assert.ok(Array.isArray(upgraded.patterns[ch]) && upgraded.patterns[ch].length === 32, `Upgraded ${ch} length`);
  assert.ok(upgraded.synth[ch], `Upgraded voice ${ch}`);
}

process.stdout.write('Genre preset, 10-channel kit, genre lock, and legacy migration tests passed.\n');
