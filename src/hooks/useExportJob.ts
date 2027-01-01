import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { ExportedVideoInfo } from '../components/StageExportBar';
import { AudioFrameData, StudioPatch, TrackBeatState } from '../types';
import {
  MAX_CAPTURE_SECONDS,
  MAX_LOGGED_FRAMES,
  cleanupOpfsTempFiles,
  removeOpfsTempFile,
  renderVideo,
} from '../utils/renderVideo';
import { getExportDimensions } from '../utils/exporter';
import { getExportDurationSeconds, getExportElapsedMs } from '../utils/exportTiming';
import { ExportDiagnosticError, formatExportDiagnosticError } from '../utils/exportDiagnostics';
import { cloneTrackBeatState, compactAudioFrame, type LoggedFrame } from '../utils/exportReplay';
import type { EditorOverlaySnapshot, EditorVisualLayerSnapshot } from '../editor/types';

export interface UseExportJobArgs {
  audioEngine: SyntaxstepAudioEngine;
  patchRef: MutableRefObject<StudioPatch>;
  onStartAudioForExport: () => void;
  onCaptureStart?: (patch: StudioPatch) => void;
}

export function useExportJob({
  audioEngine,
  patchRef,
  onStartAudioForExport,
  onCaptureStart,
}: UseExportJobArgs) {
  const exportActiveRef = useRef(false);
  const exportStartTimeRef = useRef(0);
  const captureStopTimeRef = useRef(0);
  const captureStopTargetDurationRef = useRef<number | null>(null);
  const exportLastTickUiRef = useRef(0);
  const exportRecorderRef = useRef<MediaRecorder | null>(null);
  const exportStopTimerRef = useRef<number | null>(null);
  const logRef = useRef<LoggedFrame[]>([]);
  const cancelRef = useRef(false);
  const hitCaptureLimitRef = useRef(false);
  const recordingErrorRef = useRef<string | null>(null);
  const initialVisualRef = useRef<{ seed: string; automataRule: 30 | 90 | 110 | 184 } | null>(null);
  const lastLoggedPatchRef = useRef<StudioPatch | null>(null);
  const onCaptureStartRef = useRef(onCaptureStart);
  onCaptureStartRef.current = onCaptureStart;

  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportElapsed, setExportElapsed] = useState(0);
  const [exportPhase, setExportPhase] = useState<'idle' | 'capturing' | 'rendering'>('idle');
  const [exportProgressPct, setExportProgressPct] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedVideo, setExportedVideo] = useState<ExportedVideoInfo | null>(null);
  const exportedUrlRef = useRef<string | null>(null);
  const activeTempFileRef = useRef<string | null>(null);

  useEffect(() => {
    void cleanupOpfsTempFiles();
    return () => {
      if (exportedUrlRef.current) URL.revokeObjectURL(exportedUrlRef.current);
      if (activeTempFileRef.current) {
        void removeOpfsTempFile(activeTempFileRef.current);
        activeTempFileRef.current = null;
      }
    };
  }, []);

  const clearStopTimer = useCallback(() => {
    if (exportStopTimerRef.current !== null) {
      clearTimeout(exportStopTimerRef.current);
      exportStopTimerRef.current = null;
    }
  }, []);

  const stopVideoExport = useCallback(() => {
    clearStopTimer();
    if (exportActiveRef.current) {
      captureStopTimeRef.current = performance.now();
    } else if (exportRecorderRef.current) {
      // Once capture has stopped, this flag cancels the offline render.
      cancelRef.current = true;
    }
    exportActiveRef.current = false;

    const recorder = exportRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch (error) {
        recordingErrorRef.current =
          error instanceof Error ? error.message : 'Could not stop audio capture.';
        exportRecorderRef.current = null;
        setExportError(recordingErrorRef.current);
        setIsExportingVideo(false);
        setExportPhase('idle');
      }
    } else if (!recorder) {
      setIsExportingVideo(false);
      setExportPhase('idle');
    }
  }, [clearStopTimer]);

  const cancelVideoExport = useCallback(() => {
    cancelRef.current = true;
    stopVideoExport();
  }, [stopVideoExport]);

  useEffect(() => {
    return () => {
      // Unmounting must abort both an active capture and any offline render.
      cancelRef.current = true;
      stopVideoExport();
    };
  }, [stopVideoExport]);

  const startVideoExport = useCallback(() => {
    setExportError(null);
    if (exportRecorderRef.current || exportPhase !== 'idle') return;
    if (typeof VideoEncoder === 'undefined' || typeof MediaRecorder === 'undefined') {
      setExportError('Frame-accurate export needs current Chrome or Edge.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
      setExportError('Large video export requires Origin Private File System support. Use current Chrome or Edge.');
      return;
    }

    const patchAtStart = patchRef.current;
    const { width, height, label } = getExportDimensions(
      patchAtStart.exportConfig.resolution,
      patchAtStart.exportConfig.aspectRatio
    );
    const base = getExportDimensions('1080p', patchAtStart.exportConfig.aspectRatio);
    const fps = patchAtStart.exportConfig.fps;

    let stream: MediaStream;
    let recorder: MediaRecorder;
    try {
      stream = audioEngine.getAudioStream()!;
      const audioTracks = stream?.getAudioTracks() ?? [];
      if (audioTracks.length === 0) {
        throw new Error('The audio engine did not provide an audio recording stream.');
      }
      recorder = new MediaRecorder(new MediaStream(audioTracks));
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not start audio capture.');
      return;
    }

    void cleanupOpfsTempFiles(activeTempFileRef.current ?? undefined);
    const chunks: Blob[] = [];
    logRef.current = [];
    lastLoggedPatchRef.current = null;
    hitCaptureLimitRef.current = false;
    recordingErrorRef.current = null;
    cancelRef.current = false;
    exportActiveRef.current = false;
    exportStartTimeRef.current = 0;
    captureStopTimeRef.current = 0;
    captureStopTargetDurationRef.current = null;
    exportLastTickUiRef.current = 0;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    recorder.onerror = (event) => {
      const error = (event as Event & { error?: DOMException }).error;
      recordingErrorRef.current = error?.message || 'The browser reported an audio recording error.';
      if (exportActiveRef.current) captureStopTimeRef.current = performance.now();
      exportActiveRef.current = false;
      clearStopTimer();
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        setExportError(recordingErrorRef.current);
        exportRecorderRef.current = null;
        setIsExportingVideo(false);
        setExportPhase('idle');
      }
    };

    recorder.onstart = () => {
      if (cancelRef.current) {
        try {
          recorder.stop();
        } catch {
          exportRecorderRef.current = null;
          setIsExportingVideo(false);
          setExportPhase('idle');
        }
        return;
      }

      const startPatch = patchRef.current;
      initialVisualRef.current = {
        seed: startPatch.seed,
        automataRule: startPatch.visual.automataRule,
      };
      try {
        onStartAudioForExport();
        onCaptureStartRef.current?.(startPatch);
      } catch (error) {
        recordingErrorRef.current =
          error instanceof Error ? error.message : 'Could not initialise export playback.';
        stopVideoExport();
        return;
      }

      const startNow = performance.now();
      exportStartTimeRef.current = startNow;
      exportLastTickUiRef.current = startNow;
      logRef.current = [];
      lastLoggedPatchRef.current = null;
      exportActiveRef.current = true;
      const limitSec =
        startPatch.exportConfig.durationSec > 0
          ? Math.min(startPatch.exportConfig.durationSec, MAX_CAPTURE_SECONDS)
          : MAX_CAPTURE_SECONDS;
      exportStopTimerRef.current = window.setTimeout(() => {
        if (
          startPatch.exportConfig.durationSec <= 0 ||
          startPatch.exportConfig.durationSec > MAX_CAPTURE_SECONDS
        ) {
          hitCaptureLimitRef.current = true;
        } else {
          // Use the selected duration, not timer callback jitter, for exact frame count.
          captureStopTargetDurationRef.current = limitSec;
        }
        stopVideoExport();
      }, limitSec * 1000);
    };

    recorder.onstop = async () => {
      clearStopTimer();
      const captured = logRef.current;
      const stopAt = captureStopTimeRef.current || performance.now();
      const captureDurationSec = captureStopTargetDurationRef.current ?? (
        exportStartTimeRef.current > 0
          ? getExportDurationSeconds(exportStartTimeRef.current, stopAt)
          : 0
      );

      try {
        if (cancelRef.current) return;
        if (recordingErrorRef.current) throw new Error(recordingErrorRef.current);
        if (captured.length === 0 || captureDurationSec <= 0) {
          throw new Error('No video frames were captured. Start playback and try again.');
        }

        setExportElapsed(0);
        setExportPhase('rendering');
        setExportProgressPct(0);
        const { file, tempFileName, codec, videoCodec, audioCodec, audioDropped, seconds } =
          await renderVideo({
            log: captured,
            audio: new Blob(chunks, { type: recorder.mimeType }),
            width,
            height,
            baseWidth: base.width,
            baseHeight: base.height,
            fps,
            durationSec: captureDurationSec,
            label: `${label} · ${patchAtStart.exportConfig.aspectRatio}`,
            initialSeed: initialVisualRef.current?.seed,
            initialAutomataRule: initialVisualRef.current?.automataRule,
            keepTempFileName: activeTempFileRef.current ?? undefined,
            onProgress: (renderedSeconds) => {
              setExportElapsed(renderedSeconds);
              setExportProgressPct(
                Math.min(100, (renderedSeconds / Math.max(0.1, captureDurationSec)) * 100)
              );
            },
            cancelled: () => cancelRef.current,
          });

        const warnings: string[] = [];
        if (hitCaptureLimitRef.current) {
          warnings.push(
            `Manual capture reached the ${Math.round(MAX_CAPTURE_SECONDS / 60)}-minute memory cap and stopped automatically.`
          );
        }
        if (videoCodec !== 'avc') {
          warnings.push(`Encoded as ${codec} instead of H.264 — some apps may not play it.`);
        }
        if (audioDropped) warnings.push('Audio dropped — no AAC or Opus encoder available.');

        const previousTemp = activeTempFileRef.current;
        activeTempFileRef.current = tempFileName;
        if (previousTemp && previousTemp !== tempFileName) {
          void removeOpfsTempFile(previousTemp);
        }

        const url = URL.createObjectURL(file);
        const previousUrl = exportedUrlRef.current;
        exportedUrlRef.current = url;
        if (previousUrl && previousUrl !== url) URL.revokeObjectURL(previousUrl);
        const mbps = seconds > 0 ? (file.size * 8) / seconds / 1_000_000 : 0;
        const { resolution, aspectRatio } = patchAtStart.exportConfig;
        setExportedVideo({
          url,
          blob: file,
          ext: 'mp4',
          label: `${label} · ${fps}fps · ${seconds.toFixed(1)}s · ${mbps.toFixed(1)} Mbps`,
          sizeMb: (file.size / (1024 * 1024)).toFixed(1),
          fileName: `syntaxstep-${patchAtStart.id}-${patchAtStart.seed}-${aspectRatio.replace(':', 'x')}-${resolution}-${fps}fps.mp4`,
          videoCodec: codec,
          audioCodec,
          warnings,
        });
      } catch (error) {
        if (!cancelRef.current) {
          setExportError(error instanceof ExportDiagnosticError
            ? formatExportDiagnosticError(error)
            : error instanceof Error ? error.message : 'Render failed.');
        }
      } finally {
        logRef.current = [];
        lastLoggedPatchRef.current = null;
        initialVisualRef.current = null;
        exportRecorderRef.current = null;
        exportActiveRef.current = false;
        captureStopTargetDurationRef.current = null;
        setIsExportingVideo(false);
        setExportPhase('idle');
      }
    };

    exportRecorderRef.current = recorder;
    setExportElapsed(0);
    setExportProgressPct(0);
    setExportPhase('capturing');
    setIsExportingVideo(true);
    try {
      recorder.start(2500);
    } catch (error) {
      exportRecorderRef.current = null;
      setIsExportingVideo(false);
      setExportPhase('idle');
      setExportError(error instanceof Error ? error.message : 'The browser refused to start audio capture.');
    }
  }, [
    audioEngine,
    clearStopTimer,
    onStartAudioForExport,
    patchRef,
    stopVideoExport,
    exportPhase,
  ]);

  /** Called by the preview loop while capturing. */
  const logFrame = useCallback((
    now: number,
    entry: {
      frame: AudioFrameData;
      step: number;
      track: TrackBeatState | null;
      patch: StudioPatch;
      stepEvents?: Array<{ step: number; timeMs: number }>;
      editorVisualLayers?: EditorVisualLayerSnapshot[];
      editorOverlays?: EditorOverlaySnapshot[];
    }
  ) => {
    if (!exportActiveRef.current) return;
    const elapsedMs = getExportElapsedMs(now, exportStartTimeRef.current);
    if (elapsedMs < 0) return;
    if (logRef.current.length >= MAX_LOGGED_FRAMES || elapsedMs >= MAX_CAPTURE_SECONDS * 1000) {
      hitCaptureLimitRef.current = true;
      stopVideoExport();
      return;
    }

    const patchSnapshot = lastLoggedPatchRef.current === entry.patch
      ? lastLoggedPatchRef.current
      : entry.patch;
    lastLoggedPatchRef.current = patchSnapshot;
    const compactFrame = compactAudioFrame(entry.frame);
    const stepEvents = entry.stepEvents
      ?.filter((event) => Number.isInteger(event.step) && event.step >= 0 && Number.isFinite(event.timeMs))
      .map((event) => ({
        step: event.step,
        t: Math.min(elapsedMs, Math.max(0, event.timeMs)),
      }));
    logRef.current.push({
      t: elapsedMs,
      frame: compactFrame,
      step: entry.step,
      track: entry.track ? cloneTrackBeatState(entry.track) : null,
      patch: patchSnapshot,
      ...(stepEvents && stepEvents.length > 0 ? { stepEvents } : {}),
      ...(entry.editorVisualLayers?.length ? { editorVisualLayers: entry.editorVisualLayers.map((layer) => ({ ...layer })) } : {}),
      ...(entry.editorOverlays?.length ? { editorOverlays: entry.editorOverlays.map((overlay) => ({ ...overlay })) } : {}),
    });

    if (now - exportLastTickUiRef.current >= 200) {
      exportLastTickUiRef.current = now;
      setExportElapsed(elapsedMs / 1000);
    }
  }, [stopVideoExport]);

  const dismissExported = useCallback(() => {
    const url = exportedUrlRef.current;
    exportedUrlRef.current = null;
    if (url) URL.revokeObjectURL(url);
    setExportedVideo(null);
    if (activeTempFileRef.current) {
      void removeOpfsTempFile(activeTempFileRef.current);
      activeTempFileRef.current = null;
    }
  }, []);

  return {
    exportActiveRef,
    exportStartTimeRef,
    isExportingVideo,
    exportElapsed,
    exportPhase,
    exportProgressPct,
    exportError,
    exportedVideo,
    startVideoExport,
    logFrame,
    stopVideoExport,
    cancelVideoExport,
    dismissExported,
  };
}
