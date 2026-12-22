import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output,
  canEncodeVideo, getFirstEncodableAudioCodec,
} from 'mediabunny';
import { SyntaxstepVisualEngine, detectDrumHits } from '../visuals/engine';
import { AudioFrameData, StudioPatch, TrackBeatState } from '../types';
import { ExportVideoCodec, getAvcCodecString, getBitrate } from './exporter';

export interface LoggedFrame {
  t: number; // ms since capture began
  frame: AudioFrameData;
  step: number;
  track: TrackBeatState | null;
  patch: StudioPatch;
}

/** Renders a captured performance one frame at a time, so no frame is ever dropped */
export async function renderVideo(opts: {
  log: LoggedFrame[];
  audio: Blob | null;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  fps: number;
  label: string;
  onProgress: (seconds: number) => void;
  cancelled: () => boolean;
}): Promise<{
  blob: Blob;
  codec: string;
  videoCodec: ExportVideoCodec;
  audioCodec: string | null;
  audioDropped: boolean;
  seconds: number;
}> {
  const { log, width, height, baseWidth, baseHeight, fps } = opts;
  if (!log.length) throw new Error('Nothing was captured.');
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
  const bitrate = getBitrate(width, height, fps, videoCodec);

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const video = new CanvasSource(canvas, {
    codec: videoCodec,
    bitrate,
    fullCodecString: videoCodec === 'avc' ? avc : undefined,
  });
  output.addVideoTrack(video, { frameRate: fps });

  let buffer: AudioBuffer | null = null;
  let audio: AudioBufferSource | null = null;
  let audioCodec: string | null = null;
  let audioDropped = false;
  if (opts.audio?.size) {
    const decoder = new AudioContext();
    buffer = await decoder.decodeAudioData(await opts.audio.arrayBuffer());
    await decoder.close();
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus']);
    if (codec) {
      audioCodec = codec === 'aac' ? 'AAC' : codec === 'opus' ? 'Opus' : codec.toUpperCase();
      audio = new AudioBufferSource({ codec, bitrate: 192_000 });
      output.addAudioTrack(audio);
    } else {
      audioDropped = true;
    }
  }
  await output.start();
  if (audio && buffer) await audio.add(buffer);

  const engine = new SyntaxstepVisualEngine(log[0].patch.seed, log[0].patch.visual.automataRule);
  const total = Math.max(1, Math.round((log[log.length - 1].t / 1000) * fps));
  let prevHits: [number, number, number] = [0, 0, 0];
  let sampleCursor = -1;
  for (let i = 0, j = 0; i < total; i++) {
    if (opts.cancelled()) {
      await output.cancel();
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
    // Keep peak-hold only for continuous level fields
    let frame = e.frame;
    if (j > jStart) {
      let subPulse = frame.subPulse;
      let clickPulse = frame.clickPulse;
      let grainPulse = frame.grainPulse;
      let bytePulse = frame.bytePulse;
      let noisePulse = frame.noisePulse;
      let tonePulse = frame.tonePulse;
      for (let k = jStart + 1; k < j; k++) {
        const kf = log[k].frame;
        if (kf.subPulse > subPulse) subPulse = kf.subPulse;
        if (kf.clickPulse > clickPulse) clickPulse = kf.clickPulse;
        if (kf.grainPulse > grainPulse) grainPulse = kf.grainPulse;
        if (kf.bytePulse > bytePulse) bytePulse = kf.bytePulse;
        if (kf.noisePulse > noisePulse) noisePulse = kf.noisePulse;
        if (kf.tonePulse > tonePulse) tonePulse = kf.tonePulse;
      }
      if (
        subPulse !== frame.subPulse ||
        clickPulse !== frame.clickPulse ||
        grainPulse !== frame.grainPulse ||
        bytePulse !== frame.bytePulse ||
        noisePulse !== frame.noisePulse ||
        tonePulse !== frame.tonePulse
      ) {
        frame = { ...frame, subPulse, clickPulse, grainPulse, bytePulse, noisePulse, tonePulse };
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
    });
    await video.add(i / fps, 1 / fps);
    if (i % 15 === 0) {
      opts.onProgress(i / fps);
      await new Promise((r) => setTimeout(r));
    }
  }
  await output.finalize();
  const codecNames: Record<string, string> = { avc: 'H.264', hevc: 'HEVC', vp9: 'VP9', av1: 'AV1' };
  return {
    blob: new Blob([output.target.buffer!], { type: 'video/mp4' }),
    codec: codecNames[videoCodec] ?? videoCodec,
    videoCodec,
    audioCodec,
    audioDropped,
    seconds: total / fps,
  };
}
