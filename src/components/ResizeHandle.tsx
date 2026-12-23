import React, { useCallback, useEffect, useRef, useState } from 'react';

interface ResizeHandleProps {
  orientation: 'vertical' | 'horizontal';
  label: string;
  value: number;
  min: number;
  max: number;
  invert?: boolean;
  className?: string;
  readout?: string;
  getStartValue?: () => number;
  onResize: (nextValue: number) => void;
  onReset?: () => void;
}

/**
 * Vintage hardware splitter bar rendered in pure #000000 / #FFFFFF / #FF0000.
 * Supports pointer drag, touch drag, double-click reset, and arrow-key nudging.
 */
export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  orientation,
  label,
  value,
  min,
  max,
  invert = false,
  className = '',
  readout,
  getStartValue,
  onResize,
  onReset,
}) => {
  const [dragging, setDragging] = useState(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startPos: number;
    startValue: number;
  } | null>(null);

  const isVertical = orientation === 'vertical';

  const endDrag = useCallback(() => {
    dragStateRef.current = null;
    setDragging(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }, []);

  useEffect(() => endDrag, [endDrag]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    const startValue = getStartValue ? getStartValue() : value;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startPos: isVertical ? e.clientX : e.clientY,
      startValue,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    document.body.style.cursor = isVertical ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || e.pointerId !== state.pointerId) return;
    const currentPos = isVertical ? e.clientX : e.clientY;
    const rawDelta = currentPos - state.startPos;
    const delta = invert ? -rawDelta : rawDelta;
    onResize(Math.max(min, Math.min(max, state.startValue + delta)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || e.pointerId !== state.pointerId) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    endDrag();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 48 : 12;
    const decKey = isVertical ? (invert ? 'ArrowRight' : 'ArrowLeft') : invert ? 'ArrowDown' : 'ArrowUp';
    const incKey = isVertical ? (invert ? 'ArrowLeft' : 'ArrowRight') : invert ? 'ArrowUp' : 'ArrowDown';

    if (e.key === decKey) {
      e.preventDefault();
      onResize(Math.max(min, value - step));
    } else if (e.key === incKey) {
      e.preventDefault();
      onResize(Math.min(max, value + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onResize(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onResize(max);
    } else if ((e.key === 'Enter' || e.key === '0') && onReset) {
      e.preventDefault();
      onReset();
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={orientation}
      aria-label={label}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      title={`${label} (drag or use arrow keys, double-click to reset)`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={endDrag}
      onKeyDown={handleKeyDown}
      onDoubleClick={onReset}
      className={`group relative shrink-0 select-none touch-none flex items-center justify-center bg-[#000000] transition-colors focus-visible:outline-2 focus-visible:outline-[#ff0000] focus-visible:outline-offset-[-2px] ${
        isVertical
          ? 'w-[10px] h-full cursor-col-resize border-r border-[#ffffff]'
          : 'h-[10px] w-full cursor-row-resize border-b border-[#ffffff]'
      } ${dragging ? 'bg-[#ff0000]' : 'hover:bg-[#ff0000]'} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`flex items-center justify-center gap-[3px] pointer-events-none ${
          isVertical ? 'flex-col' : 'flex-row'
        }`}
      >
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className={`block ${
              isVertical ? 'w-[2px] h-[6px]' : 'h-[2px] w-[10px]'
            } ${dragging ? 'bg-[#000000]' : 'bg-[#ffffff] group-hover:bg-[#000000]'}`}
          />
        ))}
      </span>
      {dragging && readout && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute z-30 font-mono text-[9px] font-bold tabular-nums px-1.5 py-0.5 bg-[#000000] text-[#ff0000] border border-[#ff0000] whitespace-nowrap ${
            isVertical ? 'right-3 top-1/2 -translate-y-1/2' : 'bottom-3 left-1/2 -translate-x-1/2'
          }`}
        >
          {readout}
        </span>
      )}
    </div>
  );
};
