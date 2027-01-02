import {
  AudioBufferSource, CanvasSource, Mp4OutputFormat, Output, StreamTarget, StreamTargetChunk,
  canEncodeVideo, getFirstEncodableAudioCodec,
} from 'mediabunny';
import { SyntaxstepVisualEngine, detectDrumHits } from '../visuals/engine';
import type { AudioFrameData } from '../types';
import { ExportVideoCodec, getAvcCodecString, getBitrate } from './exporter';
import { advanceReplayFrameCursor, buildStepEventTimeline, FULL_WAVE_SAMPLES, expandAudioFrame, takeStepEventsThrough, type CompactAudioFrame, type LoggedFrame } from './exportReplay';
import { getAudioAlignmentPlan, getAudioSampleCountForDuration } from './exportAudioAlignment';
import { getExportFrameCount, getExportFrameTimeMs } from './exportTiming';
import { EditorLayerRenderer } from '../editor/renderLayers';
import { drawEditorOverlays } from '../editor/overlayRender';
import {
  captureExportStorageSnapshot,
  createExportDiagnosticContext,
  createExportDiagnosticError,
  recordExportWrite,
} from './exportDiagnostics';

export const MAX_CAPTURE_SECONDS = 600; // 10 min hard safety cap for manual capture
export const MAX_LOGGED_FRAMES = 42_000; // ~93 MB max raw sample buffers at 60 fps

const OPFS_TEMP_PREFIX = 'syntaxstep-export-';

/** Trim or pad decoded recorder audio to the exact frame-derived video duration. */
function alignAudioBufferToDuration(buffer: AudioBuffer, durationSec: number, context: AudioContext): AudioBuffer[] {
  const targetSamples = getAudioSampleCountForDuration(buffer.sampleRate, durationSec);
  const plan = getAudioAlignmentPlan(buffer.length, targetSamples);
  if (plan.trimmedSamples > 0) {
    const trimmed = context.createBuffer(buffer.numberOfChannels, targetSamples, buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      trimmed.copyToChannel(buffer.getChannelData(channel).subarray(0, plan.copySamples), channel);
    }
    return [trimmed];
  }
  if (plan.silenceSamples > 0) return [buffer, context.createBuffer(buffer.numberOfChannels, plan.silenceSamples, buffer.sampleRate)];
  return [buffer];
}

/** Estimate output MP4 byte size from bitrate, duration, and optional 192 kbps audio with container headroom */
export function estimateExportBytes(bitrate: number, durationSec: number, hasAudio: boolean): number {
  const audioBitrate = hasAudio ? 192_000 : 0;
  return Math.ceil(((bitrate + audioBitrate) / 8) * Math.max(0.1, durationSec) * 1.15);
}

/** Remove a single temporary export file from the Origin Private File System */
export async function removeOpfsTempFile(fileName: string): Promise<void> {
  if (!fileName || typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return;
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(fileName);
  } catch {
    // Ignore missing entries or unavailable storage
  }
}

/** Remove leftover temporary export files from OPFS, optionally keeping one active file */
export async function cleanupOpfsTempFiles(keepFileName?: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return;
  try {
    const root = await navigator.storage.getDirectory();
    const iter = (root as unknown as { entries?: () => AsyncIterable<[string, FileSystemHandle]> }).entries?.();
    if (!iter) return;
    const stale: string[] = [];
    for await (const [name, handle] of iter) {
      if (handle.kind === 'file' && name.startsWith(OPFS_TEMP_PREFIX) && name !== keepFileName) {
        stale.push(name);
      }
    }
    for (const name of stale) {
      await root.removeEntry(name).catch(() => {});
    }
  } catch {
    // Ignore storage enumeration errors
  }
}

/** Renders a captured performance one frame at a time to OPFS, avoiding large in-memory blobs */
export async function renderVideo(opts: {
  log: LoggedFrame[];
  audio: Blob | null;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  fps: number;
  durationSec: number;
  label: string;
  initialSeed?: string;
  initialAutomataRule?: 30 | 90 | 110 | 184;
  keepTempFileName?: string;
  onProgress: (seconds: number) => void;
  cancelled: () => boolean;
}): Promise<{
  file: File;
  tempFileName: string;
  codec: string;
  videoCodec: ExportVideoCodec;
  audioCodec: string | null;
  audioDropped: boolean;
  seconds: number;
}> {
  const { log, width, height, baseWidth, baseHeight, fps } = opts;
  const diagnostics = createExportDiagnosticContext({
    width, height, fps, durationSec: opts.durationSec, audioInputBytes: opts.audio?.size ?? 0,
  });
  let tempFileName = '';
  let writable: FileSystemWritableFileStream | null = null;
  let output: Output | null = null;
  let outputStarted = false;
  let finalized = false;
  const readEstimate = () => {
    const storage = typeof navigator === 'undefined' ? undefined : navigator.storage;
    return storage && typeof storage.estimate === 'function'
      ? storage.estimate()
      : Promise.resolve({});
  };

  try {
    if (!log.length) throw new Error('Nothing was captured.');
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) {
      throw new Error('Large video export requires Origin Private File System support. Use current Chrome or Edge.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const avc = getAvcCodecString(width, height, fps);
    let videoCodec: ExportVideoCodec | null = null;
    if (await canEncodeVideo('avc', {
      width, height, frameRate: fps, bitrate: getBitrate(width, height, fps, 'avc'), fullCodecString: avc,
    })) {
      videoCodec = 'avc';
    } else {
      for (const candidate of ['hevc', 'vp9', 'av1'] as const) {
        if (await canEncodeVideo(candidate, {
          width, height, frameRate: fps, bitrate: getBitrate(width, height, fps, candidate),
        })) {
          videoCodec = candidate;
          break;
        }
      }
    }
    if (!videoCodec) throw new Error(`This browser cannot encode ${width}×${height}. Use current Chrome or Edge.`);
    diagnostics.videoCodec = videoCodec;
    const bitrate = getBitrate(width, height, fps, videoCodec);

    await cleanupOpfsTempFiles(opts.keepTempFileName);
    diagnostics.stage = 'storage-preflight';
    const requestedDurationSec = Math.max(0.1, opts.durationSec);
    const total = getExportFrameCount(requestedDurationSec, fps);
    const durationSec = total / fps;
    diagnostics.durationSec = durationSec;
    diagnostics.totalFrames = total;
    diagnostics.estimatedOutputBytes = estimateExportBytes(bitrate, durationSec, Boolean(opts.audio?.size));
    diagnostics.preflightStorage = await captureExportStorageSnapshot(readEstimate);
    const available = diagnostics.preflightStorage?.availableBytes;
    if (typeof available === 'number' && diagnostics.estimatedOutputBytes > available) {
      const needGb = (diagnostics.estimatedOutputBytes / 1024 ** 3).toFixed(2);
      const freeGb = (available / 1024 ** 3).toFixed(2);
      throw new Error(
        `Not enough browser storage for this export (needs ~${needGb} GB, ${freeGb} GB available). Free up space or export a shorter clip.`
      );
    }

    diagnostics.stage = 'opfs-file-creation';
    const root = await navigator.storage.getDirectory();
    tempFileName = `${OPFS_TEMP_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp4`;
    const fileHandle = await root.getFileHandle(tempFileName, { create: true });
    writable = await fileHandle.createWritable();

    diagnostics.stage = 'output-setup';
    const target = new StreamTarget(writable as unknown as WritableStream<StreamTargetChunk>, {
      chunked: true,
    });
    target.onwrite = (writeStart, writeEnd) =>
      recordExportWrite(diagnostics.writeStats, writeStart, writeEnd);
    output = new Output({
      format: new Mp4OutputFormat({ fastStart: false }),
      target,
    });
    const video = new CanvasSource(canvas, {
      codec: videoCodec,
      bitrate,
      fullCodecString: videoCodec === 'avc' ? avc : undefined,
    });
    output.addVideoTrack(video, { frameRate: fps });

    let audioBuffers: AudioBuffer[] = [];
    let audio: AudioBufferSource | null = null;
    let audioCodec: string | null = null;
    let audioDropped = false;
    if (opts.audio?.size) {
      diagnostics.stage = 'audio-codec-selection';
      const codec = await getFirstEncodableAudioCodec(['aac', 'opus']);
      if (codec) {
        diagnostics.stage = 'audio-decoding';
        audioCodec = codec === 'aac' ? 'AAC' : codec === 'opus' ? 'Opus' : codec.toUpperCase();
        diagnostics.audioCodec = audioCodec;
        audio = new AudioBufferSource({ codec, bitrate: 192_000 });
        output.addAudioTrack(audio);
        const decoder = new AudioContext();
        try {
          const decoded = await decoder.decodeAudioData(await opts.audio.arrayBuffer());
          audioBuffers = alignAudioBufferToDuration(decoded, durationSec, decoder);
        } finally {
          if (decoder.state !== 'closed') await decoder.close().catch(() => {});
        }
      } else {
        audioDropped = true;
      }
    }

    diagnostics.stage = 'output-start';
    await output.start();
    outputStarted = true;
    if (audio) {
      diagnostics.stage = 'audio-writing';
      for (const audioBuffer of audioBuffers) await audio.add(audioBuffer);
    }
    audioBuffers.length = 0;

    const initSeed = opts.initialSeed ?? log[0].patch.seed;
    const initRule = opts.initialAutomataRule ?? log[0].patch.visual.automataRule;
    const engine = new SyntaxstepVisualEngine(initSeed, initRule);
    engine.resetLoop(initSeed, initRule);
    const editorLayerRenderer = new EditorLayerRenderer();

    const scratchLeft = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
    const scratchRight = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
    const scratchSpec = new Uint8Array(new ArrayBuffer(256));
    const stepEventTimeline = buildStepEventTimeline(log);
    let stepEventCursor = 0;
    let prevHits: [number, number, number] = [0, 0, 0];
    let sampleCursor = -1;
    diagnostics.stage = 'video-frame-writing';
    for (let i = 0, j = 0; i < total; i++) {
      if (opts.cancelled()) throw new Error('Render cancelled.');
      const t = getExportFrameTimeMs(i, fps);
      const jStart = j;
      const sample = advanceReplayFrameCursor(log, j, t);
      j = sample.nextCursor;
      const e = log[sample.frameIndex];
      let kick = false;
      let snare = false;
      let hat = false;
      for (let k = sampleCursor + 1; k <= j; k++) {
        const res = detectDrumHits(log[k].frame, prevHits);
        prevHits = res.nextPrev;
        if (res.hits.kick) kick = true;
        if (res.hits.snare) snare = true;
        if (res.hits.hat) hat = true;
      }
      sampleCursor = j;

      const dueStepEvents = takeStepEventsThrough(stepEventTimeline, stepEventCursor, t);
      stepEventCursor = dueStepEvents.nextCursor;
      const eventFrameCache = new Map<CompactAudioFrame, AudioFrameData>();
      const pendingStepEvents = dueStepEvents.events.map((event) => {
        let eventFrame = eventFrameCache.get(event.frame);
        if (!eventFrame) {
          eventFrame = expandAudioFrame(
            event.frame,
            new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4)),
            new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4)),
            new Uint8Array(new ArrayBuffer(256))
          );
          eventFrameCache.set(event.frame, eventFrame);
        }
        return { step: event.step, timeMs: event.t, frame: eventFrame };
      });

      const frame = expandAudioFrame(e.frame, scratchLeft, scratchRight, scratchSpec);
      if (j > jStart) {
        for (let k = jStart + 1; k < j; k++) {
          const kf = log[k].frame;
          if (kf.subPulse > frame.subPulse) frame.subPulse = kf.subPulse;
          if (kf.clickPulse > frame.clickPulse) frame.clickPulse = kf.clickPulse;
          if (kf.grainPulse > frame.grainPulse) frame.grainPulse = kf.grainPulse;
          if (kf.bytePulse > frame.bytePulse) frame.bytePulse = kf.bytePulse;
          if (kf.noisePulse > frame.noisePulse) frame.noisePulse = kf.noisePulse;
          if (kf.tonePulse > frame.tonePulse) frame.tonePulse = kf.tonePulse;
        }
      }
      ctx.setTransform(width / baseWidth, 0, 0, height / baseHeight, 0, 0);
      ctx.globalAlpha = 1;
      const renderOptions = {
        showFrameOverlay: e.patch.exportConfig.showFrameOverlay,
        exportLabel: opts.label,
        nowMs: t,
        track: e.track,
        hits: { kick, snare, hat },
        pendingStepEvents,
      };
      if (e.editorVisualLayers?.length) {
        editorLayerRenderer.retainLayers(e.editorVisualLayers.map((layer) => layer.clipId));
        editorLayerRenderer.render(
          ctx, width, height, baseWidth, baseHeight, frame, e.patch, e.step, true, false,
          renderOptions, e.editorVisualLayers
        );
      } else {
        engine.render(ctx, baseWidth, baseHeight, frame, e.patch, e.step, true, false, renderOptions);
      }
      if (e.editorOverlays?.length) drawEditorOverlays(ctx, baseWidth, baseHeight, e.editorOverlays);
      await video.add(i / fps, 1 / fps);
      diagnostics.completedFrames++;
      if (i % 15 === 0) {
        opts.onProgress(i / fps);
        await new Promise((resolve) => setTimeout(resolve));
      }
    }

    diagnostics.stage = 'finalization';
    await output.finalize();
    finalized = true;
    diagnostics.stage = 'file-materialization';
    const file = await fileHandle.getFile();
    const codecNames: Record<string, string> = { avc: 'H.264', hevc: 'HEVC', vp9: 'VP9', av1: 'AV1' };
    return {
      file,
      tempFileName,
      codec: codecNames[videoCodec] ?? videoCodec,
      videoCodec,
      audioCodec,
      audioDropped,
      seconds: total / fps,
    };
  } catch (error) {
    const diagnosticError = await createExportDiagnosticError(error, diagnostics, readEstimate);
    if (output && outputStarted && !finalized) {
      await output.cancel().catch(() => {});
    } else if (writable && !finalized) {
      await writable.abort().catch(() => {});
    }
    if (tempFileName) await removeOpfsTempFile(tempFileName);
    throw diagnosticError;
  }
}
