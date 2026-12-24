import React, { useState } from 'react';
import type { StudioPatch, VisualMode } from '../types';
import { CompositionDiscoveryGrid } from './CompositionDiscoveryGrid';
import { VisualDiscoveryGrid } from './VisualDiscoveryGrid';

interface DiscoveryViewProps {
  patch: StudioPatch;
  allPresets: StudioPatch[];
  onLoadPreset: (preset: StudioPatch) => void;
  onDeleteCustomPreset: (id: string) => void;
  onSelectVisual: (mode: VisualMode) => void;
}

export const DiscoveryView: React.FC<DiscoveryViewProps> = ({
  patch, allPresets, onLoadPreset, onDeleteCustomPreset, onSelectVisual,
}) => {
  const [section, setSection] = useState<'visuals' | 'compositions'>('visuals');

  return (
    <div className="space-y-6">
      <header className="border-b border-white pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[9px] tracking-[0.2em] text-[#ff0000]">SYNTAXSTEP / LIBRARY</p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">Discover</h1>
          <p className="text-xs text-white/65 mt-1">Browse visual systems and musical starting points.</p>
        </div>
        <div role="tablist" aria-label="Discovery categories" className="inline-flex self-start sm:self-auto border border-white p-0.5">
          <button type="button" role="tab" aria-selected={section === 'visuals'} onClick={() => setSection('visuals')} className={`px-3 py-2 font-mono text-[10px] ${section === 'visuals' ? 'bg-white text-black' : 'text-white'}`}>
            VISUAL STYLES
          </button>
          <button type="button" role="tab" aria-selected={section === 'compositions'} onClick={() => setSection('compositions')} className={`px-3 py-2 font-mono text-[10px] ${section === 'compositions' ? 'bg-white text-black' : 'text-white'}`}>
            COMPOSITIONS
          </button>
        </div>
      </header>

      {section === 'visuals' ? (
        <VisualDiscoveryGrid activeMode={patch.visual.mode} onSelect={onSelectVisual} />
      ) : (
        <CompositionDiscoveryGrid
          activePatchId={patch.id}
          presets={allPresets}
          onLoadPreset={onLoadPreset}
          onDeleteCustomPreset={onDeleteCustomPreset}
        />
      )}
    </div>
  );
};
