import React, { useMemo, useRef, useState } from 'react';
import { Pause, Play, Square, Trash2, Upload, X } from 'lucide-react';
import { buildEffectiveBeatGrid, getTempoAtTime, getTrackBeatPosition } from '../audio/beatTimeline';
import { SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { AudioSourceMode, BeatsPerBar, TrackAnalysis, TrackReactiveSettings, StudioPatch } from '../types';
import { formatDuration } from '../utils/exporter';
import { TrackWaveform } from './TrackWaveform';
import { TempoMapEditor } from './TempoMapEditor';
import { VintageKnob, VintageToggle } from './VintageControls';
import { CompositionDeck } from './CompositionDeck';
import type { GeneratedCompositionState } from '../hooks/useGeneratedComposition';
interface TrackDeckProps {
  sourceMode: AudioSourceMode;
  trackPlayer: SyntaxstepTrackPlayer;
  analysis: TrackAnalysis | null;
  trackSettings: TrackReactiveSettings;
  patch: StudioPatch;
  bpmLocked: boolean;
  onUpdateTempoMap: (next: TrackAnalysis['tempoMap']) => void;
  onPatchChange: (updater: (prev: StudioPatch) => StudioPatch) => void;
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
  isTrackPlaying: boolean;
  isCompositionPlaying: boolean;
  compositionPositionSec: number;
  composition: GeneratedCompositionState;
  onSeekComposition: (sec: number) => void;
  isAnalyzing: boolean;
  analysisProgress: number;
  analysisStage: string;
  trackError: string | null;
  compact?: boolean;
  videoMode?: boolean;
  onSourceModeChange: (mode: AudioSourceMode) => void;
  onUploadFile: (file: File) => void;
  onCancelAnalysis?: () => void;
  onToggleTrackPlay: () => void;
  onStopTrack: () => void;
  onClearTrack: () => void;
  onSeekTrack: (sec: number) => void;
  onUpdateTrackSettings: (next: Partial<TrackReactiveSettings>) => void;
  onSyncPatchBpm: (bpm: number) => void;
  onLockBpm: () => void;
}
const SOURCE_MODES: { id: AudioSourceMode; label: string }[] = [
  { id: 'composition', label: 'Compose' },
  { id: 'synth', label: 'Synth' },
  { id: 'track', label: 'Track' },
  { id: 'hybrid', label: 'Hybrid' },
];
export const TrackDeck: React.FC<TrackDeckProps> = ({
  sourceMode,
  trackPlayer,
  analysis,
  trackSettings,
  patch,
  bpmLocked,
  onUpdateTempoMap,
  onPatchChange,
  onVisualChange,
  isTrackPlaying,
  isCompositionPlaying,
  compositionPositionSec,
  composition,
  onSeekComposition,
  isAnalyzing,
  analysisProgress,
  analysisStage,
  trackError,
  compact = false,
  videoMode = false,
  onSourceModeChange,
  onUploadFile,
  onCancelAnalysis,
  onToggleTrackPlay,
  onStopTrack,
  onClearTrack,
  onSeekTrack,
  onUpdateTrackSettings,
  onSyncPatchBpm,
  onLockBpm,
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
    () => (analysis ? buildEffectiveBeatGrid(
      analysis, trackSettings.bpmMultiplier, trackSettings.beatsPerBar,
      trackSettings.tempoMode ?? 'flat', trackSettings.flatBpm, trackSettings.manualFlatTempo
    ) : null),
    [analysis, trackSettings.bpmMultiplier, trackSettings.beatsPerBar, trackSettings.tempoMode, trackSettings.flatBpm, trackSettings.manualFlatTempo]
  );
  const effectiveBpm = timeline?.effectiveBpm ?? 0;
  const pos = timeline ? getTrackBeatPosition(timeline, playheadSec) : null;
  const barNum = pos?.barNumber ?? 1;
  const beatInBar = pos?.beatInBar ?? 1;
  const playheadBpm = pos?.effectiveBpm ?? effectiveBpm;
  const activeTempoIndex = analysis
    ? analysis.tempoMap.reduce((active, point, index) => point.timeSec <= playheadSec ? index : active, 0)
    : 0;
  const lastDynamicSyncRef = useRef<string | null>(null);
  React.useEffect(() => {
    if (!analysis || !isTrackPlaying || (sourceMode !== 'track' && sourceMode !== 'hybrid') || trackSettings.tempoMode !== 'dynamic') {
      lastDynamicSyncRef.current = null;
      return;
    }
    const syncKey = activeTempoIndex + ':' + playheadBpm.toFixed(1);
    if (lastDynamicSyncRef.current !== syncKey) {
      lastDynamicSyncRef.current = syncKey;
      onSyncPatchBpm(playheadBpm);
    }
  }, [analysis, isTrackPlaying, sourceMode, trackSettings.tempoMode, activeTempoIndex, playheadBpm, onSyncPatchBpm]);
  const handleSelectTempoMode = (mode: 'flat' | 'dynamic') => {
    if (!analysis) return;
    onUpdateTrackSettings({ tempoMode: mode, manualFlatTempo: mode === 'flat' });
    const baseBpm = mode === 'dynamic'
      ? getTempoAtTime(analysis.tempoMap, playheadSec, analysis.bpm)
      : trackSettings.flatBpm ?? analysis.tempoMap[0]?.bpm ?? analysis.bpm;
    onSyncPatchBpm(baseBpm * trackSettings.bpmMultiplier);
  };
  const handleFlatBpmChange = (bpm: number) => onUpdateTrackSettings({ flatBpm: bpm, manualFlatTempo: true });
  const frameIndex = analysis
    ? Math.max(0, Math.min(analysis.frameLow.length - 1, Math.floor(playheadSec / analysis.hopSec)))
    : 0;
  const bandLevels = analysis ? [
    { label: 'BASS', value: analysis.frameLow[frameIndex] ?? 0, range: '20–160 Hz' },
    { label: 'MID', value: analysis.frameMid[frameIndex] ?? 0, range: '160 Hz–2.8 kHz' },
    { label: 'HIGH', value: analysis.frameHigh[frameIndex] ?? 0, range: '2.8 kHz+' },
  ] : [];
  const formatBpm = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1);
  const masterControls = (
    <div className="border border-[#ffffff] bg-[#000000] p-1.5 space-y-1.5">
      {analysis && (
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1 font-mono text-[8px] tracking-wider text-[#ff0000]">
            <span>TRACK FREQUENCY RESPONSE</span>
            <span className="text-[#ffffff]">LIVE · RELATIVE</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {bandLevels.map((band) => (
              <div key={band.label} aria-label={band.label + ' frequency activity'} title={`${band.label}: shows how much low, middle or high frequency energy is present at the current moment (${band.range}).`} className="min-w-0">
                <div className="flex items-center justify-between gap-1 font-mono text-[8px] text-[#ffffff]">
                  <span>{band.label}</span><span className="tabular-nums text-[#ff0000]">{Math.round(band.value * 100)}%</span>
                </div>
                <div className="h-2 border border-[#ffffff] bg-[#000000] mt-1 overflow-hidden">
                  <div className="h-full bg-[#ff0000] transition-[width] duration-100" style={{ width: Math.round(Math.max(0, Math.min(1, band.value)) * 100) + '%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="grid grid-cols-4 gap-1 border-t border-[#ffffff] pt-2">
        <VintageKnob label="Master" helpText="Sets the overall output loudness. 100% is unity gain; the shared limiter controls peaks." value={Math.round(patch.masterVolume * 100)} min={0} max={100} step={1} defaultValue={100} displayValue={Math.round(patch.masterVolume * 100) + '%'} size={36} variant="chrome" onChange={(v) => onPatchChange((p) => ({ ...p, masterVolume: v / 100 }))} />
        <VintageKnob label="Density" helpText="Controls how busy or detailed the visual becomes. Higher means more visual elements." value={Math.round(patch.visual.complexity * 100)} min={0} max={100} step={1} defaultValue={65} displayValue={Math.round(patch.visual.complexity * 100) + '%'} size={36} variant="roland" onChange={(v) => onVisualChange({ complexity: v / 100 })} />
        <VintageKnob label="Zoom" helpText="Makes the visual elements appear larger or smaller." value={Math.round(patch.visual.vectorScale * 100)} min={45} max={140} step={1} defaultValue={85} displayValue={Math.round(patch.visual.vectorScale * 100) + '%'} size={36} variant="bakelite" onChange={(v) => onVisualChange({ vectorScale: v / 100 })} />
        <VintageKnob label="Tempo" helpText={sourceMode === 'composition' ? 'Sets the generated composition tempo. Editing it locks this BPM while changing the seed; unlock BPM to let a new seed choose its own tempo.' : 'Sets the synthesizer beat speed. Dynamic track sync follows the uploaded song tempo changes.'} value={patch.bpm} min={40} max={240} step={sourceMode === 'composition' ? 1 : 0.1} defaultValue={128} displayValue={formatBpm(patch.bpm)} size={36} variant="moog" lockedBadge={bpmLocked} onChange={(v) => { if (sourceMode === 'composition') onLockBpm(); onPatchChange((p) => ({ ...p, bpm: v })); }} />
      </div>
    </div>
  );
  return (
    <section
      className={`vintage-rack-section vintage-rack-section--track shrink-0 ${
        compact ? 'border-b border-[#ffffff] p-2 space-y-1.5' : 'border border-[#ffffff] p-4 space-y-4'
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
      <div className="vintage-rack-section__header flex items-center justify-between gap-2">
        <div className={videoMode ? "hidden" : "flex items-center gap-1 min-w-0"} title="Choose the main audio source: Compose plays a complete generated song, Synth plays the live step engine, Track plays an uploaded file, and Hybrid layers the legacy synth with an uploaded file.">
          <span className="font-mono text-[8px] tracking-wider text-[#ff0000]">SOURCE</span>
          <div className="flex items-center border border-[#ffffff]" role="group" aria-label="Audio source">
            {SOURCE_MODES.map((mode) => {
              const selected = sourceMode === mode.id;
              const disabled = (mode.id === 'track' || mode.id === 'hybrid') && !analysis;
              const description = mode.id === 'composition'
                ? 'Play the complete seeded composition: groove, harmony, bass, melody, sections and transitions.'
                : mode.id === 'synth'
                  ? 'Play the editable legacy step sequencer and synthesizer.'
                  : mode.id === 'track'
                    ? 'Play your uploaded song only. Its beats and tempo drive the visual response.'
                    : 'Play the uploaded song and legacy synthesizer together.';
              return (
                <button key={mode.id} type="button" disabled={disabled} aria-pressed={selected}
                  title={description} onClick={() => onSourceModeChange(mode.id)}
                  className={`px-2 py-1 font-mono text-[8px] uppercase transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${selected ? 'bg-[#ffffff] text-[#000000] font-semibold' : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'}`}>
                  {mode.label}
                </button>
              );
            })}
          </div>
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
            title={analysis ? 'Choose a different audio file and rebuild its waveform, beats and tempo map.' : 'Choose an audio file to analyze its waveform, beats, tempo changes and frequency activity.'}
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
      {sourceMode === 'composition' && !videoMode && (
        <CompositionDeck
          status={composition.status} progress={composition.progress} stage={composition.stage}
          error={composition.error} info={composition.info} isPlaying={isCompositionPlaying}
          positionSec={compositionPositionSec} onSeek={onSeekComposition}
        />
      )}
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
      {!analysis && !isAnalyzing && masterControls}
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
                  title={isTrackPlaying ? 'Pause the uploaded song. Play resumes from the same position.' : 'Play the uploaded song from its current position.'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[9px] font-mono font-bold cursor-pointer ${
                    isTrackPlaying
                      ? 'bg-[#ff0000] text-[#ffffff]'
                      : 'bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:text-[#ffffff]'
                  }`}
                >
                  {isTrackPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  <span>{isTrackPlaying ? 'PAUSE' : 'PLAY'}</span>
                </button>
                <button
                  type="button"
                  onClick={onStopTrack}
                  aria-label="Stop track"
                  title="Stop the uploaded song and return its playhead to the beginning."
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border-l border-[#ffffff] bg-[#000000] text-[#ffffff] hover:text-[#ff0000] cursor-pointer font-mono text-[9px] font-bold"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>STOP</span>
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
              onText="REPEAT"
              offText="ONCE"
              title="When ON, the entire uploaded track starts again automatically after it reaches the end. When OFF, playback stops at the end. This is not a short-section loop."
              ariaLabel="Repeat the full uploaded track after it ends"
            />
          </div>
          {/* Interactive Peak Waveform */}
          <TrackWaveform
            analysis={analysis}
            trackPlayer={trackPlayer}
            bpmMultiplier={trackSettings.bpmMultiplier}
            beatsPerBar={trackSettings.beatsPerBar}
            tempoMode={trackSettings.tempoMode ?? 'flat'}
            flatBpm={trackSettings.flatBpm}
            onPlayheadTick={setPlayheadSec}
            onSeek={onSeekTrack}
            compact={compact}
          />
          <TempoMapEditor
            tempoMap={analysis.tempoMap}
            tempoMode={trackSettings.tempoMode ?? 'flat'}
            flatBpm={trackSettings.flatBpm ?? analysis.tempoMap[0]?.bpm ?? (analysis.bpm || 120)}
            hasDetectedTempo={analysis.bpmConfidence >= 55} manualFlatTempo={trackSettings.manualFlatTempo ?? false}
            durationSec={analysis.durationSec}
            playheadSec={playheadSec}
            dynamicSyncActive={isTrackPlaying && sourceMode !== 'synth' && trackSettings.tempoMode === 'dynamic'}
            onTempoMapChange={onUpdateTempoMap}
            onFlatBpmChange={handleFlatBpmChange}
            onSelectMode={handleSelectTempoMode}
          />
          {masterControls}
          {/* Compact Readouts + Multiplier + Track Knobs */}
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-2 gap-1 text-[9px] font-mono flex-1 min-w-0">
              <div className="border border-[#ffffff] px-1.5 py-0.5 truncate">
                <span className="text-[#ff0000]">BPM </span>
                <span className="tabular-nums font-semibold">{playheadBpm > 0 ? formatBpm(playheadBpm) : 'NO BEAT'}</span>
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
                helpText="Changes the volume of the uploaded song before it reaches the master output."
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
                helpText="Controls how strongly the song's beats and frequency changes affect the synthesizer and visuals."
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
            <div className="flex items-center gap-2">
              <div className="flex items-center border border-[#ffffff]">
                {([0.5, 1, 2] as const).map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    title={mult === 0.5 ? 'Use half the detected beat speed.' : mult === 1 ? 'Use the detected beat speed as-is.' : 'Use double the detected beat speed.'}
                    onClick={() => onUpdateTrackSettings({ bpmMultiplier: mult })}
                    className={trackSettings.bpmMultiplier === mult
                      ? "px-1.5 py-0.5 cursor-pointer bg-[#ffffff] text-[#000000] font-semibold"
                      : "px-1.5 py-0.5 cursor-pointer bg-[#000000] text-[#ffffff] hover:text-[#ff0000]"}
                  >
                    {mult}×
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1.5 text-[8px] font-mono text-[#ff0000] whitespace-nowrap">
                <span>BEATS / BAR</span>
                <select
                  aria-label="Beats per bar"
                  title="Sets how many beats make one bar. AUTO lets the analyzer choose; change this when the song uses a different meter."
                  value={trackSettings.beatsPerBar ?? 'auto'}
                  onChange={(event) => {
                    const value = event.target.value;
                    onUpdateTrackSettings({
                      beatsPerBar: value === 'auto' ? undefined : Number(value) as BeatsPerBar,
                    });
                  }}
                  className="bg-[#000000] border border-[#ffffff] text-[#ffffff] px-1.5 py-1 text-[9px] focus:border-[#ff0000]"
                >
                  <option value="auto">AUTO</option>
                  {[2, 3, 4, 5, 6, 7, 8].map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="button"
              onClick={() => onSyncPatchBpm(playheadBpm)}
              title="Copy the BPM at the current playhead position to the synthesizer master tempo once. Dynamic mode does this automatically at every mapped tempo change."
              className="px-2 py-0.5 border border-[#ff0000] bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff] cursor-pointer whitespace-nowrap"
            >
              Sync once · {formatBpm(playheadBpm)} BPM
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
