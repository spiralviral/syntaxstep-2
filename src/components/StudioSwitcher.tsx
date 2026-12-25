import React from 'react';

export type StudioMode = 'video' | 'music';

interface StudioSwitcherProps {
  value: StudioMode;
  onChange: (mode: StudioMode) => void;
}

export const StudioSwitcher: React.FC<StudioSwitcherProps> = ({ value, onChange }) => (
  <div className="inline-flex items-center border border-white p-0.5" role="group" aria-label="Studio mode">
    <button
      type="button"
      aria-pressed={value === 'video'}
      onClick={() => onChange('video')}
      className={`px-3 py-1.5 text-[10px] font-mono font-bold tracking-wider transition-colors ${value === 'video' ? 'bg-white text-black' : 'text-white hover:text-[#ff0000]'}`}
    >
      VIDEO STUDIO
    </button>
    <button
      type="button"
      aria-pressed={value === 'music'}
      onClick={() => onChange('music')}
      className={`px-3 py-1.5 text-[10px] font-mono font-bold tracking-wider transition-colors ${value === 'music' ? 'bg-white text-black' : 'text-white hover:text-[#ff0000]'}`}
    >
      MUSIC STUDIO
    </button>
  </div>
);
