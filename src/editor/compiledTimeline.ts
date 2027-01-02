import type { StudioPatch } from '../types';
import type {
  AutomationEditorClip, AutomationPoint, EditorTimeline, EditorTransition, EditorTransitionSnapshot, OverlayEditorClip,
  ResolvedEditorFrame, VisualEditorClip,
} from './types';

interface VisualEntry { clip: VisualEditorClip; snapshot: ResolvedEditorFrame['visualLayers'][number]; }
interface OverlayEntry { clip: OverlayEditorClip; snapshot: ResolvedEditorFrame['overlays'][number]; }
interface AutomationEntry { clip: AutomationEditorClip; points: AutomationPoint[]; }
interface CompiledTrack<T> { muted: boolean; clips: T[]; }

export interface CompiledEditorTimeline {
  source: EditorTimeline;
  durationSec: number;
  visualTracks: CompiledTrack<VisualEntry>[];
  overlayTracks: CompiledTrack<OverlayEntry>[];
  automationTracks: CompiledTrack<AutomationEntry>[];
  transitions: EditorTransition[];
}

const byStart = <T extends { startSec: number }>(a: T, b: T) => a.startSec - b.startSec;

/** Precompute filtered, ordered clips and stable snapshots when the timeline changes. */
export function compileEditorTimeline(timeline: EditorTimeline): CompiledEditorTimeline {
  const visualTracks = timeline.tracks.filter((track) => track.kind === 'visual').map((track) => ({
    muted: track.muted,
    clips: track.clips.filter((clip): clip is VisualEditorClip => clip.type === 'visual' && clip.enabled)
      .slice().sort(byStart).map((clip) => ({ clip, snapshot: {
        clipId: clip.id, visualMode: clip.visualMode, seed: clip.seed,
        opacity: clip.opacity, inverted: clip.inverted,
      } })),
  }));
  const overlayTracks = timeline.tracks.filter((track) => track.kind === 'overlay').map((track) => ({
    muted: track.muted,
    clips: track.clips.filter((clip): clip is OverlayEditorClip => clip.type === 'overlay' && clip.enabled)
      .slice().sort(byStart).map((clip) => ({ clip, snapshot: {
        clipId: clip.id, text: clip.text, x: clip.x, y: clip.y,
        fontSize: clip.fontSize, opacity: clip.opacity, color: clip.color,
      } })),
  }));
  const automationTracks = timeline.tracks.filter((track) => track.kind === 'automation').map((track) => ({
    muted: track.muted,
    clips: track.clips.filter((clip): clip is AutomationEditorClip => clip.type === 'automation' && clip.enabled)
      .slice().sort(byStart).map((clip) => ({
        clip, points: clip.points.slice().sort((a, b) => a.timeOffsetSec - b.timeOffsetSec),
      })),
  }));
  return { source: timeline, durationSec: timeline.durationSec, visualTracks, overlayTracks, automationTracks, transitions: (timeline.transitions ?? []).slice().sort(byStart) };
}

function evaluateSortedAutomation(points: readonly AutomationPoint[], timeSec: number): number {
  if (!points.length) return 0;
  if (timeSec <= points[0].timeOffsetSec) return points[0].value;
  const last = points[points.length - 1];
  if (timeSec >= last.timeOffsetSec) return last.value;
  for (let index = 0; index < points.length - 1; index++) {
    const left = points[index], right = points[index + 1];
    if (timeSec < left.timeOffsetSec || timeSec > right.timeOffsetSec) continue;
    if (left.curve === 'step') return left.value;
    const span = Math.max(0.0001, right.timeOffsetSec - left.timeOffsetSec);
    let t = Math.max(0, Math.min(1, (timeSec - left.timeOffsetSec) / span));
    if (left.curve === 'ease') t = t * t * (3 - 2 * t);
    return left.value + (right.value - left.value) * t;
  }
  return last.value;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

function targetRange(target: AutomationEditorClip['target']): [number, number] {
  return target === 'vectorScale' ? [0.25, 2] : [0, 1];
}

/** Resolve a frame from precompiled lanes without filtering, sorting or cloning clip data. */
export function resolveCompiledEditorFrame(
  basePatch: StudioPatch,
  compiled: CompiledEditorTimeline,
  timeSec: number
): ResolvedEditorFrame {
  const time = clamp(timeSec, 0, compiled.durationSec);
  const activeVisuals: VisualEntry[] = [];
  for (const track of compiled.visualTracks) {
    if (track.muted) continue;
    for (const entry of track.clips) {
      if (entry.clip.startSec > time) {
        const transition = entry.clip.transitionIn;
        const transitionStart = entry.clip.startSec - (transition?.durationSec ?? 0);
        if (transition && activeVisuals.length > 0 && time >= transitionStart) {
          const progress = clamp((time - transitionStart) / transition.durationSec, 0, 1);
          activeVisuals.push({
            ...entry,
            snapshot: { ...entry.snapshot, transition: { kind: transition.kind, progress } },
          });
        }
        break;
      }
      if (time < entry.clip.startSec + entry.clip.durationSec) {
        activeVisuals.push(entry);
        if (activeVisuals.length === 4) break;
      }
    }
    if (activeVisuals.length === 4) break;
  }
  const primary = activeVisuals[0]?.clip;
  const activeTransition = compiled.transitions.find((item) =>
    time >= item.startSec && time <= item.endSec);
  const visual = { ...basePatch.visual };
  let seed = primary?.seed ?? basePatch.seed;
  if (primary) {
    visual.mode = primary.visualMode;
    visual.inverted = primary.inverted;
  }
  let transition: EditorTransitionSnapshot | undefined;
  if (activeTransition) {
    visual.mode = activeTransition.toMode;
    visual.inverted = activeTransition.toInverted;
    seed = activeTransition.toSeed;
    transition = {
      id: activeTransition.id,
      kind: activeTransition.kind,
      fromMode: activeTransition.fromMode,
      toMode: activeTransition.toMode,
      fromSeed: activeTransition.fromSeed,
      fromInverted: activeTransition.fromInverted,
      progress: clamp((time - activeTransition.startSec) / (activeTransition.endSec - activeTransition.startSec), 0, 1),
    };
  }
  for (const track of compiled.automationTracks) {
    if (track.muted) continue;
    for (const entry of track.clips) {
      const clip = entry.clip;
      if (clip.startSec > time) break;
      if (time > clip.startSec + clip.durationSec) continue;
      const [min, max] = targetRange(clip.target);
      visual[clip.target] = clamp(evaluateSortedAutomation(entry.points, time - clip.startSec), min, max);
    }
  }
  const overlays: ResolvedEditorFrame['overlays'] = [];
  for (const track of compiled.overlayTracks) {
    if (track.muted) continue;
    for (const entry of track.clips) {
      if (entry.clip.startSec > time) break;
      if (time < entry.clip.startSec + entry.clip.durationSec) overlays.push(entry.snapshot);
    }
  }
  return {
    patch: { ...basePatch, seed, visual },
    visualLayers: activeVisuals.slice(1).map((entry) => entry.snapshot),
    overlays,
    ...(transition ? { transition } : {}),
  };
}
