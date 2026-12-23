import React from 'react';

export type VintageIndicatorColor = 'red' | 'amber' | 'green' | 'teal';
export type VintageIndicatorState = 'off' | 'dim' | 'on' | 'blink';

export interface VintageIndicatorProps {
  label?: string;
  color?: VintageIndicatorColor;
  state?: VintageIndicatorState;
  size?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
}

export const VintageIndicator: React.FC<VintageIndicatorProps> = ({
  label, color = 'red', state = 'off', size = 'md', ariaLabel,
}) => (
  <span className="vintage-indicator-wrap">
    <span
      className={['vintage-indicator', `is-${color}`, `is-${state}`, `is-${size}`].join(' ')}
      role="img"
      aria-label={ariaLabel || label || `${color} indicator ${state}`}
    >
      <span className="vintage-indicator__lens" />
      <span className="vintage-indicator__highlight" />
    </span>
    {label && <span className="vintage-control__label">{label}</span>}
  </span>
);
