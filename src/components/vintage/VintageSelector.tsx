import React from 'react';

export interface VintageSelectorProps {
  label: string;
  options: string[];
  selectedIndex: number;
  onChange: (index: number) => void;
  disabledOptions?: boolean[];
  ariaLabel?: string;
}

export const VintageSelector: React.FC<VintageSelectorProps> = ({
  label, options, selectedIndex, onChange, ariaLabel, disabledOptions = [],
}) => {
  const count = options.length;
  const selected = count > 0 ? Math.max(0, Math.min(count - 1, selectedIndex)) : 0;
  const step = (direction: number) => {
    if (count < 2) return;
    for (let offset = 1; offset <= count; offset++) {
      const candidate = (selected + direction * offset + count * 2) % count;
      if (!disabledOptions[candidate]) { onChange(candidate); return; }
    }
  };
  const hasPrevious = options.some((_, index) => index !== selected && !disabledOptions[index]);
  const hasNext = hasPrevious;

  return (
    <div className="vintage-selector">
      <div className="vintage-selector__dial">
        <button type="button" onClick={() => step(-1)} aria-label={`Previous ${label}`} disabled={!hasPrevious}>‹</button>
        <button
          type="button"
          className="vintage-selector__face"
          aria-label={ariaLabel || label}
          aria-live="polite"
          title={`${label}: ${options[selected] || 'None'}`}
          onClick={() => step(1)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
            if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
          }}
        >
          <span className="vintage-selector__pointer" style={{ transform: `rotate(${count > 1 ? (selected / (count - 1)) * 120 - 60 : 0}deg)` }} />
          <span className="vintage-selector__value">{options[selected] || '—'}</span>
        </button>
        <button type="button" onClick={() => step(1)} aria-label={`Next ${label}`} disabled={!hasNext}>›</button>
      </div>
      <span className="vintage-control__label">{label}</span>
    </div>
  );
};
