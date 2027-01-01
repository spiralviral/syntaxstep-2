import { AudioFrameData, StudioPatch } from '../../types';
import { VisualPalette } from '../types';
import type { AudioMotion } from '../audioMotion';
import type { MusicalChoreographyFrame } from '../../types';
import type { CompositionContext } from '../compositionProfiles';
import type { GpuLayerRequest } from '../gl/sharedGpuLayer';

export interface BeatInfo {
  phase: number; // 0..1 within the beat
  beatInBar: number; // 0..beatsPerBar-1, 0 is the downbeat
  beatsPerBar: number; // 2 at 0.5x, 4 at 1x, 8 at 2x
  bar: number;
  isDrop: boolean; // track analysis only
  build: number; // 0..1 pre-drop buildup from track analysis
  newBeat: boolean;
  newBar: boolean;
  kick: boolean; // rising edge, one frame
  snare: boolean;
  hat: boolean;
}

export interface AudioGeometryControls {
  branching: number;
  splitting: number;
  layering: number;
  erosion: number;
  growth: number;
  deformation: number;
  reconfiguration: number;
}

export interface StyleRenderCtx {
  /** Seven independent structural channels, routed per visual design. */
  geometry?: AudioGeometryControls;
  beat: BeatInfo;
  /** Per-style state kept between frames; cleared on seed, loop or style change */
  memory: <T>(init: () => T) => T;
  ctx: CanvasRenderingContext2D;
  /** Shared regl renderer. Returns false when WebGL is unavailable so the style can use its Canvas2D fallback. */
  gpu?: (request: GpuLayerRequest) => boolean;
  mx: number;
  my: number;
  w: number;
  h: number;
  frame: AudioFrameData;
  /** Continuous spectrum/waveform-derived motion, independent of BPM and beat events. */
  motion: AudioMotion;
  /** Four-bar section role and local intensity, captured for deterministic export replay. */
  choreography?: MusicalChoreographyFrame;
  /** Native output layout and destination-safe focal frame. */
  composition?: CompositionContext;
  patch: StudioPatch;
  currentStep: number;
  phase: number;
  energyFlux: number;
  seedOffset: number;
  pal: VisualPalette;
  s: number;
  complexity: number;
  density: number;
  vectorScale: number;
  glow: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  specHistory: Float32Array;
  specHistoryCols: number;
  specHistoryBins: number;
  specHistoryPtr: number;
  slitCanvas: HTMLCanvasElement;
  lifeGrid: Uint8Array;
  lifeCols: number;
  lifeRows: number;
  /** Elapsed time in 60fps frames (1.0 at 60fps, 2.0 at 30fps, 0 when frozen) */
  dtScale: number;
}

/** Deterministic fast hash returning 0..1 */
export function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Sample FFT spectrum normalized 0..1 at normalized position t (0..1) */
export function specAt(frame: AudioFrameData, t: number): number {
  const idx = Math.max(0, Math.min(255, Math.floor(t * 210)));
  return frame.spectrum[idx] / 255;
}

/** Sample stereo left/right waveform safely at normalized position t (0..1) */
export function waveAt(arr: Float32Array, t: number): number {
  const idx = Math.max(0, Math.min(arr.length - 1, Math.floor(t * (arr.length - 1))));
  const v = arr[idx];
  return Number.isFinite(v) ? v : 0;
}

/** 3D rotation around Y and X axes projecting onto 2D */
export function project3D(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  cx: number,
  cy: number,
  scale: number,
  dist = 3.2
): [number, number, number] {
  const cyR = Math.cos(ry);
  const syR = Math.sin(ry);
  const x1 = x * cyR + z * syR;
  const z1 = -x * syR + z * cyR;
  const cxR = Math.cos(rx);
  const sxR = Math.sin(rx);
  const y2 = y * cxR - z1 * sxR;
  const z2 = y * sxR + z1 * cxR;
  const k = dist / Math.max(0.4, dist + z2);
  return [cx + x1 * scale * k, cy + y2 * scale * k, z2];
}
