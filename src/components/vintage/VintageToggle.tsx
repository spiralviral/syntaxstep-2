import React from 'react';

export interface VintageToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  onText?: string;
  offText?: string;
  title?: string;
  size?: 'xs' | 'sm';
  accentOn?: boolean;
  ariaLabel?: string;
  inlineLabel?: boolean;
  variant?: 'bat' | 'rocker';
}

export const VintageToggle: React.FC<VintageToggleProps> = ({
  checked, onChange, label, onText, offText, title,
  size = 'sm', accentOn = true, ariaLabel, inlineLabel = false,
  variant = 'bat',
}) => {
  const activeClass = checked ? 'is-on' : 'is-off';
  const displayLabel = checked && onText ? onText : !checked && offText ? offText : label;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      title={title || `${label}: ${checked ? onText || 'On' : offText || 'Off'}`}
      onClick={() => onChange(!checked)}
      className={[
        'vintage-toggle', `vintage-toggle--${variant}`,
        `vintage-toggle--${size}`, activeClass,
        accentOn ? 'vintage-toggle--signal' : 'vintage-toggle--neutral',
        inlineLabel ? 'is-inline' : '',
      ].join(' ')}
    >
      <span className="vintage-toggle__housing" aria-hidden="true">
        {variant === 'rocker' ? (
          <span className="vintage-toggle__rocker">
            <span className="vintage-toggle__rocker-face">
              <span>ON</span><span>OFF</span>
            </span>
          </span>
        ) : (
          <>
            <span className="vintage-toggle__nut" />
            <span className="vintage-toggle__socket" />
            <span className="vintage-toggle__lever">
              <span className="vintage-toggle__lever-tip" />
            </span>
          </>
        )}
        <span className="vintage-toggle__status-lamp" aria-hidden="true" />
      </span>
      <span className="vintage-control__label">{displayLabel}</span>
    </button>
  );
};
