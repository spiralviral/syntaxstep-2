import React from 'react';
import { ArrowLeftRight, Pause, Play, Repeat, RotateCcw, Square } from 'lucide-react';
import type { ComparisonReviewMode, PreviewPlaybackMode } from '../benchmark/audio/types';
import type { ComparisonPlaybackSnapshot } from '../benchmark/playback/ComparisonPlayback';
import { VintageMeter } from './vintage/VintageMeter';

export interface ComparisonTransportProps {
  playback: ComparisonPlaybackSnapshot;
  playbackMode: PreviewPlaybackMode;
  sectionNames: Array<{ name: string; startBar: number; bars: number }>;
  selectedSectionIndex: number;
  onPlaySlot: (slot: 'A' | 'B') => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRestart: () => void;
  onSwitchAb: () => void;
  onToggleLoop: () => void;
  onReviewModeChange: (mode: ComparisonReviewMode) => void;
  onPlaybackModeChange: (mode: PreviewPlaybackMode) => void;
  onSectionChange: (index: number) => void;
  onVolumeChange: (vol01: number) => void;
}

export const ComparisonTransport: React.FC<ComparisonTransportProps> = ({
  playback,
  playbackMode,
  sectionNames,
  selectedSectionIndex,
  onPlaySlot,
  onPause,
  onResume,
  onStop,
  onRestart,
  onSwitchAb,
  onToggleLoop,
  onReviewModeChange,
  onPlaybackModeChange,
  onSectionChange,
  onVolumeChange,
}) => {
  const isPlaying = playback.status === 'playing';
  const canSwitch = playback.hasA && playback.hasB;
  const btn = 'inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[10px] font-bold border border-[#ffffff] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-colors';

  return (
    <div className="border border-[#ffffff] bg-[#000000] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Core transport buttons */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Comparison transport">
          <button
            type="button"
            disabled={!playback.hasA}
            onClick={() => onPlaySlot('A')}
            className={`${btn} ${
              playback.activeSlot === 'A' && isPlaying
                ? 'bg-[#ff0000] border-[#ff0000] text-[#000000]'
                : 'bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000]'
            }`}
          >
            <Play className="h-3 w-3 fill-current" />
            <span>PLAY A</span>
          </button>
          <button
            type="button"
            disabled={!playback.hasB}
            onClick={() => onPlaySlot('B')}
            className={`${btn} ${
              playback.activeSlot === 'B' && isPlaying
                ? 'bg-[#ff0000] border-[#ff0000] text-[#000000]'
                : 'bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000]'
            }`}
          >
            <Play className="h-3 w-3 fill-current" />
            <span>PLAY B</span>
          </button>
          <button
            type="button"
            disabled={!playback.hasA && !playback.hasB}
            onClick={isPlaying ? onPause : onResume}
            className={`${btn} bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]`}
          >
            {isPlaying ? <Pause className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
            <span>{isPlaying ? 'PAUSE' : 'RESUME'}</span>
          </button>
          <button
            type="button"
            onClick={onStop}
            className={`${btn} bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]`}
          >
            <Square className="h-3 w-3 fill-current" />
            <span>STOP</span>
          </button>
          <button
            type="button"
            disabled={!playback.hasA && !playback.hasB}
            onClick={onRestart}
            className={`${btn} bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]`}
          >
            <RotateCcw className="h-3 w-3" />
            <span>RESTART</span>
          </button>
          <button
            type="button"
            disabled={!canSwitch}
            onClick={onSwitchAb}
            className={`${btn} bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]`}
          >
            <ArrowLeftRight className="h-3 w-3" />
            <span>A/B SWITCH</span>
          </button>
          <button
            type="button"
            aria-pressed={playback.loop}
            onClick={onToggleLoop}
            className={`${btn} ${
              playback.loop
                ? 'bg-[#ff0000] border-[#ff0000] text-[#000000]'
                : 'bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
            }`}
          >
            <Repeat className="h-3 w-3" />
            <span>LOOP</span>
          </button>
        </div>

        {/* Volume & Live Output Meter */}
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 font-mono text-[10px] text-[#ffffff]">
            <span>VOL</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={playback.volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-24 accent-[#ff0000]"
            />
            <span className="w-8 text-right">{Math.round(playback.volume * 100)}%</span>
          </label>
          <VintageMeter
            type="led"
            value={playback.meterRms}
            peak={playback.meterPeak}
            label="OUT"
            width={16}
            height={32}
            showReadout={false}
          />
        </div>
      </div>

      {/* Mode selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ffffff]/30 pt-3 font-mono text-[10px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[#ffffff]/70">EXCERPT:</span>
          {(['excerpt-8bar', 'full', 'section'] as PreviewPlaybackMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onPlaybackModeChange(mode)}
              className={`cursor-pointer border px-2.5 py-1 font-bold ${
                playbackMode === mode
                  ? 'border-[#ff0000] bg-[#ff0000] text-[#000000]'
                  : 'border-[#ffffff] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
              }`}
            >
              {mode === 'excerpt-8bar' ? '8-BAR' : mode === 'full' ? 'FULL SONG' : 'SECTION'}
            </button>
          ))}
          {playbackMode === 'section' && sectionNames.length > 0 && (
            <select
              value={selectedSectionIndex}
              onChange={(e) => onSectionChange(Number(e.target.value))}
              className="ml-1 border border-[#ffffff] bg-[#000000] px-2 py-1 text-[#ffffff]"
            >
              {sectionNames.map((sec, idx) => (
                <option key={`${sec.name}-${idx}`} value={idx}>
                  {sec.name} ({sec.bars}b)
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-1 text-[#ffffff]/70">LEVEL:</span>
          {(['composition', 'production'] as ComparisonReviewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onReviewModeChange(mode)}
              className={`cursor-pointer border px-2.5 py-1 font-bold uppercase ${
                playback.reviewMode === mode
                  ? 'border-[#ff0000] bg-[#ff0000] text-[#000000]'
                  : 'border-[#ffffff] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
              }`}
            >
              {mode === 'composition' ? 'COMPOSITION (MATCHED)' : 'PRODUCTION (RAW)'}
            </button>
          ))}
          {playback.reviewMode === 'composition' && playback.matchPlan.matched && (
            <span className="ml-1 text-[#ffffff]/70">
              A:{playback.matchPlan.gainDbA > 0 ? '+' : ''}{playback.matchPlan.gainDbA}dB · B:{playback.matchPlan.gainDbB > 0 ? '+' : ''}{playback.matchPlan.gainDbB}dB
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
