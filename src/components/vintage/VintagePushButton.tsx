import React, { useState } from 'react';

export interface VintagePushButtonProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
  onPressChange?: (pressed: boolean) => void;
  mode?: 'latching' | 'momentary';
  variant?: 'ivory' | 'red' | 'teal' | 'graphite' | 'amber';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  indicator?: boolean;
  ariaLabel?: string;
  helpText?: string;
}

export const VintagePushButton: React.FC<VintagePushButtonProps> = ({
  label, active = false, onClick, onPressChange, mode = 'latching',
  variant = 'graphite', size = 'md', indicator = true, ariaLabel, helpText,
}) => {
  const [pressed, setPressed] = useState(false);
  const lit = mode === 'momentary' ? pressed || active : active;
  const press = (next: boolean) => {
    if (mode !== 'momentary') return;
    setPressed(next);
    onPressChange?.(next);
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel || label}
      title={helpText || `Press ${label} to trigger this control.`}
      aria-pressed={mode === 'latching' ? active : pressed}
      onClick={onClick}
      onPointerDown={() => press(true)}
      onPointerUp={() => press(false)}
      onPointerCancel={() => press(false)}
      onPointerLeave={() => press(false)}
      onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') press(true); }}
      onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') press(false); }}
      className={[
        'vintage-push', `vintage-push--${variant}`, `vintage-push--${size}`,
        lit ? 'is-active' : '',
      ].join(' ')}
    >
      {indicator && <span className="vintage-push__lamp" aria-hidden="true" />}
      <span className="vintage-push__cap">{label}</span>
    </button>
  );
};
