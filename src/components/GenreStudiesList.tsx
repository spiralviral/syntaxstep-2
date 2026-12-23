import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import { GENRE_PROFILES } from '../data/presets';
import { StudioPatch } from '../types';

interface GenreStudiesListProps {
  patch: StudioPatch;
  allPresets: StudioPatch[];
  onLoadPreset: (preset: StudioPatch) => void;
  onDeleteCustomPreset: (id: string) => void;
}

interface PresetGroup {
  key: string;
  label: string;
  note?: string;
  items: StudioPatch[];
}

export const GenreStudiesList: React.FC<GenreStudiesListProps> = ({
  patch,
  allPresets,
  onLoadPreset,
  onDeleteCustomPreset,
}) => {
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    studio: true,
    ...(patch.genre ? { [patch.genre]: true } : {}),
  }));

  useEffect(() => {
    const activeKey = patch.isCustom ? 'custom' : patch.genre ?? 'studio';
    setOpenGroups((prev) => (prev[activeKey] ? prev : { ...prev, [activeKey]: true }));
  }, [patch.id, patch.genre, patch.isCustom]);

  const groups = useMemo<PresetGroup[]>(() => {
    const needle = query.trim().toLowerCase();
    const matches = (p: StudioPatch, groupLabel: string) => {
      if (!needle) return true;
      return (
        p.name.toLowerCase().includes(needle) ||
        p.subtitle.toLowerCase().includes(needle) ||
        groupLabel.toLowerCase().includes(needle) ||
        String(p.bpm).includes(needle) ||
        (p.kit ?? '').toLowerCase().includes(needle)
      );
    };

    const out: PresetGroup[] = [];
    const customItems = allPresets.filter((p) => p.isCustom && matches(p, 'User Presets'));
    if (customItems.length > 0) out.push({ key: 'custom', label: 'User Presets', items: customItems });

    const studioItems = allPresets.filter((p) => !p.isCustom && !p.genre && matches(p, 'Studio Studies'));
    if (studioItems.length > 0) out.push({ key: 'studio', label: 'Studio Studies', items: studioItems });

    for (const profile of GENRE_PROFILES) {
      const items = allPresets.filter(
        (p) => !p.isCustom && p.genre === profile.id && matches(p, `${profile.label} ${profile.note} ${profile.family}`)
      );
      if (items.length > 0) {
        out.push({ key: profile.id, label: profile.label, note: profile.note, items });
      }
    }
    return out;
  }, [allPresets, query]);

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = groups.length > 0 && groups.every((g) => Boolean(openGroups[g.key]));
  const toggleAll = () => {
    if (allExpanded) {
      setOpenGroups({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of groups) next[g.key] = true;
      setOpenGroups(next);
    }
  };

  const isSearching = query.trim().length > 0;

  return (
    <div className="vintage-rack__studies flex-1 min-h-0 flex flex-col p-3 gap-2">
      <div className="flex items-baseline justify-between gap-2 shrink-0">
        <h2 className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#ffffff]">
          Composition Studies
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleAll}
            className="font-mono text-[9px] text-[#ffffff] hover:text-[#ff0000] underline underline-offset-2 cursor-pointer whitespace-nowrap"
          >
            {allExpanded ? 'Collapse' : 'Expand'}
          </button>
          <span className="font-mono text-[10px] tabular-nums text-[#ff0000]">
            {groups.reduce((sum, g) => sum + g.items.length, 0)}
          </span>
        </div>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter genre, kit, BPM..."
        aria-label="Filter composition studies"
        className="w-full shrink-0 px-2 py-1 text-[10px] font-mono bg-[#000000] border border-[#ffffff] text-[#ffffff] placeholder:text-[#ff0000] focus:outline-none focus:border-[#ff0000]"
      />

      <div className="flex-1 min-h-0 overflow-y-auto border border-[#ffffff] divide-y divide-[#ffffff]">
        {groups.length === 0 ? (
          <div className="p-3 text-center font-mono text-[10px] text-[#ff0000]">
            No matching presets.
          </div>
        ) : (
          groups.map((group) => {
            const isOpen = isSearching || Boolean(openGroups[group.key]);
            const hasActive = group.items.some((p) => p.id === patch.id);
            const panelId = `genre-group-${group.key}`;
            return (
              <section key={group.key} className="bg-[#000000]">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleGroup(group.key)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left cursor-pointer transition-colors ${
                    hasActive ? 'bg-[#000000] text-[#ff0000]' : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                    )}
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wide truncate">
                      {group.label}
                    </span>
                  </span>
                  <span className="font-mono text-[9px] tabular-nums shrink-0 text-[#ff0000]">
                    {group.items.length}
                  </span>
                </button>

                {isOpen && (
                  <div id={panelId} className="divide-y divide-white/25 border-t border-white/30">
                    {group.note && (
                      <div className="px-3 py-1 font-mono text-[8px] text-[#ff0000] truncate">
                        {group.note}
                      </div>
                    )}
                    {group.items.map((preset) => {
                      const active = preset.id === patch.id;
                      return (
                        <div
                          key={preset.id}
                          className={`vintage-study-row flex items-center justify-between gap-2 pl-4 pr-2 py-1.5 transition-colors ${active ? 'is-active' : ''} ${
                            active ? 'bg-[#ffffff] text-[#000000]' : 'bg-[#000000] text-[#ffffff] hover:bg-[#ff0000]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onLoadPreset(preset)}
                            title={`${preset.name} · ${preset.bpm} BPM · ${(preset.kit ?? 'synth').toUpperCase()} kit`}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[11px] font-semibold truncate">{preset.name}</span>
                              <span className={`font-mono text-[9px] tabular-nums shrink-0 ${active ? 'text-[#ff0000]' : 'text-[#ffffff]'}`}>
                                {(preset.kit ?? 'syn').toUpperCase()} · {preset.bpm}
                              </span>
                            </div>
                          </button>

                          {preset.isCustom && (
                            <button
                              type="button"
                              onClick={() => onDeleteCustomPreset(preset.id)}
                              title={`Delete ${preset.name}`}
                              aria-label={`Delete ${preset.name}`}
                              className={`p-0.5 cursor-pointer shrink-0 ${
                                active ? 'text-[#ff0000]' : 'text-[#ffffff] hover:text-[#000000]'
                              }`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
};
