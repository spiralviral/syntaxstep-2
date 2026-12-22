import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { ExportedVideoInfo } from '../components/StageExportBar';
import { StudioPatch } from '../types';
import {
  LoggedFrame,
  cleanupOpfsTempFiles,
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
}

export function useVideoExporter({
  audioEngine,
  patchRef,
  onStartAudioForExport,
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
  const exportChunksRef = useRef<Blob[]>([]);

  const logRef = useRef<LoggedFrame[]>([]);
  const cancelRef = useRef(false);

  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportElapsed, setExportElapsed] = useState(0);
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
      }
    } else if (!rec) {
      setIsExportingVideo(false);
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
    onStartAudioForExport();

    // Pass 1 records sound and control data only; pictures are rendered afterwards
    const stream = audioEngine.getAudioStream();
    const recorder = new MediaRecorder(new MediaStream(stream?.getAudioTracks() ?? []));
    const chunks: Blob[] = [];
    logRef.current = [];
    cancelRef.current = false;
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = async () => {
      setExportElapsed(0);
      const captured = logRef.current;
      const durationSec = captured.length > 1 ? captured[captured.length - 1].t / 1000 : 0;
      if (durationSec > 0) {
        console.info(`[SYNTAXSTEP] Capture sampled ${captured.length} frames in ${durationSec.toFixed(2)}s (${(captured.length / durationSec).toFixed(1)} samples/s)`);
      }
      try {
        const { file, tempFileName, codec, videoCodec, audioCodec, audioDropped, seconds } = await renderVideo({
          log: captured,
          audio: stream ? new Blob(chunks, { type: recorder.mimeType }) : null,
          width, height, baseWidth: base.width, baseHeight: base.height, fps,
          label: `${label} · ${p.exportConfig.aspectRatio}`,
          keepTempFileName: activeTempFileRef.current ?? undefined,
          onProgress: setExportElapsed,
          cancelled: () => cancelRef.current,
        });
        const warnings: string[] = [];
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
          // Named from the settings used for this render, not whatever is selected at download time
          const { resolution, aspectRatio } = p.exportConfig;
          return {
            url,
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
      exportRecorderRef.current = null;
      setIsExportingVideo(false);
    };
    exportStartTimeRef.current = 0;
    exportLastTickUiRef.current = 0;
    exportLastPushRef.current = 0;
    setExportElapsed(0);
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
      const startNow = performance.now();
      exportStartTimeRef.current = exportLastTickUiRef.current = startNow;
      logRef.current = [];
      exportActiveRef.current = true;
      if (p.exportConfig.durationSec > 0) {
        exportStopTimerRef.current = window.setTimeout(stopVideoExport, p.exportConfig.durationSec * 1000);
      }
    };
    recorder.start(2500);
    exportRecorderRef.current = recorder;
  }, [audioEngine, cleanupVideoStream, onStartAudioForExport, patchRef, stopVideoExport]);

  /** Called by the preview loop while capturing */
  const logFrame = useCallback((now: number, entry: Omit<LoggedFrame, 't'>) => {
    if (!exportActiveRef.current) return;
    const t = now - exportStartTimeRef.current;
    if (t < 0) return;
    const f = entry.frame;
    logRef.current.push({
      ...entry,
      t,
      frame: { ...f, leftTime: f.leftTime.slice(), rightTime: f.rightTime.slice(), spectrum: f.spectrum.slice() },
      track: entry.track ? { ...entry.track } : null,
    });
    if (now - exportLastTickUiRef.current >= 200) {
      exportLastTickUiRef.current = now;
      setExportElapsed(t / 1000);
    }
  }, []);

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
    setExportElapsed,
    exportError,
    exportedVideo,
    startVideoExport,
    logFrame,
    stopVideoExport,
    dismissExported,
  };
}
