import React, { useEffect, useRef, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { useExportJob } from '../hooks/useExportJob';
import { AudioFrameData, AudioSourceMode, ExportSettings, StudioPatch } from '../types';
import {
  getAspectNumeric,
  getExportDimensions,
  getBitrate,
} from '../utils/exporter';
import { SyntaxstepVisualEngine, detectDrumHits } from '../visuals/engine';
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
  // Main preview & single-pass export animation loop
  useEffect(() => {
    if (!visualEngineRef.current) {
      visualEngineRef.current = new SyntaxstepVisualEngine(
        patchRef.current.seed,
        patchRef.current.visual.automataRule
      );
    }
    const canvas = canvasRef.current;
    const frameEl = frameRef.current;
    if (!canvas || !frameEl) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    let width = 800;
    let height = 450;
    let resizeRafId = 0;
    const resize = () => {
      const rect = frameEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextWidth = Math.max(96, Math.floor(rect.width));
      const nextHeight = Math.max(96, Math.floor(rect.height));
      const backingW = Math.floor(nextWidth * dpr);
      const backingH = Math.floor(nextHeight * dpr);
      width = nextWidth;
      height = nextHeight;
      if (canvas.width !== backingW || canvas.height !== backingH) {
        canvas.width = backingW;
        canvas.height = backingH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(() => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        resize();
      });
    });
    ro.observe(frameEl);
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let lastSampleNow = 0;
    let lastMeterUiUpdate = 0;
    let lastPreviewDrawNow = 0;
    let previewPrevHits: [number, number, number] = [0, 0, 0];
    let pendingKick = false;
    let pendingSnare = false;
    let pendingHat = false;
    let lastQueuedStep = -1;
    const pendingStepEvents: Array<{ step: number; timeMs: number; frame: AudioFrameData }> = [];
    const lowResCanvas = document.createElement('canvas');
    const lowResCtx = lowResCanvas.getContext('2d', { alpha: false });
    const snapshotAudioFrame = (source: AudioFrameData): AudioFrameData => ({
      ...source,
      leftTime: source.leftTime.slice(),
      rightTime: source.rightTime.slice(),
      spectrum: source.spectrum.slice(),
    });
    const loop = (now: number) => {
      const p = patchRef.current;
      const tp = trackPlayerRef.current;
      const baseDims = getExportDimensions('1080p', p.exportConfig.aspectRatio);
      const edims = getExportDimensions(p.exportConfig.resolution, p.exportConfig.aspectRatio);
      const overlayLabel = `${edims.label} · ${p.exportConfig.aspectRatio}`;
      const reduced = motionQuery.matches;
      if (visualEngineRef.current) {
        const dtMs = lastSampleNow > 0 ? now - lastSampleNow : 1000 / 60;
        lastSampleNow = now;
        const dtScale = Math.max(0.2, Math.min(3.0, dtMs / (1000 / 60)));
        const beatState = tp?.syncReactivePulses(now) ?? null;
        const frame = audioEngine.sampleFrame(dtScale);
        if (now - lastMeterUiUpdate >= 80) {
          lastMeterUiUpdate = now;
          meterFrameCallbackRef.current?.({ rms: frame.rmsLevel, peak: frame.peakLevel });
        }
        const drainedSteps = audioEngine.consumeStepEvents();
        const liveStep = audioEngine.getCurrentStep();
        const trackStep =
          beatState && (sourceModeRef.current === 'track' || liveStep < 0) && tp?.getIsPlaying()
            ? beatState.beatIndex % p.stepCount
            : -1;
        const activeStep = trackStep >= 0 ? trackStep : liveStep >= 0 ? liveStep : stepRef.current;
        if (exporter.exportActiveRef.current) {
          if (resetPreviewTimerRef.current) {
            lastPreviewDrawNow = 0;
            previewPrevHits = [0, 0, 0];
            pendingKick = false;
            pendingSnare = false;
            pendingHat = false;
            lastQueuedStep = -1;
            pendingStepEvents.length = 0;
            resetPreviewTimerRef.current = false;
          }
          const relNowMs = Math.max(0, now - exporter.exportStartTimeRef.current);
          const exportStepEvents: Array<{ step: number; timeMs: number }> = [];
          // Accumulate rising drum hit edges across every 60 Hz sample between 15 fps preview draws
          const det = detectDrumHits(frame, previewPrevHits);
          previewPrevHits = det.nextPrev;
          if (det.hits.kick) pendingKick = true;
          if (det.hits.snare) pendingSnare = true;
          if (det.hits.hat) pendingHat = true;
          // Capture every scheduled synth transition, including several drained in one delayed animation callback.
          if (trackStep < 0 && drainedSteps.length > 0) {
            const snap = snapshotAudioFrame(frame);
            const audioNowSec = audioEngine.getAudioTime();
            for (let i = 0; i < drainedSteps.length; i++) {
              const ev = drainedSteps[i];
              const st = ev.step;
              if (st >= 0 && st !== lastQueuedStep) {
                lastQueuedStep = st;
                const eventTimeMs =
                  ev.time > 0 && audioNowSec > 0
                    ? Math.max(0, relNowMs - Math.max(0, audioNowSec - ev.time) * 1000)
                    : relNowMs;
                exportStepEvents.push({ step: st, timeMs: eventTimeMs });
                pendingStepEvents.push({ step: st, timeMs: eventTimeMs, frame: snap });
                if (pendingStepEvents.length > 10_000) pendingStepEvents.shift();
              }
            }
          } else if (trackStep >= 0 && activeStep >= 0 && activeStep !== lastQueuedStep) {
            lastQueuedStep = activeStep;
            const event = { step: activeStep, timeMs: relNowMs };
            exportStepEvents.push(event);
            pendingStepEvents.push({ ...event, frame: snapshotAudioFrame(frame) });
            if (pendingStepEvents.length > 10_000) pendingStepEvents.shift();
          }
          // Synth steps enter the capture log only when the audio scheduler actually drains them.
          // This avoids advancing the exported visual step at t=0 before the synth's scheduled start.
          const exportVisualStep = trackStep >= 0 ? activeStep : lastQueuedStep;
          exporter.logFrame(now, {
            frame,
            step: exportVisualStep,
            track: trackStep >= 0 ? beatState : null,
            patch: p,
            stepEvents: exportStepEvents,
          });
          // Low-resolution live preview capped at 15 fps keeps performance visible while keeping audio sampling near 60 Hz
          if (lowResCtx && now - lastPreviewDrawNow >= 1000 / 15) {
            lastPreviewDrawNow = now;
            const previewHits = { kick: pendingKick, snare: pendingSnare, hat: pendingHat };
            pendingKick = false;
            pendingSnare = false;
            pendingHat = false;
            const flushedEvents = pendingStepEvents.length > 0 ? pendingStepEvents.splice(0, pendingStepEvents.length) : undefined;
            const previewW = Math.max(160, Math.min(480, Math.round(width * 0.5)));
            const previewH = Math.max(90, Math.round((previewW * baseDims.height) / baseDims.width));
            if (lowResCanvas.width !== previewW || lowResCanvas.height !== previewH) {
              lowResCanvas.width = previewW;
              lowResCanvas.height = previewH;
            }
            lowResCtx.setTransform(previewW / baseDims.width, 0, 0, previewH / baseDims.height, 0, 0);
            lowResCtx.globalAlpha = 1;
            lowResCtx.lineCap = 'butt';
            lowResCtx.lineJoin = 'miter';
            lowResCtx.textAlign = 'start';
            lowResCtx.textBaseline = 'alphabetic';
            visualEngineRef.current.render(
              lowResCtx,
              baseDims.width,
              baseDims.height,
              frame,
              p,
              exportVisualStep,
              true,
              reduced,
              {
                showFrameOverlay: p.exportConfig.showFrameOverlay,
                exportLabel: overlayLabel,
                nowMs: relNowMs,
                track: trackStep >= 0 ? beatState : null,
                hits: previewHits,
                pendingStepEvents: flushedEvents,
              }
            );
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = 1;
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(lowResCanvas, 0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
          }
        } else {
          lastPreviewDrawNow = 0;
          previewPrevHits = [0, 0, 0];
          pendingKick = false;
          pendingSnare = false;
          pendingHat = false;
          lastQueuedStep = -1;
          pendingStepEvents.length = 0;
          const audioNowSec = audioEngine.getAudioTime();
          const normalEvents =
            trackStep < 0 && drainedSteps.length > 0
              ? drainedSteps.map((ev) => ({
                  step: ev.step,
                  timeMs:
                    ev.time > 0 && audioNowSec > 0
                      ? Math.max(0, now - Math.max(0, audioNowSec - ev.time) * 1000)
                      : now,
                  frame,
                }))
              : undefined;
          ctx.setTransform(
            canvas.width / baseDims.width,
            0,
            0,
            canvas.height / baseDims.height,
            0,
            0
          );
          ctx.globalAlpha = 1;
          ctx.lineCap = 'butt';
          ctx.lineJoin = 'miter';
          ctx.textAlign = 'start';
          ctx.textBaseline = 'alphabetic';
          visualEngineRef.current.render(
            ctx,
            baseDims.width,
            baseDims.height,
            frame,
            p,
            activeStep,
            playingRef.current,
            reduced,
            {
              showFrameOverlay: p.exportConfig.showFrameOverlay,
              exportLabel: overlayLabel,
              nowMs: now,
              track: trackStep >= 0 ? beatState : null,
              pendingStepEvents: normalEvents,
            }
          );
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioEngine]);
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
