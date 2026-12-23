import React from 'react';
import { Play, Pause, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { ComparisonAudioAsset, ComparisonCandidateState, ListeningCoverage } from '../benchmark/audio/types';
import { ComparisonWaveform } from './ComparisonWaveform';

export interface ComparisonCandidateProps {
  label: 'TRACK A' | 'TRACK B';
  state: ComparisonCandidateState;
  asset: ComparisonAudioAsset | null;
  listening: ListeningCoverage;
  isActive: boolean;
  isPlaying: boolean;
  isLivePreviewing: boolean;
  positionSec: number;
  loop: boolean;
  revealedLabel: string | null;
  onRenderAndPlay: () => void;
  onCancelRender: () => void;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onLivePreview: () => void;
  onSeek: (sec: number) => void;
}

const STATUS_BADGE: Record<ComparisonCandidateState['status'], string> = {
  'not-rendered': 'NOT RENDERED',
  rendering: 'RENDERING',
  ready: 'READY',
  failed: 'FAILED',
};

export const ComparisonCandidate: React.FC<ComparisonCandidateProps> = ({
  label,
  state,
  asset,
  listening,
  isActive,
  isPlaying,
  isLivePreviewing,
  positionSec,
  loop,
  revealedLabel,
  onRenderAndPlay,
  onCancelRender,
  onPlay,
  onPause,
  onStop,
  onLivePreview,
  onSeek,
}) => {
  const ready = state.status === 'ready' && asset !== null;
  const rendering = state.status === 'rendering';
  const failed = state.status === 'failed';
  const pctHeard = Math.round(listening.coverageRatio * 100);

  return (
    <section
      className={`flex flex-col gap-3 border bg-[#000000] p-4 ${
        isActive ? 'border-[#ff0000]' : 'border-[#ffffff]'
      }`}
      aria-label={label}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#ffffff]/40 pb-2">
        <div className="flex items-center gap-2">
          <h3 className="font-mono text-sm font-bold tracking-widest text-[#ffffff]">{label}</h3>
          {revealedLabel && (
            <span className="bg-[#ff0000] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#000000]">
              {revealedLabel}
            </span>
          )}
        </div>
        <span
          className={`px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider ${
            ready
              ? 'border border-[#ffffff] bg-[#ffffff] text-[#000000]'
              : failed
              ? 'bg-[#ff0000] text-[#000000]'
              : 'border border-[#ffffff] text-[#ffffff]'
          }`}
        >
          {STATUS_BADGE[state.status]}
        </span>
      </div>

      {/* Real PCM Waveform */}
      <ComparisonWaveform
        peaks={asset?.waveformPeaks ?? []}
        durationSec={asset?.durationSeconds ?? 0}
        positionSec={isActive ? positionSec : 0}
        isActive={isActive}
        loop={loop}
        heardRanges={listening.heardRanges}
        completed={listening.completed}
        disabled={!ready}
        label={label}
        onSeek={onSeek}
      />

      {/* Audio metadata — technical loudness stays hidden until reveal */}
      <div className="grid grid-cols-3 gap-2 font-mono text-[10px] text-[#ffffff]/80">
        <div>
          <span className="block text-[#ffffff]/50">LENGTH</span>
          <span>{ready ? `${asset.durationSeconds.toFixed(1)}s` : `${state.excerptBars} bars`}</span>
        </div>
        <div>
          <span className="block text-[#ffffff]/50">FORMAT</span>
          <span>{ready ? `${asset.bitDepth}b/${Math.round(asset.sampleRate / 1000)}k` : 'WAV'}</span>
        </div>
        <div>
          <span className="block text-[#ffffff]/50">HEARD</span>
          <span>{pctHeard}%</span>
        </div>
      </div>

      {/* Render progress bar */}
      {rendering && (
        <div className="space-y-1.5">
          <div className="h-2 w-full border border-[#ffffff] bg-[#000000]">
            <div
              className="h-full bg-[#ff0000] transition-all"
              style={{ width: `${Math.round(state.progress * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[10px] text-[#ffffff]">
            <span>{Math.round(state.progress * 100)}%</span>
            <button
              type="button"
              onClick={onCancelRender}
              className="cursor-pointer border border-[#ffffff] px-2 py-0.5 font-bold hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {/* Failure message */}
      {failed && state.error && (
        <div className="border border-[#ff0000] p-2 font-mono text-[10px] text-[#ff0000]">
          {state.error}
        </div>
      )}

      {/* Candidate controls */}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {!ready && !rendering && (
          <>
            <button
              type="button"
              onClick={onRenderAndPlay}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 border border-[#ff0000] bg-[#ff0000] px-3 py-2 font-mono text-[11px] font-bold text-[#000000] hover:bg-[#ffffff] hover:border-[#ffffff]"
            >
              {failed ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              <span>{failed ? 'RETRY RENDER' : 'RENDER & PLAY'}</span>
            </button>
            <button
              type="button"
              onClick={isLivePreviewing ? onStop : onLivePreview}
              title="Immediate isolated live synth preview without waiting for WAV render."
              className={`inline-flex cursor-pointer items-center gap-1.5 border px-3 py-2 font-mono text-[11px] font-bold ${
                isLivePreviewing
                  ? 'border-[#ff0000] bg-[#ff0000] text-[#000000]'
                  : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
              }`}
            >
              {isLivePreviewing ? <Square className="h-3 w-3 fill-current" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{isLivePreviewing ? 'STOP LIVE' : 'LIVE'}</span>
            </button>
          </>
        )}

        {ready && (
          <>
            <button
              type="button"
              onClick={isActive && isPlaying ? onPause : onPlay}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 border px-3 py-2 font-mono text-[11px] font-bold ${
                isActive && isPlaying
                  ? 'border-[#ff0000] bg-[#ff0000] text-[#000000]'
                  : 'border-[#ffffff] bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000]'
              }`}
            >
              {isActive && isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>PAUSE {label === 'TRACK A' ? 'A' : 'B'}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>PLAY {label === 'TRACK A' ? 'A' : 'B'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onRenderAndPlay}
              title="Re-render WAV asset from scratch."
              className="cursor-pointer border border-[#ffffff] px-2.5 py-2 font-mono text-[10px] font-bold text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Post-reveal technical stats */}
      {revealedLabel && asset && (
        <div className="border-t border-[#ffffff]/30 pt-2 font-mono text-[10px] text-[#ffffff]/80 flex justify-between">
          <span>LUFS: {asset.integratedLoudness?.toFixed(1) ?? '—'}</span>
          <span>TP: {asset.truePeak?.toFixed(1) ?? '—'} dBTP</span>
        </div>
      )}
    </section>
  );
};
