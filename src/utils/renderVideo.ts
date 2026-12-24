import {
  AudioBufferSource, CanvasSource, Mp4OutputFormat, Output, StreamTarget, StreamTargetChunk,
  canEncodeVideo, getFirstEncodableAudioCodec,
} from 'mediabunny';
import { SyntaxstepVisualEngine, detectDrumHits } from '../visuals/engine';
import { AudioFrameData, StudioPatch, TrackBeatState } from '../types';
import { ExportVideoCodec, getAvcCodecString, getBitrate } from './exporter';
import {
  captureExportStorageSnapshot,
  createExportDiagnosticContext,
  createExportDiagnosticError,
  recordExportWrite,
} from './exportDiagnostics';

export const CAPTURE_WAVE_SAMPLES = 512;
export const FULL_WAVE_SAMPLES = 1024;
export const MAX_CAPTURE_SECONDS = 600; // 10 min hard safety cap for manual capture
export const MAX_LOGGED_FRAMES = 42_000; // ~93 MB max raw sample buffers at 60 fps

export interface CompactAudioFrame {
  leftQ: Int16Array;
  rightQ: Int16Array;
  spectrum: Uint8Array;
  peakLevel: number;
  rmsLevel: number;
  subEnergy: number;
  midEnergy: number;
  highEnergy: number;
  spectralCentroid: number;
  spectralFlatness: number;
  zeroCrossingRate: number;
  phaseCorrelation: number;
  clickPulse: number;
  tonePulse: number;
  noisePulse: number;
  subPulse: number;
  grainPulse: number;
  bytePulse: number;
  lastRatio: number;
}

export interface LoggedStepEvent {
  t: number; // ms since capture began
  step: number;
}

export interface LoggedFrame {
  t: number; // ms since capture began
  frame: CompactAudioFrame;
  step: number;
  track: TrackBeatState | null;
  patch: StudioPatch;
  stepEvents?: LoggedStepEvent[];
}

export interface ReplayStepEvent extends LoggedStepEvent {
  frame: CompactAudioFrame;
}

/** Flatten captured step transitions while retaining their source audio snapshots. */
export function buildStepEventTimeline(log: readonly LoggedFrame[]): ReplayStepEvent[] {
  const events: ReplayStepEvent[] = [];
  for (const entry of log) {
    for (const event of entry.stepEvents ?? []) {
      if (!Number.isFinite(event.t) || !Number.isInteger(event.step) || event.step < 0) continue;
      events.push({ t: Math.max(0, event.t), step: event.step, frame: entry.frame });
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

/** Return each event due at or before a render timestamp, advancing a stable cursor. */
export function takeStepEventsThrough(
  timeline: readonly ReplayStepEvent[],
  cursor: number,
  timeMs: number
): { events: ReplayStepEvent[]; nextCursor: number } {
  const start = Math.max(0, Math.min(timeline.length, Math.floor(cursor)));
  let nextCursor = start;
  while (nextCursor < timeline.length && timeline[nextCursor].t <= timeMs + 0.001) {
    nextCursor++;
  }
  return { events: timeline.slice(start, nextCursor), nextCursor };
}

/** Audio sample count required for an exact MP4 video duration. */
export function getAudioSampleCountForDuration(sampleRate: number, durationSec: number): number {
  if (!Number.isFinite(sampleRate) || !Number.isFinite(durationSec) ||
      sampleRate <= 0 || durationSec <= 0) return 0;
  return Math.max(0, Math.floor(sampleRate * durationSec));
}

function quantizeWave(src: Float32Array): Int16Array {
  const out = new Int16Array(CAPTURE_WAVE_SAMPLES);
  const ratio = src.length / CAPTURE_WAVE_SAMPLES;
  for (let i = 0; i < CAPTURE_WAVE_SAMPLES; i++) {
    const v = src[Math.min(src.length - 1, Math.floor(i * ratio))];
    const clamped = v < -1 ? -1 : v > 1 ? 1 : v;
    out[i] = Math.round(clamped * 32767);
  }
  return out;
}

function dequantizeWave(src: Int16Array, target: Float32Array<ArrayBuffer>): void {
  const n = src.length;
  const maxSrc = n - 1;
  const scale = 1 / 32767;
  for (let i = 0; i < target.length; i++) {
    const pos = (i / (target.length - 1)) * maxSrc;
    const i0 = Math.floor(pos);
    const i1 = i0 < maxSrc ? i0 + 1 : maxSrc;
    const frac = pos - i0;
    const s0 = src[i0] * scale;
    const s1 = src[i1] * scale;
    target[i] = s0 + (s1 - s0) * frac;
  }
}

/** Pack an AudioFrameData into a compact quantized snapshot (~2.3 KB vs ~8.45 KB) */
export function compactAudioFrame(f: AudioFrameData): CompactAudioFrame {
  return {
    leftQ: quantizeWave(f.leftTime),
    rightQ: quantizeWave(f.rightTime),
    spectrum: f.spectrum.slice(),
    peakLevel: f.peakLevel,
    rmsLevel: f.rmsLevel,
    subEnergy: f.subEnergy,
    midEnergy: f.midEnergy,
    highEnergy: f.highEnergy,
    spectralCentroid: f.spectralCentroid,
    spectralFlatness: f.spectralFlatness,
    zeroCrossingRate: f.zeroCrossingRate,
    phaseCorrelation: f.phaseCorrelation,
    clickPulse: f.clickPulse,
    tonePulse: f.tonePulse,
    noisePulse: f.noisePulse,
    subPulse: f.subPulse,
    grainPulse: f.grainPulse,
    bytePulse: f.bytePulse,
    lastRatio: f.lastRatio,
  };
}

/** Expand a compact frame into reusable Float32/Uint8 scratch buffers for rendering */
export function expandAudioFrame(
  c: CompactAudioFrame,
  leftBuf: Float32Array<ArrayBuffer>,
  rightBuf: Float32Array<ArrayBuffer>,
  specBuf: Uint8Array<ArrayBuffer>
): AudioFrameData {
  dequantizeWave(c.leftQ, leftBuf);
  dequantizeWave(c.rightQ, rightBuf);
  specBuf.set(c.spectrum.subarray(0, specBuf.length));
  return {
    leftTime: leftBuf,
    rightTime: rightBuf,
    spectrum: specBuf,
    peakLevel: c.peakLevel,
    rmsLevel: c.rmsLevel,
    subEnergy: c.subEnergy,
    midEnergy: c.midEnergy,
    highEnergy: c.highEnergy,
    spectralCentroid: c.spectralCentroid,
    spectralFlatness: c.spectralFlatness,
    zeroCrossingRate: c.zeroCrossingRate,
    phaseCorrelation: c.phaseCorrelation,
    clickPulse: c.clickPulse,
    tonePulse: c.tonePulse,
    noisePulse: c.noisePulse,
    subPulse: c.subPulse,
    grainPulse: c.grainPulse,
    bytePulse: c.bytePulse,
    lastRatio: c.lastRatio,
  };
}

const OPFS_TEMP_PREFIX = 'syntaxstep-export-';

/** Pad a short recorder buffer with silence without copying the full decoded audio. */
function padAudioBufferToDuration(
  buffer: AudioBuffer,
  durationSec: number,
  context: AudioContext
): AudioBuffer[] {
  const missingSamples = getAudioSampleCountForDuration(buffer.sampleRate, durationSec) - buffer.length;
  if (missingSamples <= 0) return [buffer];
  return [
    buffer,
    context.createBuffer(buffer.numberOfChannels, missingSamples, buffer.sampleRate),
  ];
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
    if (await canEncodeVideo('avc', { width, height, frameRate: fps, bitrate: getBitrate(width, height, fps, 'avc'), fullCodecString: avc })) {
      videoCodec = 'avc';
    } else {
      for (const candidate of ['hevc', 'vp9', 'av1'] as const) {
        if (await canEncodeVideo(candidate, { width, height, frameRate: fps, bitrate: getBitrate(width, height, fps, candidate) })) {
          videoCodec = candidate;
          break;
        }
      }
    }
    if (!videoCodec) throw new Error(`This browser cannot encode ${width}×${height}. Use current Chrome or Edge.`);
    diagnostics.videoCodec = videoCodec;
    const bitrate = getBitrate(width, height, fps, videoCodec);

    diagnostics.stage = 'storage-preflight';
    await cleanupOpfsTempFiles(opts.keepTempFileName);

    const requestedDurationSec = Math.max(0.1, opts.durationSec);
    const total = Math.max(1, Math.round(requestedDurationSec * fps));
    const durationSec = total / fps;
    diagnostics.durationSec = durationSec;
    diagnostics.totalFrames = total;
    diagnostics.estimatedOutputBytes = estimateExportBytes(bitrate, durationSec, Boolean(opts.audio?.size));
    const readEstimate = () =>
      typeof navigator.storage.estimate === 'function' ? navigator.storage.estimate() : Promise.resolve({});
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
    target.onwrite = (start, end) => recordExportWrite(diagnostics.writeStats, start, end);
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
            audioBuffers = padAudioBufferToDuration(decoded, durationSec, decoder);
          } finally {
            if (decoder.state !== 'closed') {
              await decoder.close().catch(() => {});
            }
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

      // Deterministic start matching the exact reset performed on recorder.onstart
      const initSeed = opts.initialSeed ?? log[0].patch.seed;
      const initRule = opts.initialAutomataRule ?? log[0].patch.visual.automataRule;
      const engine = new SyntaxstepVisualEngine(initSeed, initRule);
      engine.resetLoop(initSeed, initRule);

      const scratchLeft = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
      const scratchRight = new Float32Array(new ArrayBuffer(FULL_WAVE_SAMPLES * 4));
      const scratchSpec = new Uint8Array(new ArrayBuffer(256));

      const stepEventTimeline = buildStepEventTimeline(log);
      let stepEventCursor = 0;
      let prevHits: [number, number, number] = [0, 0, 0];
      let sampleCursor = -1;
      diagnostics.stage = 'video-frame-writing';
      for (let i = 0, j = 0; i < total; i++) {
        if (opts.cancelled()) {
          throw new Error('Render cancelled.');
        }
        const t = (i * 1000) / fps;
        const jStart = j;
        while (j < log.length - 1 && log[j + 1].t <= t) j++;
        const e = log[j];
        // Detect rising edges across every logged sample since the previous video frame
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

        // Replay every captured synthesizer transition at the first output frame at/after its timestamp.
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
        // Keep peak-hold only for continuous level fields across coalesced samples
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
        engine.render(ctx, baseWidth, baseHeight, frame, e.patch, e.step, true, false, {
          showFrameOverlay: e.patch.exportConfig.showFrameOverlay,
          exportLabel: opts.label,
          nowMs: t,
          track: e.track,
          hits: { kick, snare, hat },
          pendingStepEvents,
        });
        await video.add(i / fps, 1 / fps);
        diagnostics.completedFrames++;
        if (i % 15 === 0) {
          opts.onProgress(i / fps);
          await new Promise((r) => setTimeout(r));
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
  } catch (err) {
    const diagnosticError = await createExportDiagnosticError(err, diagnostics, readEstimate);
    // Snapshot first: output cancellation and OPFS deletion can reduce reported usage.
    if (output && outputStarted && !finalized) {
      await output.cancel().catch(() => {});
    } else if (writable && !finalized) {
      await writable.abort().catch(() => {});
    }
    if (tempFileName) await removeOpfsTempFile(tempFileName);
    throw diagnosticError;
  }
}
