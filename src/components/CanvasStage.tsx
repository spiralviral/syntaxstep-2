import React, { useEffect, useRef, useState } from 'react';
import { Camera, Maximize2, Minimize2 } from 'lucide-react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { useVideoExporter } from '../hooks/useVideoExporter';
import { AudioFrameData, AudioSourceMode, ExportSettings, StudioPatch } from '../types';
import {
  formatDuration,
  getAspectNumeric,
  getExportDimensions,
  getBitrate,
} from '../utils/exporter';
import { SyntaxstepVisualEngine, detectDrumHits } from '../visuals/engine';
import { StageExportBar } from './StageExportBar';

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
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
  onExportConfigChange: (updates: Partial<ExportSettings>) => void;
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
  onVisualChange,
  onExportConfigChange,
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

  const resetPreviewTimerRef = useRef(false);
  const exporter = useVideoExporter({
    audioEngine,
    patchRef,
    onStartAudioForExport,
    onCaptureStart: (startPatch) => {
      resetPreviewTimerRef.current = true;
      visualEngineRef.current?.resetLoop(startPatch.seed, startPatch.visual.automataRule);
    },
  });

  const [isFullscreen, setIsFullscreen] = useState(false);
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
      const nextWidth = Math.max(160, Math.floor(rect.width));
      const nextHeight = Math.max(160, Math.floor(rect.height));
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
    let lastPreviewDrawNow = 0;
    let previewPrevHits: [number, number, number] = [0, 0, 0];
    let pendingKick = false;
    let pendingSnare = false;
    let pendingHat = false;
    let lastQueuedStep = -1;
    const pendingStepEvents: Array<{ step: number; timeMs: number; frame: AudioFrameData }> = [];
    const lowResCanvas = document.createElement('canvas');
    const lowResCtx = lowResCanvas.getContext('2d', { alpha: false });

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
        const drainedSteps = audioEngine.consumeStepEvents();
        const liveStep = audioEngine.getCurrentStep();
        const trackStep =
          beatState && (sourceModeRef.current === 'track' || liveStep < 0) && tp?.getIsPlaying()
            ? beatState.beatIndex % p.stepCount
            : -1;
        const activeStep = trackStep >= 0 ? trackStep : liveStep >= 0 ? liveStep : stepRef.current;

        exporter.logFrame(now, { frame, step: activeStep, track: trackStep >= 0 ? beatState : null, patch: p });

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
          // Accumulate rising drum hit edges across every 60 Hz sample between 15 fps preview draws
          const det = detectDrumHits(frame, previewPrevHits);
          previewPrevHits = det.nextPrev;
          if (det.hits.kick) pendingKick = true;
          if (det.hits.snare) pendingSnare = true;
          if (det.hits.hat) pendingHat = true;
          // Record every audio-engine step event (survives stalled rAF loops) with its own frame snapshot
          if (trackStep < 0 && drainedSteps.length > 0) {
            const snap: AudioFrameData = { ...frame };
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
                pendingStepEvents.push({ step: st, timeMs: eventTimeMs, frame: snap });
                if (pendingStepEvents.length > 16) pendingStepEvents.shift();
              }
            }
          } else if (activeStep >= 0 && activeStep !== lastQueuedStep) {
            lastQueuedStep = activeStep;
            pendingStepEvents.push({ step: activeStep, timeMs: relNowMs, frame: { ...frame } });
            if (pendingStepEvents.length > 16) pendingStepEvents.shift();
          }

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
              activeStep,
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

  const handleSnapshot = () => {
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

    const a = document.createElement('a');
    a.href = offscreen.toDataURL('image/png');
    a.download = `syntaxstep-${p.id}-${p.seed}-${width}x${height}.png`;
    a.click();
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
      <div
        ref={stageWrapperRef}
        className={`w-full flex items-center justify-center bg-[#000000] relative ${
          fillHeight
            ? 'flex-1 min-h-[240px] border-b border-[#ffffff] p-2'
            : 'border border-[#ffffff] p-3 md:p-5'
        } ${isFullscreen ? 'h-screen border-0' : ''}`}
        style={fillHeight ? undefined : { minHeight: compact ? '260px' : '360px' }}
      >
        <div
          ref={frameRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className={`relative overflow-hidden border cursor-crosshair select-none ${
            inverted ? 'bg-[#ffffff] border-[#000000]' : 'bg-[#000000] border-[#ffffff]'
          }`}
          style={
            fillHeight && !isFullscreen
              ? {
                  aspectRatio: `${aspectNumeric}`,
                  height: '100%',
                  width: 'auto',
                  maxWidth: '100%',
                  maxHeight: '100%',
                }
              : {
                  aspectRatio: `${aspectNumeric}`,
                  height:
                    compact ||
                    patch.exportConfig.aspectRatio === '9:16' ||
                    patch.exportConfig.aspectRatio === '1:1'
                      ? `min(${maxStageHeight}px, 60vh)`
                      : undefined,
                  width:
                    compact ||
                    patch.exportConfig.aspectRatio === '9:16' ||
                    patch.exportConfig.aspectRatio === '1:1'
                      ? 'auto'
                      : '100%',
                  maxWidth: '100%',
                  maxHeight: `${maxStageHeight}px`,
                }
          }
        >
          <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />

          {pointer.inside && (
            <div className="pointer-events-none absolute inset-0">
              <div
                className="absolute top-0 bottom-0 w-px bg-[#ff0000]"
                style={{ left: `${pointer.x * 100}%` }}
              />
              <div
                className="absolute left-0 right-0 h-px bg-[#ff0000]"
                style={{ top: `${pointer.y * 100}%` }}
              />
              <div
                className="absolute font-mono text-[10px] tabular-nums px-1.5 py-0.5 bg-[#ff0000] text-[#ffffff]"
                style={{
                  left: `min(calc(100% - 104px), calc(${pointer.x * 100}% + 8px))`,
                  top: `max(6px, calc(${pointer.y * 100}% - 22px))`,
                }}
              >
                {pointer.x.toFixed(2)}, {pointer.y.toFixed(2)}
              </div>
            </div>
          )}

          {exporter.isExportingVideo && (
            <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#ff0000] text-[#ffffff] px-2.5 py-1 font-mono text-[11px] tabular-nums font-semibold">
              <span>REC</span>
              <span>{formatDuration(exporter.exportElapsed)}</span>
              {targetDuration > 0 && <span>/ {formatDuration(targetDuration)}</span>}
            </div>
          )}

          <div className="absolute bottom-2.5 right-3 flex items-center gap-1">
            <button
              type="button"
              onClick={handleSnapshot}
              title={`Save ${dims.label} PNG snapshot`}
              aria-label={`Save ${dims.label} PNG snapshot`}
              className={`p-1.5 border transition-colors cursor-pointer ${
                inverted
                  ? 'border-[#000000] bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
                  : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
              className={`p-1.5 border transition-colors cursor-pointer ${
                inverted
                  ? 'border-[#000000] bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
                  : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      <StageExportBar
        patch={patch}
        compact={compact}
        stageTight={fillHeight}
        dimsLabel={dims.label}
        bitrateLabel={`${targetMbps} Mbps target`}
        isExportingVideo={exporter.isExportingVideo}
        exportElapsed={exporter.exportElapsed}
        exportError={exporter.exportError}
        exportedVideo={exporter.exportedVideo}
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
