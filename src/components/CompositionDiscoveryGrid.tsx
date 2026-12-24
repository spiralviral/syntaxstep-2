import React, { useEffect, useMemo, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import type { StudioPatch } from '../types';
import { GENRE_PROFILES } from '../data/presets';
import { VISUAL_STYLES } from '../visuals/catalog';
import { StylePreview } from './StylePreview';
import {
  DEFAULT_COMPOSITION_FILTERS,
  filterCompositionPresets,
  type BpmFilter,
  type CompositionFilters,
} from '../utils/discoveryFilters';

const FAVOURITES_KEY = 'syntaxstep_composition_favourites_v1';

interface CompositionDiscoveryGridProps {
  activePatchId: string;
  presets: StudioPatch[];
  onLoadPreset: (preset: StudioPatch) => void;
  onDeleteCustomPreset: (id: string) => void;
}

function loadPresetFavourites(): Set<string> {
  try {
    const saved = localStorage.getItem(FAVOURITES_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // Storage can be unavailable or contain an older malformed value.
  }
  return new Set();
}

export const CompositionDiscoveryGrid: React.FC<CompositionDiscoveryGridProps> = ({
  activePatchId, presets, onLoadPreset, onDeleteCustomPreset,
}) => {
  const [filters, setFilters] = useState<CompositionFilters>(DEFAULT_COMPOSITION_FILTERS);
  const [favourites, setFavourites] = useState<Set<string>>(loadPresetFavourites);

  useEffect(() => {
    try {
      localStorage.setItem(FAVOURITES_KEY, JSON.stringify([...favourites]));
    } catch {
      // Keep favourite changes for this session if storage is unavailable.
    }
  }, [favourites]);

  const families = useMemo(
    () => [...new Set(GENRE_PROFILES.map((profile) => profile.family))].sort(),
    []
  );
  const genres = useMemo(
    () => [...GENRE_PROFILES].sort((a, b) => a.label.localeCompare(b.label)),
    []
  );
  const kits = useMemo(
    () => [...new Set(presets.map((preset) => preset.kit ?? 'synth'))].sort(),
    [presets]
  );
  const filtered = useMemo(
    () => filterCompositionPresets(presets, GENRE_PROFILES, favourites, filters),
    [presets, favourites, filters]
  );

  const updateFilter = <K extends keyof CompositionFilters>(key: K, value: CompositionFilters[K]) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
  };
  const toggleFavourite = (id: string) => {
    setFavourites((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return (
    <section aria-label="Composition discovery" className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Compositions</h2>
          <p className="mt-1 text-xs font-mono text-white/65">Explore studio studies, genre presets and your saved compositions.</p>
        </div>
        <label className="flex items-center gap-2 border border-white px-3 py-2 w-full lg:max-w-sm">
          <span className="font-mono text-[9px] text-[#ff0000]">SEARCH</span>
          <input
            type="search"
            aria-label="Search compositions"
            value={filters.query}
            onChange={(event) => updateFilter('query', event.target.value)}
            placeholder="Name, genre, seed, kit, style..."
            className="min-w-0 flex-1 bg-black text-xs text-white placeholder:text-white/40 outline-none"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[9px] text-white/60">GENRE FAMILY</span>
          <select aria-label="Filter genre family" value={filters.family} onChange={(event) => updateFilter('family', event.target.value)} className="bg-black border border-white px-2 py-2 text-[10px] text-white">
            <option value="all">All families</option>
            {families.map((family) => <option key={family} value={family}>{family}</option>)}
            <option value="Studio Studies">Studio Studies</option>
            <option value="User Presets">User Presets</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[9px] text-white/60">GENRE</span>
          <select aria-label="Filter genre" value={filters.genre} onChange={(event) => updateFilter('genre', event.target.value)} className="bg-black border border-white px-2 py-2 text-[10px] text-white">
            <option value="all">All genres</option>
            {genres.map((genre) => <option key={genre.id} value={genre.id}>{genre.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[9px] text-white/60">DRUM KIT</span>
          <select aria-label="Filter drum kit" value={filters.kit} onChange={(event) => updateFilter('kit', event.target.value)} className="bg-black border border-white px-2 py-2 text-[10px] text-white">
            <option value="all">All kits</option>
            {kits.map((kit) => <option key={kit} value={kit}>{kit.toUpperCase()}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[9px] text-white/60">BPM</span>
          <select aria-label="Filter BPM" value={filters.bpm} onChange={(event) => updateFilter('bpm', event.target.value as BpmFilter)} className="bg-black border border-white px-2 py-2 text-[10px] text-white">
            <option value="all">All tempos</option>
            <option value="under-100">Below 100</option>
            <option value="100-119">100–119</option>
            <option value="120-139">120–139</option>
            <option value="140-159">140–159</option>
            <option value="160-plus">160+</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-mono text-[9px] text-white/60">VISUAL STYLE</span>
          <select aria-label="Filter visual style" value={filters.visualStyle} onChange={(event) => updateFilter('visualStyle', event.target.value)} className="bg-black border border-white px-2 py-2 text-[10px] text-white">
            <option value="all">All visual styles</option>
            {VISUAL_STYLES.map((style) => <option key={style.id} value={style.id}>{style.label}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={filters.favouritesOnly} onClick={() => updateFilter('favouritesOnly', !filters.favouritesOnly)} className={`border px-3 py-1.5 font-mono text-[10px] ${filters.favouritesOnly ? 'border-[#ff0000] bg-[#ff0000] text-white' : 'border-white text-white'}`}>
          Favourites only · {favourites.size}
        </button>
        <button type="button" aria-pressed={filters.userPresetsOnly} onClick={() => updateFilter('userPresetsOnly', !filters.userPresetsOnly)} className={`border px-3 py-1.5 font-mono text-[10px] ${filters.userPresetsOnly ? 'border-[#ff0000] bg-[#ff0000] text-white' : 'border-white text-white'}`}>
          User presets only
        </button>
        <span className="ml-auto font-mono text-[10px] text-white/60">{filtered.length} / {presets.length} COMPOSITIONS</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map((preset) => {
          const active = preset.id === activePatchId;
          const favourite = favourites.has(preset.id);
          const profile = GENRE_PROFILES.find((item) => item.id === preset.genre);
          const visual = VISUAL_STYLES.find((item) => item.id === preset.visual.mode);
          const genreName = profile?.label ?? (preset.isCustom ? 'User Preset' : 'Studio Study');
          return (
            <article key={preset.id} className={`border bg-black ${active ? 'border-[#ff0000]' : 'border-white'}`}>
              <div className="p-2.5">
                <StylePreview mode={preset.visual.mode} />
                <div className="flex items-start justify-between gap-2 mt-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm truncate">{preset.name}</h3>
                    <p className="font-mono text-[9px] text-[#ff0000] mt-0.5">{genreName} · {profile?.family ?? (preset.isCustom ? 'User Presets' : 'Studio Studies')}</p>
                  </div>
                  <button type="button" aria-label={`${favourite ? 'Remove' : 'Add'} ${preset.name} ${favourite ? 'from' : 'to'} favourites`} aria-pressed={favourite} onClick={() => toggleFavourite(preset.id)} className="border border-white/70 p-1.5 text-[#ff0000] shrink-0">
                    <Star className="w-3.5 h-3.5" fill={favourite ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <p className="text-[11px] leading-snug text-white/65 mt-1">{preset.subtitle}</p>
                <dl className="grid grid-cols-3 gap-x-2 gap-y-1 mt-3 font-mono text-[9px]">
                  <div><dt className="text-white/45">KIT</dt><dd>{(preset.kit ?? 'synth').toUpperCase()}</dd></div>
                  <div><dt className="text-white/45">BPM</dt><dd>{preset.bpm}</dd></div>
                  <div><dt className="text-white/45">VISUAL</dt><dd className="truncate">{visual?.label ?? preset.visual.mode}</dd></div>
                  <div className="col-span-3"><dt className="text-white/45">SEED</dt><dd className="truncate">{preset.seed}</dd></div>
                </dl>
              </div>
              <div className="flex items-center gap-2 border-t border-white px-2.5 py-2">
                <button type="button" onClick={() => onLoadPreset(preset)} className="flex-1 border border-white px-3 py-2 text-[10px] font-mono font-bold hover:bg-white hover:text-black">
                  Load {preset.name}
                </button>
                {preset.isCustom && (
                  <button type="button" aria-label={`Delete ${preset.name}`} title={`Delete ${preset.name}`} onClick={() => onDeleteCustomPreset(preset.id)} className="border border-white p-2 text-[#ff0000]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="border border-white p-8 text-center font-mono text-xs text-[#ff0000]">
          No compositions match these filters.
        </div>
      )}
    </section>
  );
};
