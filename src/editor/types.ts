import type { VisualMode, StudioPatch, TrackAnalysis } from '../types';

export type EditorTrackKind = 'audio' | 'visual' | 'overlay' | 'choreography' | 'automation';
export type EditorSnapMode = 'off' | 'beat' | 'bar' | 'phrase';
export type AutomationTarget = 'complexity' | 'glow' | 'persistence' | 'barcodeDensity' | 'vectorScale';
export type AutomationCurve = 'linear' | 'ease' | 'step';
export type EditorTransitionKind = 'wipe' | 'slices' | 'grid-flip';

export interface EditorTransition {
  kind: EditorTransitionKind;
  durationSec: number;
}

export interface EditorClipBase {
  id: string;
  name: string;
  startSec: number;
  durationSec: number;
  enabled: boolean;
  locked?: boolean;
}

export interface AudioEditorClip extends EditorClipBase {
  type: 'audio';
  source: 'uploaded-audio';
  sourceOffsetSec: number;
}

export interface VisualEditorClip extends EditorClipBase {
  type: 'visual';
  visualMode: VisualMode;
  seed: string;
  opacity: number;
  inverted: boolean;
  /** Runs before this clip's start; the cut itself is the transition endpoint. */
  transitionIn?: EditorTransition;
}

export interface OverlayEditorClip extends EditorClipBase {
  type: 'overlay';
  text: string;
  x: number;
  y: number;
  fontSize: number;
  opacity: number;
  color: 'white' | 'red';
}

export interface ChoreographyEditorClip extends EditorClipBase {
  type: 'choreography';
  phraseKind: string;
  intensity: number;
  tension: number;
  generated: boolean;
}

export interface AutomationPoint {
  timeOffsetSec: number;
  value: number;
  curve: AutomationCurve;
}

export interface AutomationEditorClip extends EditorClipBase {
  type: 'automation';
  target: AutomationTarget;
  points: AutomationPoint[];
  generated: boolean;
}

export type EditorClip =
  | AudioEditorClip
  | VisualEditorClip
  | OverlayEditorClip
  | ChoreographyEditorClip
  | AutomationEditorClip;

export interface EditorTrack {
  id: string;
  name: string;
  kind: EditorTrackKind;
  muted: boolean;
  locked: boolean;
  clips: EditorClip[];
}

export interface EditorTransition {
  id: string;
  kind: 'grid-flip';
  fromClipId: string;
  toClipId: string;
  fromMode: VisualMode;
  toMode: VisualMode;
  fromSeed: string;
  toSeed: string;
  fromInverted: boolean;
  toInverted: boolean;
  startSec: number;
  endSec: number;
  generated: boolean;
  finishOnDrop: true;
}

export interface EditorTransitionSnapshot {
  id: string;
  kind: 'grid-flip';
  fromMode: VisualMode;
  toMode: VisualMode;
  fromSeed: string;
  fromInverted: boolean;
  progress: number;
}

export interface EditorTimeline {
  version: 1;
  durationSec: number;
  fps: 30 | 60;
  snapMode: EditorSnapMode;
  tracks: EditorTrack[];
  transitions?: EditorTransition[];
}

export interface EditorVisualLayerSnapshot {
  clipId: string;
  visualMode: VisualMode;
  seed: string;
  opacity: number;
  inverted: boolean;
  transition?: { kind: EditorTransitionKind; progress: number };
}

export interface EditorOverlaySnapshot {
  clipId: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  opacity: number;
  color: 'white' | 'red';
}

export interface ResolvedEditorFrame {
  patch: StudioPatch;
  visualLayers: EditorVisualLayerSnapshot[];
  overlays: EditorOverlaySnapshot[];
  transition?: EditorTransitionSnapshot;
}

export interface EditorAnalysisContext {
  analysis: TrackAnalysis | null;
  patch: StudioPatch;
}
