import React from 'react';
import type { CompositionPlayerInfo } from '../audio/compositionPlayer';
import type { CompositionRenderStatus } from '../hooks/useGeneratedComposition';
import { formatDuration } from '../utils/exporter';

interface CompositionDeckProps {
  status: CompositionRenderStatus;
  progress: number;
  stage: string;
  error: string | null;
  info: CompositionPlayerInfo | null;
  isPlaying: boolean;
  positionSec: number;
  onSeek: (positionSec: number) => void;
}

export const CompositionDeck: React.FC<CompositionDeckProps> = ({
  status,
  progress,
  stage,
  error,
  info,
  isPlaying,
  positionSec,
  onSeek,
}) => {
  const duration = info?.durationSec ?? 0;
  const safePosition = Math.max(0, Math.min(duration, positionSec));
  const progressPct = duration > 0 ? (safePosition / duration) * 100 : 0;

  return (
    <section className="border border-[#ffffff] bg-[#000000] p-2 space-y-2" aria-label="Generated composition">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-mono text-[9px] tracking-[0.16em] text-[#ff0000]">PRIMARY GENERATION ENGINE</div>
          <div className="font-mono text-[11px] font-bold text-[#ffffff]">FULL COMPOSITION</div>
        </div>
        <span className="shrink-0 border border-[#ffffff] px-2 py-1 font-mono text-[8px] text-[#ffffff]">
          {status === 'rendering' ? 'RENDERING' : status === 'error' ? 'ERROR' : isPlaying ? 'PLAYING' : 'READY'}
        </span>
      </div>

      {status === 'rendering' && (
        <div className="space-y-1">
          <div className="h-1.5 border border-[#ffffff] bg-[#000000]" role="progressbar" aria-label={stage} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="h-full bg-[#ff0000]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="font-mono text-[8px] text-[#ffffff]/70">{stage} · {Math.round(progress * 100)}%</div>
        </div>
      )}

      {error && <div role="alert" className="border border-[#ff0000] px-2 py-1 font-mono text-[9px] text-[#ff0000]">{error}</div>}

      {info && status === 'ready' && (
        <>
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="truncate font-mono text-[10px] text-[#ffffff]">{info.genreId} · {info.seed}</div>
            <div className="shrink-0 font-mono text-[9px] text-[#ff0000]">{info.totalBars} BARS</div>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <div className="border border-[#ffffff]/50 px-1.5 py-1">
              <div className="font-mono text-[8px] text-[#ffffff]/55">TEMPO</div>
              <div className="font-mono text-[12px] text-[#ffffff]">{info.bpm} <span className="text-[8px]">BPM</span></div>
            </div>
            <div className="border border-[#ffffff]/50 px-1.5 py-1">
              <div className="font-mono text-[8px] text-[#ffffff]/55">METER</div>
              <div className="font-mono text-[12px] text-[#ffffff]">{info.beatsPerBar}/4</div>
            </div>
            <div className="border border-[#ffffff]/50 px-1.5 py-1">
              <div className="font-mono text-[8px] text-[#ffffff]/55">LENGTH</div>
              <div className="font-mono text-[12px] text-[#ffffff]">{formatDuration(duration)}</div>
            </div>
          </div>

          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={Math.max(0.01, duration)}
              step={0.05}
              value={safePosition}
              disabled={duration <= 0}
              onChange={(event) => onSeek(Number(event.target.value))}
              aria-label="Composition playhead"
              className="w-full h-1 accent-[#ff0000] cursor-pointer disabled:opacity-40"
            />
            <div className="flex items-center justify-between font-mono text-[8px] text-[#ffffff]/60">
              <span>{formatDuration(safePosition)} {isPlaying ? '· PLAYING' : ''}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1" aria-label="Composition sections">
            {info.sections.map((section) => (
              <button
                key={section.id}
                type="button"
                title={`Seek to ${section.name} · bar ${section.startBar + 1}`}
                onClick={() => onSeek(section.startBar * info.secondsPerBar)}
                className="border border-[#ffffff]/60 px-1.5 py-1 font-mono text-[8px] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]"
              >
                {section.name.toUpperCase()}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
