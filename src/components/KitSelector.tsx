import React from 'react';
import { DRUM_KITS } from '../data/presets';
import { DrumKitId } from '../types';

interface KitSelectorProps {
  value: DrumKitId;
  onChange: (kit: DrumKitId) => void;
  compact?: boolean;
}

/** Pure monochrome hardware drum-kit selector: SYN / 707 / 808 / 909 / 404. */
export const KitSelector: React.FC<KitSelectorProps> = ({
  value,
  onChange,
  compact = false,
}) => (
  <div
    role="group"
    aria-label="Drum kit model"
    className="inline-flex items-center border border-[#ffffff] shrink-0"
  >
    <span className="hidden sm:inline px-1.5 font-mono text-[9px] text-[#ff0000] select-none border-r border-[#ffffff]">
      KIT
    </span>
    {DRUM_KITS.map((kit) => {
      const active = value === kit.id;
      return (
        <button
          key={kit.id}
          type="button"
          aria-pressed={active}
          title={`${kit.label}: ${kit.role}`}
          onClick={() => onChange(kit.id)}
          className={`font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2.5 py-1.5 text-[11px]'
          } ${
            active
              ? 'bg-[#ff0000] text-[#000000]'
              : 'bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
          }`}
        >
          {kit.short}
        </button>
      );
    })}
  </div>
);
