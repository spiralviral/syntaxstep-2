import { AspectRatioId, ResolutionTier } from '../types';

export interface CanvasDimensions {
  width: number;
  height: number;
  label: string;
}

const DIMENSION_TABLE: Record<ResolutionTier, Record<AspectRatioId, { width: number; height: number }>> = {
  '1080p': {
    '16:9': { width: 1920, height: 1080 },
    '9:16': { width: 1080, height: 1920 },
    '4:3': { width: 1440, height: 1080 },
    '1:1': { width: 1080, height: 1080 },
  },
  '2k': {
    '16:9': { width: 2560, height: 1440 },
    '9:16': { width: 1440, height: 2560 },
    '4:3': { width: 1920, height: 1440 },
    '1:1': { width: 1440, height: 1440 },
  },
  '4k': {
    '16:9': { width: 3840, height: 2160 },
    '9:16': { width: 2160, height: 3840 },
    '4:3': { width: 2880, height: 2160 },
    '1:1': { width: 2160, height: 2160 },
  },
};

export function getExportDimensions(
  resolution: ResolutionTier,
  aspectRatio: AspectRatioId
): CanvasDimensions {
  const { width, height } = DIMENSION_TABLE[resolution][aspectRatio];
  return {
    width,
    height,
    label: `${width}×${height}`,
  };
}

/** Fit a frame inside a viewport without ever changing its source aspect ratio. */
export interface ContainedFrameSize {
  width: number;
  height: number;
}

export function getContainedFrameSize(
  availableWidth: number,
  availableHeight: number,
  aspectRatio: number
): ContainedFrameSize {
  if (
    !Number.isFinite(availableWidth) || !Number.isFinite(availableHeight) ||
    !Number.isFinite(aspectRatio) || availableWidth <= 0 ||
    availableHeight <= 0 || aspectRatio <= 0
  ) {
    return { width: 0, height: 0 };
  }
  const width = Math.min(availableWidth, availableHeight * aspectRatio);
  return { width, height: width / aspectRatio };
}

export function getAspectNumeric(aspectRatio: AspectRatioId): number {
  switch (aspectRatio) {
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case '4:3':
      return 4 / 3;
    case '1:1':
      return 1;
  }
}

export type ExportVideoCodec = 'avc' | 'hevc' | 'vp9' | 'av1';

const CODEC_BITRATE_FACTOR: Record<ExportVideoCodec, number> = {
  avc: 1.0,
  hevc: 0.7,
  vp9: 0.7,
  av1: 0.6,
};

/**
 * Target video bitrate in bits per second, scaled by pixel count, frame rate,
 * shorter-side resolution tier, and codec efficiency.
 */
export function getBitrate(
  width: number,
  height: number,
  fps: number,
  codec: ExportVideoCodec = 'avc'
): number {
  const shortSide = Math.min(width, height);
  const bpp = shortSide <= 1080 ? 0.30 : shortSide <= 1440 ? 0.26 : 0.23;
  const base = bpp * width * height * 60 * (fps <= 30 ? 0.65 : 1);
  const factor = CODEC_BITRATE_FACTOR[codec] ?? 1.0;
  return Math.round(Math.max(8_000_000, Math.min(140_000_000, base * factor)));
}

/** H.264 High profile, at the lowest listed level that covers both the frame size and the frame rate */
export function getAvcCodecString(width: number, height: number, fps: number): string {
  const frame = Math.ceil(width / 16) * Math.ceil(height / 16); // macroblocks
  const levels: [string, number, number][] = [
    ['2a', 8704, 522_240], // 4.2
    ['32', 22080, 589_824], // 5.0
    ['33', 36864, 983_040], // 5.1
    ['34', 36864, 2_073_600], // 5.2
  ];
  const level = levels.find(([, maxFrame, maxRate]) => frame <= maxFrame && frame * fps <= maxRate);
  return `avc1.6400${level ? level[0] : '3c'}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}
