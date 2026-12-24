import React, { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import type { VisualMode } from '../types';
import { VISUAL_CATEGORIES, VISUAL_STYLES, type VisualCategory } from '../visuals/catalog';
import { useFavourites } from './useFavourites';
import { StylePreview } from './StylePreview';

interface VisualDiscoveryGridProps {
  activeMode: VisualMode;
  onSelect: (mode: VisualMode) => void;
}

type CategoryFilter = 'All' | 'Favourites' | VisualCategory;

export const VisualDiscoveryGrid: React.FC<VisualDiscoveryGridProps> = ({ activeMode, onSelect }) => {
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [query, setQuery] = useState('');
  const [favourites, toggleFavourite] = useFavourites();

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return VISUAL_STYLES.filter((style) => {
      if (category === 'Favourites' && !favourites.has(style.id)) return false;
      if (category !== 'All' && category !== 'Favourites' && style.category !== category) return false;
      if (!needle) return true;
      return [style.label, style.category, style.description, style.index].join(' ').toLowerCase().includes(needle);
    });
  }, [category, favourites, query]);

  const categories: CategoryFilter[] = [
    'All',
    'Favourites',
    ...VISUAL_CATEGORIES.filter((item) => item !== 'All'),
  ];

  return (
    <section aria-label="Visual style discovery" className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Visual Styles</h2>
          <p className="mt-1 text-xs font-mono text-white/65">Browse the full visual engine catalogue. Previews render as cards approach the viewport.</p>
        </div>
        <label className="flex items-center gap-2 border border-white px-3 py-2 w-full lg:max-w-sm">
          <span className="font-mono text-[9px] text-[#ff0000]">SEARCH</span>
          <input
            type="search"
            aria-label="Search visual styles"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name, category, description..."
            className="min-w-0 flex-1 bg-black text-xs text-white placeholder:text-white/40 outline-none"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-1.5" aria-label="Visual style categories">
        {categories.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={category === item}
            onClick={() => setCategory(item)}
            className={`px-2.5 py-1.5 text-[10px] font-mono border transition-colors ${category === item ? 'bg-[#ff0000] border-[#ff0000] text-white' : 'border-white text-white hover:border-[#ff0000]'}`}
          >
            {item}
            {item === 'All' ? ` · ${VISUAL_STYLES.length}` : item === 'Favourites' ? ` · ${favourites.size}` : ''}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-white/65">
        <span>{filtered.length} / {VISUAL_STYLES.length} STYLES</span>
        <span>SELECTING A STYLE UPDATES THE CURRENT PATCH</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {filtered.map((style) => {
          const active = style.id === activeMode;
          const favourite = favourites.has(style.id);
          return (
            <article key={style.id} className={`relative border ${active ? 'border-[#ff0000]' : 'border-white'} bg-black`}>
              <button
                type="button"
                aria-label={`Select visual style ${style.label}`}
                aria-pressed={active}
                onClick={() => onSelect(style.id)}
                className="w-full text-left p-2.5 pb-3 flex flex-col gap-2 cursor-pointer"
              >
                <StylePreview mode={style.id} />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] text-[#ff0000]">{style.index} · {style.category}</span>
                  {active && <span className="font-mono text-[8px] border border-[#ff0000] px-1">ACTIVE</span>}
                </div>
                <span className="text-sm font-semibold">{style.label}</span>
                <span className="text-[11px] leading-snug text-white/70">{style.description}</span>
              </button>
              <button
                type="button"
                aria-label={`${favourite ? 'Remove' : 'Add'} ${style.label} ${favourite ? 'from' : 'to'} favourites`}
                aria-pressed={favourite}
                onClick={() => toggleFavourite(style.id)}
                className="absolute top-3 right-3 border border-white/70 bg-black/85 p-1.5 text-[#ff0000] cursor-pointer"
              >
                <Star className="w-3.5 h-3.5" fill={favourite ? 'currentColor' : 'none'} />
              </button>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="border border-white p-8 text-center font-mono text-xs text-[#ff0000]">
          No visual styles match these filters.
        </div>
      )}
    </section>
  );
};
