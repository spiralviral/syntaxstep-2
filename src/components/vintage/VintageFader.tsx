import React from 'react';

export interface VintageFaderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  ariaLabel: string;
  helpText?: string;
  className?: string;
  orientation?: 'horizontal' | 'vertical';
  showTicks?: boolean;
  centerDetent?: boolean;
}

export const VintageFader: React.FC<VintageFaderProps> = ({
  value, min, max, step = 1, onChange, ariaLabel, helpText, className = '',
  orientation = 'horizontal', showTicks = true, centerDetent = false,
}) => {
  const vertical = orientation === 'vertical';
  const normalized = max > min ? (value - min) / (max - min) : 0;
  const tickCount = 9;

  return (
    <div className={['vintage-fader', vertical ? 'is-vertical' : 'is-horizontal', className].join(' ')}>
      <div className="vintage-fader__well" aria-hidden="true">
        {showTicks && Array.from({ length: tickCount }, (_, index) => (
          <span
            key={index}
            className={index === 0 || index === 4 || index === 8 ? 'is-major' : ''}
            style={vertical ? { top: `${(index / (tickCount - 1)) * 100}%` } : { left: `${(index / (tickCount - 1)) * 100}%` }}
          />
        ))}
        {centerDetent && <i className="vintage-fader__detent" />}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        title={helpText || `${ariaLabel}: drag the slider to change its level.`}
        aria-orientation={orientation}
        onChange={(event) => onChange(Number(event.target.value))}
        className="vintage-fader__input"
        style={vertical ? { writingMode: 'vertical-lr', direction: 'rtl' } : undefined}
      />
      <span className="vintage-fader__position" style={vertical ? { top: `${(1 - normalized) * 100}%` } : { left: `${normalized * 100}%` }} />
    </div>
  );
};
