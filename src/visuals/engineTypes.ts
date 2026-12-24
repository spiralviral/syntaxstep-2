import type { AudioFrameData, TrackBeatState } from '../types';

export const HIT_LEVEL_THRESHOLD = 0.3;
export const HIT_DELTA_THRESHOLD = 0.12;

export function detectDrumHits(
  frame: Pick<AudioFrameData, 'subPulse' | 'clickPulse' | 'grainPulse'>,
  prev: [number, number, number]
): { hits: DrumHits; nextPrev: [number, number, number] } {
  const levels: [number, number, number] = [frame.subPulse, frame.clickPulse, frame.grainPulse];
  return {
    hits: {
      kick: levels[0] > HIT_LEVEL_THRESHOLD && levels[0] - prev[0] > HIT_DELTA_THRESHOLD,
      snare: levels[1] > HIT_LEVEL_THRESHOLD && levels[1] - prev[1] > HIT_DELTA_THRESHOLD,
      hat: levels[2] > HIT_LEVEL_THRESHOLD && levels[2] - prev[2] > HIT_DELTA_THRESHOLD,
    },
    nextPrev: levels,
  };
}


export interface DrumHits {
  kick: boolean;
  snare: boolean;
  hat: boolean;
}

export interface VisualRenderOptions {
  showFrameOverlay?: boolean;
  exportLabel?: string;
  nowMs?: number;
  freezeTime?: boolean;
  /** Fixed presentation time used only by catalogue previews. */
  previewTimeSec?: number;
  track?: TrackBeatState | null;
  hits?: DrumHits;
  pendingSteps?: number[];
  pendingStepEvents?: Array<{ step: number; timeMs?: number; frame?: AudioFrameData }>;
}
