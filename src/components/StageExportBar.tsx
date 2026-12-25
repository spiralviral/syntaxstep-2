import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Film, Grid3x3, Save, Square, Star } from 'lucide-react';
import {
  AspectRatioId,
  ExportFps,
  ExportSettings,
  ResolutionTier,
  StudioPatch,
  VisualMode,
} from '../types';
import { VISUAL_STYLES, getVisualStyleMeta } from '../visuals/catalog';
import { StyleBrowser } from './StyleBrowser';
import { useFavourites } from './useFavourites';
import { VintageToggle } from './VintageControls';

const VISUAL_MODES: { id: VisualMode; label: string; short: string }[] = [
  { id: 'composite', label: 'Composite', short: 'Comp' },
  { id: 'barcode', label: 'Barcode', short: 'Bar' },
  { id: 'vector', label: 'Vectorscope', short: 'Vec' },
  { id: 'helix', label: 'Helix Field', short: 'Helix' },
  { id: 'automata', label: 'Automata', short: 'CA' },
  { id: 'spectrogram', label: 'Spectrogram', short: 'Spec' },
];

const RESOLUTIONS: { id: ResolutionTier; label: string }[] = [
  { id: '1080p', label: '1080p' },
  { id: '2k', label: '2K' },
  { id: '4k', label: '4K' },
];

const ASPECTS: { id: AspectRatioId; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '4:3', label: '4:3' },
  { id: '1:1', label: '1:1' },
];

const DURATIONS: { sec: number; label: string }[] = [
  { sec: 8, label: '8s' },
  { sec: 15, label: '15s' },
  { sec: 30, label: '30s' },
  { sec: 60, label: '60s' },
  { sec: 0, label: 'Manual' },
];

export interface ExportedVideoInfo {
  url: string;
  blob?: Blob;
  ext: string;
  label: string;
  sizeMb: string;
  fileName: string;
  videoCodec?: string;
  audioCodec?: string | null;
  warnings?: string[];
}

interface StageExportBarProps {
  patch: StudioPatch;
  compact: boolean;
  stageTight?: boolean;
  dimsLabel: string;
  bitrateLabel: string;
  isExportingVideo: boolean;
  exportElapsed: number;
  exportPhase?: 'idle' | 'capturing' | 'rendering';
  exportProgressPct?: number;
  exportError: string | null;
  exportedVideo: ExportedVideoInfo | null;
  outputFolderName?: string | null;
  onSaveExport?: () => Promise<void>;
  trackDurationSec?: number;
  shortsMode?: boolean;
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
  onExportConfigChange: (updates: Partial<ExportSettings>) => void;
  onDisablePointerMod: () => void;
  onToggleExport: () => void;
  onDismissExported: () => void;
}

export const StageExportBar: React.FC<StageExportBarProps> = ({
  patch,
  compact,
  stageTight = false,
  dimsLabel,
  bitrateLabel,
  isExportingVideo,
  exportElapsed,
  exportPhase = 'idle',
  exportProgressPct = 0,
  exportError,
  exportedVideo,
  outputFolderName,
  onSaveExport,
  trackDurationSec,
  shortsMode = false,
  onVisualChange,
  onExportConfigChange,
  onDisablePointerMod,
  onToggleExport,
  onDismissExported,
}) => {
  const [browserOpen, setBrowserOpen] = useState(false);
  const [savingExport, setSavingExport] = useState(false);
  const [advancedShortsSettings, setAdvancedShortsSettings] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [favourites, toggleFavourite] = useFavourites();
  const targetDuration = patch.exportConfig.durationSec;
  const captureProgressPct = targetDuration > 0
    ? Math.min(100, (exportElapsed / targetDuration) * 100)
    : 0;
  const progressPct = exportPhase === 'rendering' ? exportProgressPct : captureProgressPct;
  const indeterminateProgress = exportPhase === 'capturing' && targetDuration <= 0;
  const activeMeta = getVisualStyleMeta(patch.visual.mode);
  const stepStyle = (delta: number) => {
    const idx = VISUAL_STYLES.findIndex((s) => s.id === patch.visual.mode);
    const nextIdx = (idx + delta + VISUAL_STYLES.length) % VISUAL_STYLES.length;
    onVisualChange({ mode: VISUAL_STYLES[nextIdx].id });
  };

  const handleSaveExport = async () => {
    if (!onSaveExport) return;
    setSavingExport(true);
    setSaveError('');
    setSaveStatus('');
    try {
      await onSaveExport();
      setSaveStatus(`SAVED TO ${outputFolderName ?? 'OUTPUT FOLDER'}`);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save MP4.');
    } finally {
      setSavingExport(false);
    }
  };

  return (
    <div className="vintage-export-panel shrink-0 bg-[#000000]">
      {/* Slim Live Video Export Progress Bar */}
      {isExportingVideo && (
        <div className="px-3 py-1.5 border-b border-[#ffffff] bg-[#000000]">
          <div className="flex items-center justify-between gap-3 mb-1 font-mono text-[9px] uppercase tracking-[0.16em]">
            <span className="flex items-center gap-2 text-[#ffffff]">
              <span className="h-1.5 w-1.5 bg-[#ff0000] animate-pulse" />
              {exportPhase === 'rendering' ? 'Render pass · encoding frames' : 'Capture pass · recording live'}
            </span>
            <span className="tabular-nums text-[#ff0000]">
              {exportPhase === 'rendering' || targetDuration > 0
                ? `${Math.round(progressPct)}%`
                : `${exportElapsed.toFixed(1)}s`}
            </span>
          </div>
          <div className="relative h-1.5 overflow-hidden border border-[#ffffff] bg-[#171717]" role="progressbar" aria-label={exportPhase === 'rendering' ? 'Video render progress' : 'Video capture progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminateProgress ? undefined : Math.round(progressPct)}>
            <div
              className={`h-full bg-[#ff0000] transition-[width] duration-150 ${indeterminateProgress ? 'export-indeterminate' : ''}`}
              style={{ width: indeterminateProgress ? '34%' : `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Export Ready Strip */}
      {exportedVideo && (
        <div className="border-b border-[#ff0000] bg-[#000000] text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-1.5">
            <span className="font-mono text-[#ffffff]">
              Ready · {exportedVideo.label} · {exportedVideo.sizeMb} MB
              {exportedVideo.videoCodec
                ? ` · ${exportedVideo.videoCodec} / ${exportedVideo.audioCodec ?? 'no audio'}`
                : ''}
            </span>
            <div className="flex items-center gap-2">
              {outputFolderName && onSaveExport && (
                <button
                  type="button"
                  onClick={() => void handleSaveExport()}
                  disabled={savingExport}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#ff0000] bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff] disabled:opacity-40 font-mono text-[10px] cursor-pointer"
                  title={`Save MP4 to ${outputFolderName}`}
                >
                  {savingExport ? <span className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" /> : <Save className="w-3 h-3" />}
                  <span>Save to folder</span>
                </button>
              )}
              <a
                href={exportedVideo.url}
                download={exportedVideo.fileName}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#ffffff] text-[#000000] font-semibold hover:bg-[#ff0000] hover:text-[#ffffff] transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>.{exportedVideo.ext}</span>
              </a>
              <button
                type="button"
                onClick={onDismissExported}
                className="px-2 py-1 border border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
          {saveError && <div role="alert" className="px-3 py-1 font-mono text-[10px] text-[#ff0000]">SAVE ERROR · {saveError}</div>}
          {saveStatus && <div role="status" className="px-3 py-1 font-mono text-[10px] text-[#ffffff]">{saveStatus}</div>}
          {exportedVideo.warnings && exportedVideo.warnings.length > 0 && (
            <div className="px-3 py-1 bg-[#ff0000] text-[#ffffff] font-mono text-[11px] font-medium">
              {exportedVideo.warnings.join(' · ')}
            </div>
          )}
        </div>
      )}

      {exportError && (
        <div className="px-3 py-1 border-b border-[#ff0000] bg-[#ff0000] text-[11px] font-medium text-[#ffffff]">
          {exportError}
        </div>
      )}

      {/* Row 1: Core Modes + 286-Style Picker + 4 Vintage Bat-Handle Toggle Switches */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#ffffff] ${
          stageTight ? 'px-3 py-1.5' : 'py-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {VISUAL_MODES.map((m) => {
            const active = patch.visual.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onVisualChange({ mode: m.id })}
                aria-pressed={active}
                title={`Use the ${m.label} visual style. This changes how the audio is drawn, not the sound itself.`}
                className={`px-2 py-1 text-[11px] font-mono whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#ffffff] text-[#000000] border-[#ffffff] font-semibold'
                    : 'bg-[#000000] text-[#ffffff] border-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]'
                }`}
              >
                {stageTight ? m.short : m.label}
              </button>
            );
          })}

          <div className="flex items-center ml-1 border border-[#ff0000]">
            <button
              type="button"
              onClick={() => stepStyle(-1)}
              title="Previous style ( [ )"
              aria-label="Previous style"
              className="px-1 py-1 bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setBrowserOpen(true)}
              title="Browse and preview all available visual styles."
              className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-mono font-semibold whitespace-nowrap cursor-pointer border-x border-[#ff0000] max-w-[200px] ${
                !activeMeta.isCore
                  ? 'bg-[#ff0000] text-[#ffffff]'
                  : 'bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff]'
              }`}
            >
              <Grid3x3 className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {!activeMeta.isCore
                  ? `${activeMeta.index} ${activeMeta.label}`
                  : `Styles (${VISUAL_STYLES.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => toggleFavourite(activeMeta.id)}
              aria-pressed={favourites.has(activeMeta.id)}
              aria-label={`Favourite ${activeMeta.label}`}
              title={`Favourite ${activeMeta.label}`}
              className="px-1.5 py-1 border-r border-[#ff0000] bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff] cursor-pointer"
            >
              <Star className="w-3.5 h-3.5" fill={favourites.has(activeMeta.id) ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={() => stepStyle(1)}
              title="Next style ( ] )"
              aria-label="Next style"
              className="px-1 py-1 bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Vintage Panel Toggle Bank */}
        <div className="flex items-center gap-3 shrink-0">
          <VintageToggle
            size="sm"
            checked={patch.visual.inverted}
            onChange={(next) => onVisualChange({ inverted: next })}
            label="POL"
            onText="LIGHT"
            offText="DARK"
            title="Polarity switch (I): toggle Dark / Light"
            ariaLabel="Toggle light or dark polarity"
          />
          <VintageToggle
            size="sm"
            checked={patch.visual.exclusionFlash}
            onChange={(next) => onVisualChange({ exclusionFlash: next })}
            label="FLS"
            onText="FLASH"
            offText="FLS"
            title="Beat polarity flash"
            ariaLabel="Toggle beat polarity flash"
          />
          <VintageToggle
            size="sm"
            checked={patch.exportConfig.showFrameOverlay}
            onChange={(next) => onExportConfigChange({ showFrameOverlay: next })}
            label="DATA"
            onText="DATA"
            offText="DATA"
            title="Toggle frame data telemetry overlay"
            ariaLabel="Toggle frame data overlay"
          />
          <VintageToggle
            size="sm"
            checked={patch.visual.pointerMod}
            onChange={(next) => {
              if (!next) onDisablePointerMod();
              onVisualChange({ pointerMod: next });
            }}
            label="PTR"
            onText="PTR"
            offText="PTR"
            title="Toggle XY pointer modulation"
            ariaLabel="Toggle pointer modulation"
          />
        </div>
      </div>

      {/* Row 2: Resolution / Aspect / FPS / Duration / Export */}
      {!compact && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#ffffff] ${
            stageTight ? 'px-3 py-1.5' : 'py-2.5'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center border border-[#ffffff]">
              {RESOLUTIONS.filter((r) => !shortsMode || r.id === '1080p' || advancedShortsSettings).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onExportConfigChange({ resolution: r.id })}
                  aria-pressed={patch.exportConfig.resolution === r.id}
                  title={r.id === '1080p' ? 'Full HD output. Smaller files and faster rendering.' : r.id === '2k' ? '2K output. More detail and a larger file.' : '4K output. Highest detail and the largest file.'}
                  className={`px-2 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                    patch.exportConfig.resolution === r.id
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
              {shortsMode && (
                <button type="button" aria-label="Advanced resolution" aria-expanded={advancedShortsSettings}
                  onClick={() => setAdvancedShortsSettings((open) => !open)}
                  className="px-2 py-1 text-[10px] font-mono border-l border-[#ffffff] text-[#ff0000] hover:bg-[#ff0000] hover:text-white cursor-pointer">
                  {advancedShortsSettings ? 'LESS' : 'ADV'}
                </button>
              )}
            </div>

            <div className="flex items-center border border-[#ffffff]">
              {shortsMode && <span className="px-2 py-1 text-[11px] font-mono" aria-label="Aspect ratio">9:16</span>}
              {!shortsMode && ASPECTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onExportConfigChange({ aspectRatio: a.id })}
                  aria-pressed={patch.exportConfig.aspectRatio === a.id}
                  title={`Set the exported video's shape to ${a.label}. This changes the canvas frame.`}
                  className={`px-2 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                    patch.exportConfig.aspectRatio === a.id
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>

            <div className="flex items-center border border-[#ffffff]">
              {([60, 30] as ExportFps[]).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onExportConfigChange({ fps })}
                  aria-pressed={patch.exportConfig.fps === fps}
                  title={fps === 60 ? 'Export 60 frames every second for smoother motion and larger files.' : 'Export 30 frames every second for smaller files and faster rendering.'}
                  className={`px-2 py-1 text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                    patch.exportConfig.fps === fps
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'
                  }`}
                >
                  {fps}
                </button>
              ))}
            </div>

            <div className="flex items-center border border-[#ffffff]">
              {shortsMode && <span className="px-2 py-1 text-[11px] font-mono" aria-label="Output duration">15 SEC</span>}
              {!shortsMode && DURATIONS.map((d) => (
                <button
                  key={d.sec}
                  type="button"
                  onClick={() => onExportConfigChange({ durationSec: d.sec })}
                  aria-pressed={patch.exportConfig.durationSec === d.sec}
                  title={d.sec === 0 ? 'Keep recording until you press Stop.' : `Record and export ${d.sec} seconds of animation.`}
                  className={`px-2 py-1 text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                    patch.exportConfig.durationSec === d.sec
                      ? 'bg-[#ffffff] text-[#000000] font-semibold'
                      : 'bg-[#000000] text-[#ffffff] hover:text-[#ff0000]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
              {!shortsMode && trackDurationSec && trackDurationSec > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onExportConfigChange({ durationSec: Math.ceil(trackDurationSec) })
                  }
                  aria-pressed={patch.exportConfig.durationSec === Math.ceil(trackDurationSec)}
                  className={`px-2 py-1 text-[11px] font-mono cursor-pointer transition-colors border-l border-[#ffffff] ${
                    patch.exportConfig.durationSec === Math.ceil(trackDurationSec)
                      ? 'bg-[#ff0000] text-[#ffffff] font-semibold'
                      : 'bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#ffffff]'
                  }`}
                >
                  Trk
                </button>
              )}
            </div>

            <span className="font-mono text-[10px] tabular-nums text-[#ff0000] whitespace-nowrap hidden xl:inline">
              {dimsLabel} · {bitrateLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleExport}
            title={isExportingVideo ? (shortsMode ? 'Cancel this fixed 15-second Shorts export.' : 'Stop recording the preview and render the video file.') : 'Record the animation and render an MP4 using the selected size, frame rate and duration.'}
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
              isExportingVideo
                ? 'bg-[#ff0000] border-[#ff0000] text-[#ffffff] hover:bg-[#000000] hover:text-[#ff0000]'
                : 'bg-[#ffffff] border-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
            }`}
          >
            {isExportingVideo ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>{shortsMode ? 'Cancel' : 'Stop'}</span>
              </>
            ) : (
              <>
                <Film className="w-3 h-3" />
                <span>Export {patch.exportConfig.fps}fps</span>
              </>
            )}
          </button>
        </div>
      )}

      {browserOpen && (
        <StyleBrowser
          activeMode={patch.visual.mode}
          onSelect={(mode) => onVisualChange({ mode })}
          onClose={() => setBrowserOpen(false)}
        />
      )}
    </div>
  );
};
