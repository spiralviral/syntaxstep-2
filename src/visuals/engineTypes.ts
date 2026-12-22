import type { AudioFrameData, TrackBeatState } from '../types';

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
  track?: TrackBeatState | null;
  hits?: DrumHits;
  pendingSteps?: number[];
  pendingStepEvents?: Array<{ step: number; timeMs?: number; frame?: AudioFrameData }>;
}
