import React, { useRef, useState } from 'react';

export type VintageKnobVariant = 'moog' | 'roland' | 'chrome' | 'bakelite';

export interface VintageKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  displayValue: string;
  onChange: (next: number) => void;
  size?: number;
  lockedBadge?: boolean;
  ariaLabel?: string;
  helpText?: string;
  variant?: VintageKnobVariant;
  tickCount?: number;
}

const START_ANGLE = -135;
const SWEEP_ANGLE = 270;

export const VintageKnob: React.FC<VintageKnobProps> = ({
  label, value, min, max, step = 1, defaultValue, displayValue,
  onChange, size = 52, lockedBadge = false, ariaLabel, helpText,
  variant = 'moog', tickCount = 11,
}) => {
  const [active, setActive] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const clamped = Math.max(min, Math.min(max, value));
  const norm = max > min ? (clamped - min) / (max - min) : 0;
  const angleDeg = START_ANGLE + norm * SWEEP_ANGLE;

  const snap = (raw: number) => {
    const safeStep = step > 0 ? step : 1;
    const bounded = Math.max(min, Math.min(max, raw));
    const snapped = Math.round((bounded - min) / safeStep) * safeStep + min;
    const decimals = safeStep < 1 ? Math.max(1, String(safeStep).split('.')[1]?.length || 2) : 0;
    return Number(Math.max(min, Math.min(max, snapped)).toFixed(decimals));
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragRef.current = { startY: event.clientY, startVal: clamped };
    setActive(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const distance = dragRef.current.startY - event.clientY;
    const sensitivity = event.shiftKey ? 0.0022 : 0.0075;
    onChange(snap(dragRef.current.startVal + distance * sensitivity * (max - min)));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setActive(false);
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    const direction = event.deltaY < 0 ? 1 : -1;
    const multiplier = event.shiftKey ? 1 : Math.max(1, Math.round((max - min) / step / 40));
    onChange(snap(clamped + direction * step * multiplier));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const increments: Record<string, number> = {
      ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step,
      PageUp: step * 5, PageDown: -step * 5,
    };
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      onChange(event.key === 'Home' ? min : max);
      return;
    }
    const delta = increments[event.key];
    if (delta !== undefined) {
      event.preventDefault();
      onChange(snap(clamped + delta));
    }
  };

  return (
    <div className="vintage-control vintage-knob-wrap">
      <div
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel || label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-valuetext={displayValue}
        title={`${label}: ${helpText ? helpText + " " : ""}Current value ${displayValue}. Drag or scroll to adjust; double-click to reset.`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        onDoubleClick={() => defaultValue !== undefined && onChange(snap(defaultValue))}
        className={`vintage-knob vintage-knob--${variant} ${active ? 'is-active' : ''}`}
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 76 76" className="vintage-knob__scale" aria-hidden="true">
          {Array.from({ length: tickCount }, (_, index) => {
            const position = index / Math.max(1, tickCount - 1);
            const radians = ((START_ANGLE + position * SWEEP_ANGLE - 90) * Math.PI) / 180;
            const major = index === 0 || index === tickCount - 1 || index === Math.floor(tickCount / 2);
            const x1 = 38 + Math.cos(radians) * (major ? 30 : 32);
            const y1 = 38 + Math.sin(radians) * (major ? 30 : 32);
            const x2 = 38 + Math.cos(radians) * 35;
            const y2 = 38 + Math.sin(radians) * 35;
            return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} className={position <= norm ? 'is-lit' : ''} />;
          })}
        </svg>
        <span className="vintage-knob__body" style={{ transform: `rotate(${angleDeg}deg)` }}>
          <span className="vintage-knob__pointer" />
          <span className="vintage-knob__cap" />
        </span>
      </div>
      <div className="vintage-knob__readout">
        {draft === null ? (
          <button
            type="button"
            title={`Type ${label} (${min} to ${max})`}
            onClick={() => { cancelRef.current = false; setDraft(String(clamped)); }}
            className="vintage-knob__value"
          >{displayValue}</button>
        ) : (
          <input
            autoFocus
            inputMode="decimal"
            aria-label={`${label} value`}
            value={draft}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => {
              const parsed = Number.parseFloat(draft.replace(',', '.'));
              if (!cancelRef.current && Number.isFinite(parsed)) onChange(snap(parsed));
              setDraft(null);
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Escape') cancelRef.current = true;
              if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
            }}
            className="vintage-knob__input"
          />
        )}
        <span className="vintage-control__label">{label}{lockedBadge ? ' · L' : ''}</span>
      </div>
    </div>
  );
};
