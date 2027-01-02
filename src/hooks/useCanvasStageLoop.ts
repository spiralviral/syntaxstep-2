import { useEffect } from 'react';
import type { SyntaxstepAudioEngine } from '../audio/engine';
import type { ReactiveAudioPlayer } from '../audio/trackPlayer';
import type { AudioFrameData, AudioSourceMode, StudioPatch } from '../types';
import type { EditorTimeline } from '../editor/types';
import { compileEditorTimeline, resolveCompiledEditorFrame, type CompiledEditorTimeline } from '../editor/compiledTimeline';
import { drawEditorOverlays } from '../editor/overlayRender';
import { EditorLayerRenderer } from '../editor/renderLayers';
import { getExportDimensions } from '../utils/exporter';
import { audioEventTimeToExportMs, getExportElapsedMs } from '../utils/exportTiming';
import { SyntaxstepVisualEngine, detectDrumHits } from '../visuals/engine';
import type { useExportJob } from './useExportJob';

type MutableRef<T> = { current: T };
type ExportJobController = ReturnType<typeof useExportJob>;

function sameVisualState(previous: StudioPatch['visual'] | null, next: StudioPatch['visual']): boolean {
  if (!previous) return false;
  const keys = Object.keys(next) as Array<keyof StudioPatch['visual']>;
  return keys.length === Object.keys(previous).length && keys.every((key) => previous[key] === next[key]);
}

export interface UseCanvasStageLoopOptions {
  audioEngine: SyntaxstepAudioEngine;
  canvasRef: MutableRef<HTMLCanvasElement | null>;
  frameRef: MutableRef<HTMLDivElement | null>;
  visualEngineRef: MutableRef<SyntaxstepVisualEngine | null>;
  patchRef: MutableRef<StudioPatch>;
  stepRef: MutableRef<number>;
  playingRef: MutableRef<boolean>;
  trackPlayerRef: MutableRef<ReactiveAudioPlayer | undefined>;
  sourceModeRef: MutableRef<AudioSourceMode>;
  meterFrameCallbackRef: MutableRef<((levels: { rms: number; peak: number }) => void) | undefined>;
  resetPreviewTimerRef: MutableRef<boolean>;
  editorTimelineRef?: MutableRef<EditorTimeline | undefined>;
  exporter: ExportJobController;
}

export function useCanvasStageLoop({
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
  editorTimelineRef,
  exporter,
}: UseCanvasStageLoopOptions): void {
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
    const editorLayerRenderer = new EditorLayerRenderer();
    let cachedEditorTimeline: EditorTimeline | undefined;
    let compiledEditorTimeline: CompiledEditorTimeline | null = null;
    let cachedEditorBasePatch: StudioPatch | null = null;
    let cachedEditorSeed = '';
    let cachedEditorVisual: StudioPatch['visual'] | null = null;
    let cachedEditorPatch: StudioPatch | null = null;
    const snapshotAudioFrame = (source: AudioFrameData): AudioFrameData => ({
      ...source,
      leftTime: source.leftTime.slice(),
      rightTime: source.rightTime.slice(),
      spectrum: source.spectrum.slice(),
    });
    const loop = (now: number) => {
      const basePatch = patchRef.current;
      const tp = trackPlayerRef.current;
      const beatState = tp?.syncReactivePulses(now) ?? null;
      const timeline = editorTimelineRef?.current;
      if (timeline !== cachedEditorTimeline) {
        cachedEditorTimeline = timeline;
        compiledEditorTimeline = timeline ? compileEditorTimeline(timeline) : null;
        cachedEditorBasePatch = null;
        cachedEditorSeed = '';
        cachedEditorVisual = null;
        cachedEditorPatch = null;
      }
      const editorFrame = compiledEditorTimeline
        ? resolveCompiledEditorFrame(basePatch, compiledEditorTimeline, beatState?.currentTime ?? tp?.getCurrentTime?.() ?? 0)
        : null;
      let p = basePatch;
      if (editorFrame) {
        if (cachedEditorBasePatch !== basePatch || cachedEditorSeed !== editorFrame.patch.seed ||
          !sameVisualState(cachedEditorVisual, editorFrame.patch.visual)) {
          cachedEditorBasePatch = basePatch;
          cachedEditorSeed = editorFrame.patch.seed;
          cachedEditorVisual = editorFrame.patch.visual;
          cachedEditorPatch = editorFrame.patch;
        }
        p = cachedEditorPatch ?? editorFrame.patch;
      } else {
        cachedEditorBasePatch = null;
        cachedEditorSeed = '';
        cachedEditorVisual = null;
        cachedEditorPatch = null;
      }
      editorLayerRenderer.retainLayers(editorFrame?.visualLayers.map((layer) => layer.clipId) ?? []);
      const baseDims = getExportDimensions('1080p', p.exportConfig.aspectRatio);
      const edims = getExportDimensions(p.exportConfig.resolution, p.exportConfig.aspectRatio);
      const overlayLabel = `${edims.label} · ${p.exportConfig.aspectRatio}`;
      const reduced = motionQuery.matches;
      if (visualEngineRef.current) {
        const dtMs = lastSampleNow > 0 ? now - lastSampleNow : 1000 / 60;
        lastSampleNow = now;
        const dtScale = Math.max(0.2, Math.min(3.0, dtMs / (1000 / 60)));
        const frame = audioEngine.sampleFrame(dtScale);
        if (now - lastMeterUiUpdate >= 80) {
          lastMeterUiUpdate = now;
          meterFrameCallbackRef.current?.({ rms: frame.rmsLevel, peak: frame.peakLevel });
        }
        const drainedSteps = audioEngine.consumeStepEvents();
        const liveStep = audioEngine.getCurrentStep();
        const trackStep =
          beatState && (sourceModeRef.current === 'track' || sourceModeRef.current === 'composition' || liveStep < 0) && tp?.getIsPlaying()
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
            editorLayerRenderer.reset();
            resetPreviewTimerRef.current = false;
          }
          const relNowMs = getExportElapsedMs(now, exporter.exportStartTimeRef.current);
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
                    ? audioEventTimeToExportMs(ev.time, audioNowSec, relNowMs)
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
            editorVisualLayers: editorFrame?.visualLayers,
            editorOverlays: editorFrame?.overlays,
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
            const renderOptions = {
              showFrameOverlay: p.exportConfig.showFrameOverlay,
              exportLabel: overlayLabel,
              nowMs: relNowMs,
              track: trackStep >= 0 ? beatState : null,
              hits: previewHits,
              pendingStepEvents: flushedEvents,
            };
            if (editorFrame?.visualLayers.length) {
              editorLayerRenderer.retainLayers(editorFrame.visualLayers.map((layer) => layer.clipId));
              editorLayerRenderer.render(lowResCtx, previewW, previewH, baseDims.width, baseDims.height, frame, p, exportVisualStep, true, reduced, renderOptions, editorFrame.visualLayers);
            } else {
              visualEngineRef.current.render(lowResCtx, baseDims.width, baseDims.height, frame, p, exportVisualStep, true, reduced, renderOptions);
            }
            if (editorFrame?.overlays.length) drawEditorOverlays(lowResCtx, baseDims.width, baseDims.height, editorFrame.overlays);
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
          const renderOptions = {
            showFrameOverlay: p.exportConfig.showFrameOverlay,
            exportLabel: overlayLabel,
            nowMs: now,
            track: trackStep >= 0 ? beatState : null,
            pendingStepEvents: normalEvents,
          };
          if (editorFrame?.visualLayers.length) {
            editorLayerRenderer.retainLayers(editorFrame.visualLayers.map((layer) => layer.clipId));
            editorLayerRenderer.render(ctx, canvas.width, canvas.height, baseDims.width, baseDims.height, frame, p, activeStep, playingRef.current, reduced, renderOptions, editorFrame.visualLayers);
          } else {
            visualEngineRef.current.render(ctx, baseDims.width, baseDims.height, frame, p, activeStep, playingRef.current, reduced, renderOptions);
          }
          if (editorFrame?.overlays.length) drawEditorOverlays(ctx, baseDims.width, baseDims.height, editorFrame.overlays);
        }
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
      editorLayerRenderer.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioEngine]);
}
