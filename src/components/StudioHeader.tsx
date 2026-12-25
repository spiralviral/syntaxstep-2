import React from 'react';
import type { ReactNode } from 'react';
import type { AppView } from '../types';
import { StudioSwitcher, type StudioMode } from './StudioSwitcher';

const VIDEO_NAV: { id: AppView; label: string }[] = [
  { id: 'stage', label: 'Stage' },
  { id: 'shorts', label: 'Shorts & Reels' },
  { id: 'discover', label: 'Discover' },
  { id: 'editor', label: 'Editor' },
];

const MUSIC_NAV: { id: AppView; label: string }[] = [
  { id: 'stage', label: 'Stage' },
  { id: 'discover', label: 'Discover' },
  { id: 'sequencer', label: 'Sequencer' },
  { id: 'synthesis', label: 'Synthesis' },
  { id: 'compare', label: 'Compare' },
  { id: 'references', label: 'References' },
];

interface StudioHeaderProps {
  studio: StudioMode;
  onStudioChange: (mode: StudioMode) => void;
  view: AppView;
  onViewChange: (view: AppView) => void;
  children: ReactNode;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  studio, onStudioChange, view, onViewChange, children,
}) => (
  <header className="vintage-console__header sticky top-0 z-30 min-h-11 shrink-0 px-3 sm:px-4 lg:px-5 py-2 border-b border-[#ffffff] bg-[#000000] flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
    <a
      href="#stage"
      onClick={(event) => { event.preventDefault(); onViewChange('stage'); }}
      className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
    >
      SYNTAXSTEP
    </a>
    <StudioSwitcher value={studio} onChange={onStudioChange} />
    <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Studio views">
      {(studio === 'music' ? MUSIC_NAV : VIDEO_NAV).map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onViewChange(item.id)}
              className={`text-sm font-medium whitespace-nowrap shrink-0 pb-0.5 border-b transition-colors cursor-pointer ${active ? 'text-[#ff0000] border-[#ff0000] font-semibold' : 'text-white border-transparent hover:text-[#ff0000]'}`}
            >
              {item.label}
            </button>
          );
      })}
    </nav>
    <div className="flex items-center gap-3 flex-wrap justify-end">{children}</div>
  </header>
);
