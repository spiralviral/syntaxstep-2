import type { StudioPatch } from '../types';
import type { GenreProfile } from '../data/genreTypes';

export type BpmFilter = 'all' | 'under-100' | '100-119' | '120-139' | '140-159' | '160-plus';

export interface CompositionFilters {
  query: string;
  family: string;
  genre: string;
  kit: string;
  bpm: BpmFilter;
  visualStyle: string;
  favouritesOnly: boolean;
  userPresetsOnly: boolean;
}

export const DEFAULT_COMPOSITION_FILTERS: CompositionFilters = {
  query: '',
  family: 'all',
  genre: 'all',
  kit: 'all',
  bpm: 'all',
  visualStyle: 'all',
  favouritesOnly: false,
  userPresetsOnly: false,
};

function matchesBpm(bpm: number, filter: BpmFilter): boolean {
  switch (filter) {
    case 'under-100': return bpm < 100;
    case '100-119': return bpm >= 100 && bpm <= 119;
    case '120-139': return bpm >= 120 && bpm <= 139;
    case '140-159': return bpm >= 140 && bpm <= 159;
    case '160-plus': return bpm >= 160;
    default: return true;
  }
}

export function filterCompositionPresets(
  presets: StudioPatch[],
  profiles: Pick<GenreProfile, 'id' | 'label' | 'family'>[],
  favourites: ReadonlySet<string>,
  filters: CompositionFilters
): StudioPatch[] {
  const needle = filters.query.trim().toLowerCase();
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

  return presets.filter((preset) => {
    const profile = preset.genre ? profileById.get(preset.genre) : undefined;
    const family = profile?.family ?? (preset.isCustom ? 'User Presets' : 'Studio Studies');
    const genreLabel = profile?.label ?? (preset.isCustom ? 'User Presets' : 'Studio Studies');
    const kit = preset.kit ?? 'synth';

    if (filters.family !== 'all' && family !== filters.family) return false;
    if (filters.genre !== 'all' && preset.genre !== filters.genre) return false;
    if (filters.kit !== 'all' && kit !== filters.kit) return false;
    if (!matchesBpm(preset.bpm, filters.bpm)) return false;
    if (filters.visualStyle !== 'all' && preset.visual.mode !== filters.visualStyle) return false;
    if (filters.favouritesOnly && !favourites.has(preset.id)) return false;
    if (filters.userPresetsOnly && !preset.isCustom) return false;

    if (!needle) return true;
    const searchable = [
      preset.name, preset.subtitle, preset.seed, preset.genre ?? '', genreLabel,
      family, kit, String(preset.bpm), preset.visual.mode,
    ].join(' ').toLowerCase();
    return searchable.includes(needle);
  });
}
