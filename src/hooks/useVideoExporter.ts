import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { ExportedVideoInfo } from '../components/StageExportBar';
import { AudioFrameData, StudioPatch, TrackBeatState } from '../types';
import {
  LoggedFrame,
  MAX_CAPTURE_SECONDS,
  MAX_LOGGED_FRAMES,
  cleanupOpfsTempFiles,
  compactAudioFrame,
  removeOpfsTempFile,
  renderVideo,
} from '../utils/renderVideo';
import {
  getExportDimensions,
} from '../utils/exporter';

export interface CaptureTrack extends MediaStreamTrack {
  requestFrame?: () => void;
}

export interface ExportDimsState {
  width: number;
  height: number;
  label: string;
  fps: number;
  blitEvery: number;
}

export interface UseVideoExporterArgs {
  audioEngine: SyntaxstepAudioEngine;
  patchRef: MutableRefObject<StudioPatch>;
  onStartAudioForExport: () => void;
  onCaptureStart?: (patch: StudioPatch) => void;
}

export function useVideoExporter({
  audioEngine,
  patchRef,
  onStartAudioForExport,
  onCaptureStart,
}: UseVideoExporterArgs) {
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const exportVideoStreamRef = useRef<MediaStream | null>(null);
  const exportTrackRef = useRef<CaptureTrack | null>(null);
  const exportActiveRef = useRef(false);
  const exportDimsRef = useRef<ExportDimsState>({
    width: 1920,
    height: 1080,
    label: '1920×1080',
    fps: 60,
    blitEvery: 1,
  });
  const exportStartTimeRef = useRef(0);
  const exportLastTickUiRef = useRef(0);
  const exportLastPushRef = useRef(0);
  const exportFrameCounterRef = useRef(0);
  const exportRecorderRef = useRef<MediaRecorder | null>(null);
  const exportStopTimerRef = useRef<number | null>(null);

  const logRef = useRef<LoggedFrame[]>([]);
  const cancelRef = useRef(false);
  const hitCaptureLimitRef = useRef(false);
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
    exportedUrlRef.current = exportedVideo?.url ?? null;
  }, [exportedVideo]);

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

  const cleanupVideoStream = useCallback(() => {
    const vs = exportVideoStreamRef.current;
    if (vs) {
      for (const track of vs.getTracks()) track.stop();
      exportVideoStreamRef.current = null;
    }
    exportTrackRef.current = null;
  }, []);

  const stopVideoExport = useCallback(() => {
    if (exportStopTimerRef.current !== null) {
      clearTimeout(exportStopTimerRef.current);
      exportStopTimerRef.current = null;
    }
    const rec = exportRecorderRef.current;
    if (!exportActiveRef.current && rec) cancelRef.current = true;
    exportActiveRef.current = false;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupVideoStream();
        setIsExportingVideo(false);
        setExportPhase('idle');
      }
    } else if (!rec) {
      setIsExportingVideo(false);
      setExportPhase('idle');
    }
  }, [cleanupVideoStream]);

  useEffect(() => {
    return () => stopVideoExport();
  }, [stopVideoExport]);

  const startVideoExport = useCallback(() => {
    setExportError(null);
    if (typeof VideoEncoder === 'undefined' || typeof MediaRecorder === 'undefined') {
      setExportError('Frame-accurate export needs current Chrome or Edge.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
      setExportError('Large video export requires Origin Private File System support. Use current Chrome or Edge.');
      return;
    }
    void cleanupOpfsTempFiles(activeTempFileRef.current ?? undefined);
    const p = patchRef.current;
    const { width, height, label } = getExportDimensions(p.exportConfig.resolution, p.exportConfig.aspectRatio);
    const base = getExportDimensions('1080p', p.exportConfig.aspectRatio);
    const fps = p.exportConfig.fps;

    // Pass 1 starts the recorder first; audio & capture clock begin together in onstart
    const stream = audioEngine.getAudioStream();
    const recorder = new MediaRecorder(new MediaStream(stream?.getAudioTracks() ?? []));
    const chunks: Blob[] = [];
    logRef.current = [];
    lastLoggedPatchRef.current = null;
    hitCaptureLimitRef.current = false;
    cancelRef.current = false;
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = async () => {
      setExportElapsed(0);
      setExportPhase('rendering');
      setExportProgressPct(0);
      const captured = logRef.current;
      const initVis = initialVisualRef.current;
      const durationSec = captured.length > 1 ? captured[captured.length - 1].t / 1000 : 0;
      if (durationSec > 0) {
        console.info(`[SYNTAXSTEP] Capture sampled ${captured.length} compact frames in ${durationSec.toFixed(2)}s (${(captured.length / durationSec).toFixed(1)} samples/s)`);
      }
      try {
        const { file, tempFileName, codec, videoCodec, audioCodec, audioDropped, seconds } = await renderVideo({
          log: captured,
          audio: stream ? new Blob(chunks, { type: recorder.mimeType }) : null,
          width, height, baseWidth: base.width, baseHeight: base.height, fps,
          label: `${label} · ${p.exportConfig.aspectRatio}`,
          initialSeed: initVis?.seed,
          initialAutomataRule: initVis?.automataRule,
          keepTempFileName: activeTempFileRef.current ?? undefined,
          onProgress: (seconds) => {
            setExportElapsed(seconds);
            setExportProgressPct(Math.min(100, (seconds / Math.max(0.1, durationSec)) * 100));
          },
          cancelled: () => cancelRef.current,
        });
        const warnings: string[] = [];
        if (hitCaptureLimitRef.current) {
          warnings.push(`Manual capture reached the ${Math.round(MAX_CAPTURE_SECONDS / 60)}-minute memory cap and stopped automatically.`);
        }
        if (videoCodec !== 'avc') {
          warnings.push(`Encoded as ${codec} instead of H.264 — some apps may not play it.`);
        }
        if (audioDropped) {
          warnings.push('Audio dropped — no AAC or Opus encoder available.');
        }
        const prevTemp = activeTempFileRef.current;
        activeTempFileRef.current = tempFileName;
        if (prevTemp && prevTemp !== tempFileName) {
          void removeOpfsTempFile(prevTemp);
        }
        const url = URL.createObjectURL(file);
        setExportedVideo((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          const mbps = (file.size * 8) / seconds / 1_000_000;
          const { resolution, aspectRatio } = p.exportConfig;
          return {
            url,
            blob: file,
            ext: 'mp4',
            label: `${label} · ${fps}fps · ${seconds.toFixed(1)}s · ${mbps.toFixed(1)} Mbps`,
            sizeMb: (file.size / (1024 * 1024)).toFixed(1),
            fileName: `syntaxstep-${p.id}-${p.seed}-${aspectRatio.replace(':', 'x')}-${resolution}-${fps}fps.mp4`,
            videoCodec: codec,
            audioCodec,
            warnings,
          };
        });
      } catch (err) {
        setExportError(err instanceof Error ? err.message : 'Render failed.');
      }
      logRef.current = [];
      lastLoggedPatchRef.current = null;
      initialVisualRef.current = null;
      exportRecorderRef.current = null;
      setIsExportingVideo(false);
      setExportPhase('idle');
    };
    exportStartTimeRef.current = 0;
    exportLastTickUiRef.current = 0;
    exportLastPushRef.current = 0;
    setExportElapsed(0);
    setExportProgressPct(0);
    setExportPhase('capturing');
    setIsExportingVideo(true);
    exportActiveRef.current = false;
    recorder.onstart = () => {
      if (cancelRef.current) {
        try {
          recorder.stop();
        } catch {
          cleanupVideoStream();
          setIsExportingVideo(false);
        }
        return;
      }
      const startPatch = patchRef.current;
      initialVisualRef.current = {
        seed: startPatch.seed,
        automataRule: startPatch.visual.automataRule,
      };
      onStartAudioForExport();
      onCaptureStartRef.current?.(startPatch);
      const startNow = performance.now();
      exportStartTimeRef.current = exportLastTickUiRef.current = startNow;
      logRef.current = [];
      lastLoggedPatchRef.current = null;
      exportActiveRef.current = true;
      const limitSec =
        startPatch.exportConfig.durationSec > 0
          ? Math.min(startPatch.exportConfig.durationSec, MAX_CAPTURE_SECONDS)
          : MAX_CAPTURE_SECONDS;
      exportStopTimerRef.current = window.setTimeout(() => {
        if (startPatch.exportConfig.durationSec <= 0 || startPatch.exportConfig.durationSec > MAX_CAPTURE_SECONDS) {
          hitCaptureLimitRef.current = true;
        }
        stopVideoExport();
      }, limitSec * 1000);
    };
    recorder.start(2500);
    exportRecorderRef.current = recorder;
  }, [audioEngine, cleanupVideoStream, onStartAudioForExport, patchRef, stopVideoExport]);

  /** Called by the preview loop while capturing */
  const logFrame = useCallback((now: number, entry: { frame: AudioFrameData; step: number; track: TrackBeatState | null; patch: StudioPatch }) => {
    if (!exportActiveRef.current) return;
    const t = now - exportStartTimeRef.current;
    if (t < 0) return;
    if (logRef.current.length >= MAX_LOGGED_FRAMES || t >= MAX_CAPTURE_SECONDS * 1000) {
      hitCaptureLimitRef.current = true;
      stopVideoExport();
      return;
    }
    const patchObj = lastLoggedPatchRef.current === entry.patch ? lastLoggedPatchRef.current : entry.patch;
    lastLoggedPatchRef.current = patchObj;
    logRef.current.push({
      t,
      frame: compactAudioFrame(entry.frame),
      step: entry.step,
      track: entry.track ? { ...entry.track } : null,
      patch: patchObj,
    });
    if (now - exportLastTickUiRef.current >= 200) {
      exportLastTickUiRef.current = now;
      setExportElapsed(t / 1000);
    }
  }, [stopVideoExport]);

  const dismissExported = useCallback(() => {
    setExportedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    if (activeTempFileRef.current) {
      void removeOpfsTempFile(activeTempFileRef.current);
      activeTempFileRef.current = null;
    }
  }, []);

  return {
    exportCanvasRef,
    exportCtxRef,
    exportTrackRef,
    exportActiveRef,
    exportDimsRef,
    exportStartTimeRef,
    exportLastTickUiRef,
    exportLastPushRef,
    exportFrameCounterRef,
    isExportingVideo,
    exportElapsed,
    exportPhase,
    exportProgressPct,
    setExportElapsed,
    exportError,
    exportedVideo,
    startVideoExport,
    logFrame,
    stopVideoExport,
    dismissExported,
  };
}
