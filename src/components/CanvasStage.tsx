import React, { useEffect, useRef, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { useExportJob } from '../hooks/useExportJob';
import { useCanvasStageLoop } from '../hooks/useCanvasStageLoop';
import { AudioSourceMode, ExportSettings, StudioPatch } from '../types';
import {
  getAspectNumeric,
  getExportDimensions,
  getBitrate,
} from '../utils/exporter';
import { SyntaxstepVisualEngine } from '../visuals/engine';
import { StageExportBar } from './StageExportBar';
import { StageViewport } from './StageViewport';
import { VintageIndicator, VintageMeter } from './vintage';
interface CanvasStageProps {
  audioEngine: SyntaxstepAudioEngine;
  trackPlayer?: SyntaxstepTrackPlayer;
  sourceMode?: AudioSourceMode;
  trackDurationSec?: number;
  patch: StudioPatch;
  currentStep: number;
  isPlaying: boolean;
  compact?: boolean;
  fillHeight?: boolean;
  onStartAudioForExport: () => void;
  onSaveFile: (blob: Blob, fileName: string) => Promise<'folder' | 'downloads'>;
  outputFolderName?: string | null;
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
  onExportConfigChange: (updates: Partial<ExportSettings>) => void;
  onMeterFrame?: (levels: { rms: number; peak: number }) => void;
  meterRms?: number;
  meterPeak?: number;
  stageLayout?: {
    height: number | null;
    scale: number;
    onHeightChange: (next: number) => void;
    onHeightReset: () => void;
    onScaleChange: (next: number) => void;
    onScaleReset: () => void;
  };
}
export const CanvasStage: React.FC<CanvasStageProps> = ({
  audioEngine,
  trackPlayer,
  sourceMode = 'synth',
  trackDurationSec,
  patch,
  currentStep,
  isPlaying,
  compact = false,
  fillHeight = false,
  onStartAudioForExport,
  onSaveFile,
  outputFolderName,
  onVisualChange,
  onExportConfigChange,
  onMeterFrame,
  meterRms = 0,
  meterPeak = 0,
  stageLayout,
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualEngineRef = useRef<SyntaxstepVisualEngine | null>(null);
  const patchRef = useRef(patch);
  const stepRef = useRef(currentStep);
  const playingRef = useRef(isPlaying);
  const trackPlayerRef = useRef(trackPlayer);
  const sourceModeRef = useRef(sourceMode);
  patchRef.current = patch;
  stepRef.current = currentStep;
  playingRef.current = isPlaying;
  trackPlayerRef.current = trackPlayer;
  sourceModeRef.current = sourceMode;
  const meterFrameCallbackRef = useRef(onMeterFrame);
  meterFrameCallbackRef.current = onMeterFrame;
  const resetPreviewTimerRef = useRef(false);
  const exporter = useExportJob({
    audioEngine,
    patchRef,
    onStartAudioForExport,
    onCaptureStart: (startPatch) => {
      resetPreviewTimerRef.current = true;
      visualEngineRef.current?.resetLoop(startPatch.seed, startPatch.visual.automataRule);
    },
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [snapshotStatus, setSnapshotStatus] = useState('');
  const [pointer, setPointer] = useState<{ x: number; y: number; inside: boolean }>({
    x: 0.5,
    y: 0.5,
    inside: false,
  });
  const dims = getExportDimensions(
    patch.exportConfig.resolution,
    patch.exportConfig.aspectRatio
  );
  const aspectNumeric = getAspectNumeric(patch.exportConfig.aspectRatio);
  const targetMbps = (getBitrate(dims.width, dims.height, patch.exportConfig.fps, 'avc') / 1_000_000).toFixed(1);
    useCanvasStageLoop({
    audioEngine,
    canvasRef,
    frameRef,
    visualEngineRef,
    patchRef,
    stepRef,
    playingRef,
    trackPlayerRef,
    sourceModeRef,
    meterFrameCallbackRef,
    resetPreviewTimerRef,
    exporter,
  });
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);
  const handleSnapshot = async () => {
    const p = patchRef.current;
    const { width, height, label } = getExportDimensions(
      p.exportConfig.resolution,
      p.exportConfig.aspectRatio
    );
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const octx = offscreen.getContext('2d', { alpha: false });
    if (!octx) return;
    const baseDims = getExportDimensions('1080p', p.exportConfig.aspectRatio);
    const engine = visualEngineRef.current ?? new SyntaxstepVisualEngine(p.seed, p.visual.automataRule);
    const frame = audioEngine.sampleFrame(0);
    const activeStep = audioEngine.getCurrentStep();
    octx.setTransform(width / baseDims.width, 0, 0, height / baseDims.height, 0, 0);
    engine.render(
      octx,
      baseDims.width,
      baseDims.height,
      frame,
      p,
      activeStep >= 0 ? activeStep : stepRef.current,
      playingRef.current,
      false,
      {
        showFrameOverlay: p.exportConfig.showFrameOverlay,
        exportLabel: `${label} · ${p.exportConfig.aspectRatio}`,
        freezeTime: true,
      }
    );
    const fileName = `syntaxstep-${p.id}-${p.seed}-${width}x${height}.png`;
    const blob = await new Promise<Blob | null>((resolve) => offscreen.toBlob(resolve, 'image/png'));
    if (!blob) {
      setSnapshotStatus('PNG SNAPSHOT FAILED');
      return;
    }
    try {
      const destination = await onSaveFile(blob, fileName);
      setSnapshotStatus(destination === 'folder' ? `SAVED TO ${outputFolderName ?? 'FOLDER'}` : 'SENT TO DOWNLOADS');
    } catch (error) {
      setSnapshotStatus(error instanceof Error ? error.message : 'PNG SAVE FAILED');
    }
    window.setTimeout(() => setSnapshotStatus(''), 3200);
  };
  const handleSaveExport = async () => {
    const exported = exporter.exportedVideo;
    if (!exported) return;
    let blob: Blob;
    if (exported.blob instanceof Blob) {
      blob = exported.blob;
    } else {
      const response = await fetch(exported.url);
      if (!response.ok) throw new Error('Could not read the rendered MP4.');
      blob = await response.blob();
    }
    await onSaveFile(blob, exported.fileName);
  };
  const handleToggleFullscreen = async () => {
    const el = stageWrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) await el.requestFullscreen?.();
    else await document.exitFullscreen?.();
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setPointer({ x, y, inside: true });
    if (patch.visual.pointerMod) audioEngine.setPointerMod(true, x, y);
  };
  const handlePointerLeave = () => {
    setPointer((prev) => ({ ...prev, inside: false }));
    audioEngine.setPointerMod(false, 0.5, 0.5);
  };
  const inverted = patch.visual.inverted;
  const maxStageHeight = compact ? 300 : isFullscreen ? window.innerHeight - 24 : 540;
  const targetDuration = patch.exportConfig.durationSec;
  return (
    <div className={`flex flex-col w-full ${fillHeight ? 'flex-1 min-h-0' : ''}`}>
      {fillHeight && (
        <div className="shrink-0 flex items-center justify-between gap-3 px-3 py-1.5 border-b border-[#ffffff] bg-[#000000]">
          <span className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#ff0000]">MASTER OUTPUT</span>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[8px] tracking-wider text-white">VU</span>
              <VintageMeter value={meterRms} peak={meterPeak} type="vu" label="OUT" width={88} height={24} showReadout={false} />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[8px] tracking-wider text-white">SIG</span>
              <VintageMeter value={meterRms} peak={meterPeak} type="led" label="SIGNAL" width={14} height={24} showReadout={false} />
            </div>
            <VintageIndicator color="red" state={meterPeak > 0.96 ? 'on' : 'off'} label="PEAK" size="sm" />
          </div>
        </div>
      )}
      <StageViewport
        stageWrapperRef={stageWrapperRef}
        frameRef={frameRef}
        canvasRef={canvasRef}
        fillHeight={fillHeight}
        compact={compact}
        isFullscreen={isFullscreen}
        inverted={inverted}
        aspectNumeric={aspectNumeric}
        aspectRatio={patch.exportConfig.aspectRatio}
        maxStageHeight={maxStageHeight}
        customHeight={stageLayout?.height}
        frameScale={stageLayout?.scale}
        pointer={pointer}
        isExportingVideo={exporter.isExportingVideo}
        exportElapsed={exporter.exportElapsed}
        targetDuration={targetDuration}
        dimsLabel={dims.label}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onSnapshot={handleSnapshot}
        snapshotStatus={snapshotStatus}
        onToggleFullscreen={handleToggleFullscreen}
        onHeightChange={stageLayout?.onHeightChange}
        onHeightReset={stageLayout?.onHeightReset}
        onFrameScaleChange={stageLayout?.onScaleChange}
        onFrameScaleReset={stageLayout?.onScaleReset}
      />
      <StageExportBar
        patch={patch}
        compact={compact}
        stageTight={fillHeight}
        dimsLabel={dims.label}
        bitrateLabel={`${targetMbps} Mbps target`}
        isExportingVideo={exporter.isExportingVideo}
        exportElapsed={exporter.exportElapsed}
        exportPhase={exporter.exportPhase}
        exportProgressPct={exporter.exportProgressPct}
        exportError={exporter.exportError}
        exportedVideo={exporter.exportedVideo}
        outputFolderName={outputFolderName}
        onSaveExport={handleSaveExport}
        trackDurationSec={trackDurationSec}
        onVisualChange={onVisualChange}
        onExportConfigChange={onExportConfigChange}
        onDisablePointerMod={() => audioEngine.setPointerMod(false, 0.5, 0.5)}
        onToggleExport={
          exporter.isExportingVideo ? exporter.stopVideoExport : exporter.startVideoExport
        }
        onDismissExported={exporter.dismissExported}
      />
    </div>
  );
};
