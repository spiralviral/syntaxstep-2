import React, { useCallback, useRef } from 'react';
import type { HeardRange } from '../benchmark/audio/types';
import { formatPlaybackTime } from '../benchmark/playback/PreviewTransport';

export interface ComparisonWaveformProps {
  peaks: number[];
  durationSec: number;
  positionSec: number;
  isActive: boolean;
  loop: boolean;
  heardRanges: HeardRange[];
  completed: boolean;
  disabled?: boolean;
  label: string;
  onSeek: (sec: number) => void;
}

/**
 * Interactive waveform drawn strictly from real rendered PCM peak bins.
 * Supports click-to-seek, drag-to-scrub, loop boundary indicators, heard
 * coverage markers, and completion readout.
 */
export const ComparisonWaveform: React.FC<ComparisonWaveformProps> = ({
  peaks,
  durationSec,
  positionSec,
  isActive,
  loop,
  heardRanges,
  completed,
  disabled = false,
  label,
  onSeek,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      if (disabled || durationSec <= 0 || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      onSeek(ratio * durationSec);
    },
    [disabled, durationSec, onSeek]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || durationSec <= 0) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    seekFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const progressRatio = durationSec > 0 ? Math.max(0, Math.min(1, positionSec / durationSec)) : 0;
  const hasRealPeaks = peaks.length > 0;

  return (
    <div className="space-y-1.5">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${label} waveform scrubber`}
        aria-valuemin={0}
        aria-valuemax={Number(durationSec.toFixed(2))}
        aria-valuenow={Number(positionSec.toFixed(2))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (disabled || durationSec <= 0) return;
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(durationSec, positionSec + durationSec * 0.05));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, positionSec - durationSec * 0.05));
          }
        }}
        className={`relative h-20 w-full border bg-[#000000] select-none overflow-hidden ${
          isActive ? 'border-[#ff0000]' : 'border-[#ffffff]'
        } ${disabled ? 'cursor-default opacity-50' : 'cursor-ew-resize'}`}
      >
        {/* Loop boundary frame */}
        {loop && (
          <div className="pointer-events-none absolute inset-y-0 left-0 right-0 border-x-2 border-[#ff0000]" />
        )}

        {/* Heard range bottom strip */}
        {durationSec > 0 &&
          heardRanges.map((r, i) => {
            const leftPct = (r.startSec / durationSec) * 100;
            const widthPct = Math.max(0.5, ((r.endSec - r.startSec) / durationSec) * 100);
            return (
              <div
                key={i}
                className="pointer-events-none absolute bottom-0 h-1 bg-[#ffffff]/80"
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              />
            );
          })}

        {/* Real PCM peak bars */}
        {hasRealPeaks ? (
          <svg
            viewBox={`0 0 ${peaks.length} 100`}
            preserveAspectRatio="none"
            className="pointer-events-none h-full w-full"
            aria-hidden="true"
          >
            <line x1={0} y1={50} x2={peaks.length} y2={50} stroke="#ffffff" strokeOpacity="0.25" strokeWidth="0.4" />
            {peaks.map((peak, idx) => {
              const barRatio = idx / peaks.length;
              const h = Math.max(2, Math.min(92, peak * 90));
              const played = isActive && barRatio <= progressRatio;
              return (
                <rect
                  key={idx}
                  x={idx + 0.12}
                  y={50 - h / 2}
                  width={0.76}
                  height={h}
                  fill={played ? '#ff0000' : '#ffffff'}
                  fillOpacity={played ? 1 : 0.85}
                />
              );
            })}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center font-mono text-[10px] tracking-widest text-[#ffffff]/60">
            NO RENDERED PCM AUDIO
          </div>
        )}

        {/* Playhead */}
        {isActive && hasRealPeaks && (
          <div
            className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#ff0000]"
            style={{ left: `${progressRatio * 100}%` }}
          />
        )}
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] tracking-wider text-[#ffffff]">
        <span>{formatPlaybackTime(isActive ? positionSec : 0)}</span>
        <span className={completed ? 'bg-[#ff0000] px-1.5 py-0.5 font-bold text-[#000000]' : 'text-[#ffffff]/70'}>
          {completed ? 'HEARD' : loop ? 'LOOP' : 'EXCERPT'}
        </span>
        <span>{formatPlaybackTime(durationSec)}</span>
      </div>
    </div>
  );
};
