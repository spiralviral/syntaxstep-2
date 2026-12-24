import assert from 'node:assert/strict';
import { BUILTIN_PRESETS, GENRE_PROFILES } from '../src/data/presets';
import {
  DEFAULT_COMPOSITION_FILTERS,
  filterCompositionPresets,
} from '../src/utils/discoveryFilters';

const genrePreset = BUILTIN_PRESETS.find((preset) => preset.genre);
assert.ok(genrePreset, 'fixture includes a genre preset');

const customPreset = {
  ...BUILTIN_PRESETS[0],
  id: 'custom-discovery-fixture',
  name: 'Saved user composition',
  genre: undefined,
  isCustom: true,
  bpm: 172,
};
const fixtures = [genrePreset, customPreset];

assert.deepEqual(
  filterCompositionPresets(fixtures, GENRE_PROFILES, new Set(), DEFAULT_COMPOSITION_FILTERS),
  fixtures,
  'default filters retain built-in and user presets'
);

const family = GENRE_PROFILES.find((profile) => profile.id === genrePreset.genre)?.family;
assert.ok(family);
const familyResults = filterCompositionPresets(fixtures, GENRE_PROFILES, new Set(), {
  ...DEFAULT_COMPOSITION_FILTERS,
  family,
});
assert.deepEqual(familyResults, [genrePreset], 'family filter resolves genre metadata');

assert.deepEqual(
  filterCompositionPresets(fixtures, GENRE_PROFILES, new Set(), {
    ...DEFAULT_COMPOSITION_FILTERS,
    genre: genrePreset.genre!,
  }),
  [genrePreset],
  'genre filter selects only the matching profile'
);

assert.deepEqual(
  filterCompositionPresets(fixtures, GENRE_PROFILES, new Set(), {
    ...DEFAULT_COMPOSITION_FILTERS,
    bpm: '160-plus',
  }),
  [customPreset],
  'BPM buckets filter numeric tempo boundaries'
);

assert.deepEqual(
  filterCompositionPresets(fixtures, GENRE_PROFILES, new Set([customPreset.id]), {
    ...DEFAULT_COMPOSITION_FILTERS,
    favouritesOnly: true,
    userPresetsOnly: true,
  }),
  [customPreset],
  'favourites and user-preset filters can be combined'
);

assert.deepEqual(
  filterCompositionPresets(fixtures, GENRE_PROFILES, new Set(), {
    ...DEFAULT_COMPOSITION_FILTERS,
    visualStyle: genrePreset.visual.mode,
  }),
  [genrePreset],
  'visual-style filter uses the preset visual mode'
);

assert.deepEqual(
  filterCompositionPresets(fixtures, GENRE_PROFILES, new Set(), {
    ...DEFAULT_COMPOSITION_FILTERS,
    query: 'saved user composition',
  }),
  [customPreset],
  'search covers user preset names'
);

console.log('Discovery filter tests passed.');
