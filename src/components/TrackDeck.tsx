import React, { useMemo, useRef, useState } from 'react';
import { Pause, Play, Square, Trash2, Upload, X } from 'lucide-react';
import { buildEffectiveBeatGrid, getTrackBeatPosition } from '../audio/beatTimeline';
import { SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import {
  AudioSourceMode,
  TrackAnalysis,
  TrackReactiveSettings,
} from '../types';
import { formatDuration } from '../utils/exporter';
import { TrackWaveform } from './TrackWaveform';
import { VintageKnob, VintageToggle } from './VintageControls';

interface TrackDeckProps {
  sourceMode: AudioSourceMode;
  trackPlayer: SyntaxstepTrackPlayer;
  analysis: TrackAnalysis | null;
  trackSettings: TrackReactiveSettings;
  isTrackPlaying: boolean;
  isAnalyzing: boolean;
  analysisProgress: number;
  analysisStage: string;
  trackError: string | null;
  compact?: boolean;
  onSourceModeChange: (mode: AudioSourceMode) => void;
  onUploadFile: (file: File) => void;
  onCancelAnalysis?: () => void;
  onToggleTrackPlay: () => void;
  onStopTrack: () => void;
  onClearTrack: () => void;
  onSeekTrack: (sec: number) => void;
  onUpdateTrackSettings: (next: Partial<TrackReactiveSettings>) => void;
  onSyncPatchBpm: (bpm: number) => void;
}

const SOURCE_MODES: { id: AudioSourceMode; label: string }[] = [
  { id: 'synth', label: 'Synth' },
  { id: 'track', label: 'Track' },
  { id: 'hybrid', label: 'Hybrid' },
];

export const TrackDeck: React.FC<TrackDeckProps> = ({
  sourceMode,
  trackPlayer,
  analysis,
  trackSettings,
  isTrackPlaying,
  isAnalyzing,
  analysisProgress,
  analysisStage,
  trackError,
  compact = false,
  onSourceModeChange,
  onUploadFile,
  onCancelAnalysis,
  onToggleTrackPlay,
  onStopTrack,
  onClearTrack,
  onSeekTrack,
  onUpdateTrackSettings,
  onSyncPatchBpm,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    onUploadFile(file);
  };

  const timeline = useMemo(
    () => (analysis ? buildEffectiveBeatGrid(analysis, trackSettings.bpmMultiplier) : null),
    [analysis, trackSettings.bpmMultiplier]
  );
  const effectiveBpm = timeline?.effectiveBpm ?? 0;
  const pos = timeline ? getTrackBeatPosition(timeline, playheadSec) : null;
  const barNum = pos?.barNumber ?? 1;
  const beatInBar = pos?.beatInBar ?? 1;

  return (
    <section
      className={`bg-[#000000] shrink-0 ${
        compact ? 'border-b border-[#ffffff] p-2.5 space-y-2' : 'border border-[#ffffff] p-4 space-y-4'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDraggingFile(true);
      }}
      onDragLeave={() => setDraggingFile(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingFile(false);
        handleFiles(e.dataTransfer.files);
      }}
    >
      {/* Top row: Source Mode Switcher + Upload Trigger */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center border border-[#ffffff]">
          {SOURCE_MODES.map((m) => {
            const active = sourceMode === m.id;
            const disabled = (m.id === 'track' || m.id === 'hybrid') && !analysis;
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => onSourceModeChange(m.id)}
                className={`px-2 py-1 text-[10px] font-mono uppercase cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#ff0000] text-[#ffffff] font-semibold'
                    : disabled
                    ? 'bg-[#000000] text-[#ffffff] opacity-35 cursor-not-allowed'
                    : 'bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
              draggingFile
                ? 'bg-[#ff0000] border-[#ff0000] text-[#ffffff]'
                : 'bg-[#ffffff] border-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
            }`}
          >
            <Upload className="w-3 h-3" />
            <span>{analysis ? 'Replace' : 'Upload Audio'}</span>
          </button>

          {analysis && (
            <button
              type="button"
              onClick={onClearTrack}
              title="Remove uploaded track"
              aria-label="Remove uploaded track"
              className="p-1 border border-[#ffffff] bg-[#000000] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Analysis progress bar */}
      {isAnalyzing && (
        <div className="relative overflow-hidden border border-[#ffffff] bg-[#000000] px-2.5 py-2 space-y-2">
          <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.16em]">
            <span className="flex items-center gap-2 text-[#ffffff] min-w-0">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping bg-[#ff0000] opacity-60" />
                <span className="relative inline-flex h-2 w-2 bg-[#ff0000]" />
              </span>
              <span className="truncate">Signal analysis</span>
            </span>
            <span className="text-[#ff0000] tabular-nums">{analysisProgress}%</span>
          </div>
          <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px] h-7 items-end overflow-hidden" aria-hidden="true">
            {Array.from({ length: 24 }, (_, index) => (
              <span
                key={index}
                className="signal-meter-bar block min-w-0 bg-[#ffffff]"
                style={{ height: `${18 + ((index * 17) % 74)}%`, animationDelay: `${(index % 12) * 42}ms` }}
              />
            ))}
          </div>
          <div className="h-1.5 w-full bg-[#1b1b1b] border border-[#ffffff]" role="progressbar" aria-label={analysisStage || 'Track analysis'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={analysisProgress}>
            <div className="h-full bg-[#ff0000] transition-[width] duration-300" style={{ width: `${analysisProgress}%` }} />
          </div>
          <div className="flex items-center justify-between gap-2 font-mono text-[9px] text-[#ffffff]">
            <span className="truncate text-[#ff0000]">{analysisStage || 'Reading signal buffer'}</span>
            {onCancelAnalysis && (
              <button
                type="button"
                onClick={onCancelAnalysis}
                aria-label="Cancel analysis"
                title="Cancel analysis"
                className="shrink-0 px-1.5 py-0.5 border border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] cursor-pointer"
              >
                CANCEL
              </button>
            )}
          </div>
          <div className="signal-scanline pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#ff0000]/10 to-transparent" />
        </div>
      )}

      {trackError && (
        <div role="alert" className="px-2 py-1 bg-[#ff0000] text-[#ffffff] text-[10px] font-medium">
          {trackError}
        </div>
      )}

      {/* Empty upload prompt */}
      {!analysis && !isAnalyzing && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`w-full py-2.5 px-2 border border-dashed text-center cursor-pointer transition-colors ${
            draggingFile
              ? 'border-[#ff0000] bg-[#ff0000] text-[#ffffff]'
              : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]'
          }`}
        >
          <span className="block text-[10px] font-mono font-semibold">
            Drop MP3 / WAV / FLAC / OGG to analyze
          </span>
          <span className="block text-[9px] font-mono text-[#ff0000] mt-0.5">
            BPM · Beat grid · Drops · Key · Loudness
          </span>
        </button>
      )}

      {/* Loaded Track Deck */}
      {analysis && !isAnalyzing && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="flex items-center border border-[#ffffff] shrink-0">
                <button
                  type="button"
                  onClick={onToggleTrackPlay}
                  aria-label={isTrackPlaying ? 'Pause track' : 'Play track'}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono font-semibold cursor-pointer ${
                    isTrackPlaying
                      ? 'bg-[#ff0000] text-[#ffffff]'
                      : 'bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:text-[#ffffff]'
                  }`}
                >
                  {isTrackPlaying ? (
                    <Pause className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3 h-3 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onStopTrack}
                  aria-label="Stop track"
                  className="px-1.5 py-1 border-l border-[#ffffff] bg-[#000000] text-[#ffffff] hover:text-[#ff0000] cursor-pointer"
                >
                  <Square className="w-2.5 h-2.5 fill-current" />
                </button>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[#ffffff] truncate">
                  {analysis.fileName}
                </div>
                <div className="font-mono text-[9px] tabular-nums text-[#ff0000]">
                  {formatDuration(playheadSec)} / {formatDuration(analysis.durationSec)} · B{String(barNum).padStart(2, '0')}:{beatInBar}
                </div>
              </div>
            </div>

            <VintageToggle
              size="xs"
              inlineLabel
              checked={trackSettings.loopEnabled}
              onChange={(next) => onUpdateTrackSettings({ loopEnabled: next })}
              label="LOOP"
              ariaLabel="Toggle track loop"
            />
          </div>

          {/* Interactive Peak Waveform */}
          <TrackWaveform
            analysis={analysis}
            trackPlayer={trackPlayer}
            bpmMultiplier={trackSettings.bpmMultiplier}
            onPlayheadTick={setPlayheadSec}
            onSeek={onSeekTrack}
            compact={compact}
          />

          {/* Compact Readouts + Multiplier + Track Knobs */}
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-2 gap-1 text-[9px] font-mono flex-1 min-w-0">
              <div className="border border-[#ffffff] px-1.5 py-0.5 truncate">
                <span className="text-[#ff0000]">BPM </span>
                <span className="tabular-nums font-semibold">{effectiveBpm}</span>
              </div>
              <div className="border border-[#ffffff] px-1.5 py-0.5 truncate">
                <span className="text-[#ff0000]">KEY </span>
                <span className="font-semibold">{analysis.key}</span>
              </div>
              <div className="border border-[#ffffff] px-1.5 py-0.5 truncate">
                <span className="text-[#ff0000]">PK </span>
                <span className="tabular-nums font-semibold">{analysis.peakDb}dB</span>
              </div>
              <div className="border border-[#ffffff] px-1.5 py-0.5 truncate">
                <span className="text-[#ff0000]">DRP </span>
                <span className="tabular-nums font-semibold">{analysis.drops.length}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <VintageKnob
                label="Gain"
                value={Math.round(trackSettings.gain * 100)}
                min={0}
                max={150}
                step={1}
                defaultValue={100}
                displayValue={`${Math.round(trackSettings.gain * 100)}%`}
                size={40}
                variant="chrome"
                onChange={(v) => onUpdateTrackSettings({ gain: v / 100 })}
              />
              <VintageKnob
                label="React"
                value={trackSettings.sensitivity}
                min={0.4}
                max={2.2}
                step={0.05}
                defaultValue={1}
                displayValue={`${trackSettings.sensitivity.toFixed(1)}×`}
                size={40}
                variant="bakelite"
                onChange={(v) => onUpdateTrackSettings({ sensitivity: v })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <div className="flex items-center border border-[#ffffff]">
              {([0.5, 1, 2] as const).map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => onUpdateTrackSettings({ bpmMultiplier: mult })}
                  className={`px-1.5 py-0.5 cursor-pointer ${
                    trackSettings.bpmMultiplier === mult
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'
                  }`}
                >
                  {mult}×
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onSyncPatchBpm(Math.round(effectiveBpm))}
              className="px-2 py-0.5 border border-[#ff0000] bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              Sync {Math.round(effectiveBpm)} BPM
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
