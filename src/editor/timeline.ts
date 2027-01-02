import type { TrackAnalysis, StudioPatch, VisualMode } from '../types';
import { buildEffectiveBeatGrid } from '../audio/beatTimeline';
import { buildMusicalChoreography, getMusicalChoreographyAt } from '../audio/musicalChoreography';
import { VISUAL_STYLES } from '../visuals/catalog';
import { compileEditorTimeline, resolveCompiledEditorFrame } from './compiledTimeline';
import { createFirstDropTransition } from './dropTransitions';
import type {
  AutomationEditorClip,
  AutomationPoint,
  AutomationTarget,
  EditorClip,
  EditorSnapMode,
  EditorTimeline,
  EditorTrack,
  EditorTransition,
  EditorTransitionKind,
  EditorTransition,
  ResolvedEditorFrame,
} from './types';

const MIN_CLIP_SEC = 0.05;
const MAX_TIMELINE_SEC = 600;
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
const roundTime = (value: number) => Math.round(value * 1000) / 1000;

export function createDefaultEditorTimeline(
  durationSec: number,
  patch: StudioPatch,
  hasAudio = false
): EditorTimeline {
  const duration = clamp(durationSec, 1, MAX_TIMELINE_SEC);
  return {
    version: 1,
    durationSec: duration,
    fps: patch.exportConfig.fps,
    snapMode: 'beat',
    transitions: [],
    tracks: [
      {
        id: 'audio-main', name: 'SOURCE AUDIO', kind: 'audio', muted: false, locked: true,
        clips: hasAudio ? [{
          id: 'audio-source', name: 'Uploaded audio', type: 'audio', source: 'uploaded-audio',
          startSec: 0, durationSec: duration, sourceOffsetSec: 0, enabled: true, locked: true,
        }] : [],
      },
      {
        id: 'visual-main', name: 'VISUAL 01', kind: 'visual', muted: false, locked: false,
        clips: [{
          id: 'visual-base', name: 'Base visual', type: 'visual', startSec: 0, durationSec: duration,
          visualMode: patch.visual.mode, seed: patch.seed, opacity: 1, inverted: patch.visual.inverted,
          enabled: true,
        }],
      },
      { id: 'visual-overlay', name: 'VISUAL 02', kind: 'visual', muted: false, locked: false, clips: [] },
      { id: 'overlay-main', name: 'TITLES & OVERLAYS', kind: 'overlay', muted: false, locked: false, clips: [] },
      { id: 'choreography-main', name: 'CHOREOGRAPHY', kind: 'choreography', muted: false, locked: false, clips: [] },
      { id: 'automation-main', name: 'AUTOMATION', kind: 'automation', muted: false, locked: false, clips: [] },
    ],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const TARGETS: AutomationTarget[] = ['complexity', 'glow', 'persistence', 'barcodeDensity', 'vectorScale'];
const VISUAL_IDS = new Set<string>(VISUAL_STYLES.map((style) => style.id));

function validateClip(clip: unknown, trackKind: string, durationSec: number): EditorClip {
  if (!isRecord(clip) || typeof clip.id !== 'string' || !clip.id ||
    typeof clip.name !== 'string' || !finite(clip.startSec) || !finite(clip.durationSec) ||
    clip.startSec < 0 || clip.durationSec < MIN_CLIP_SEC ||
    clip.startSec + clip.durationSec > durationSec + 0.001 ||
    typeof clip.enabled !== 'boolean') {
    throw new Error('The editor timeline contains an invalid clip.');
  }
  const clipDuration = Number(clip.durationSec);
  const base = {
    id: clip.id, name: clip.name, startSec: clip.startSec, durationSec: clipDuration,
    enabled: clip.enabled, ...(typeof clip.locked === 'boolean' ? { locked: clip.locked } : {}),
  };
  if (trackKind === 'audio' && clip.type === 'audio' &&
    clip.source === 'uploaded-audio' && finite(clip.sourceOffsetSec) && clip.sourceOffsetSec >= 0) {
    return { ...base, type: 'audio', source: 'uploaded-audio', sourceOffsetSec: clip.sourceOffsetSec };
  }
  if (trackKind === 'visual' && clip.type === 'visual' &&
    typeof clip.visualMode === 'string' && VISUAL_IDS.has(clip.visualMode) &&
    typeof clip.seed === 'string' && finite(clip.opacity) && clip.opacity >= 0 && clip.opacity <= 1 &&
    typeof clip.inverted === 'boolean') {
    let transitionIn: EditorTransition | undefined;
    if (clip.transitionIn !== undefined) {
      const transition = clip.transitionIn;
      if (!isRecord(transition) || !['wipe', 'slices', 'grid-flip'].includes(String(transition.kind)) ||
        !finite(transition.durationSec) || transition.durationSec < 0.1 || transition.durationSec > 4) {
        throw new Error('The editor timeline contains an invalid visual transition.');
      }
      transitionIn = { kind: transition.kind as EditorTransitionKind, durationSec: transition.durationSec };
    }
    return {
      ...base, type: 'visual', visualMode: clip.visualMode as VisualMode, seed: clip.seed,
      opacity: clip.opacity, inverted: clip.inverted, ...(transitionIn ? { transitionIn } : {}),
    };
  }
  if (trackKind === 'overlay' && clip.type === 'overlay' && typeof clip.text === 'string' &&
    finite(clip.x) && clip.x >= 0 && clip.x <= 1 && finite(clip.y) && clip.y >= 0 && clip.y <= 1 &&
    finite(clip.fontSize) && clip.fontSize >= 8 && clip.fontSize <= 240 &&
    finite(clip.opacity) && clip.opacity >= 0 && clip.opacity <= 1 &&
    (clip.color === 'white' || clip.color === 'red')) {
    return { ...base, type: 'overlay', text: clip.text.slice(0, 240), x: clip.x, y: clip.y, fontSize: clip.fontSize, opacity: clip.opacity, color: clip.color };
  }
  if (trackKind === 'choreography' && clip.type === 'choreography' &&
    typeof clip.phraseKind === 'string' && finite(clip.intensity) && finite(clip.tension) &&
    typeof clip.generated === 'boolean') {
    return { ...base, type: 'choreography', phraseKind: clip.phraseKind, intensity: clamp(clip.intensity, 0, 1), tension: clamp(clip.tension, 0, 1), generated: clip.generated };
  }
  if (trackKind === 'automation' && clip.type === 'automation' &&
    TARGETS.includes(clip.target as AutomationTarget) && Array.isArray(clip.points) &&
    clip.points.length >= 2 && clip.points.length <= 256 && typeof clip.generated === 'boolean') {
    const points: AutomationPoint[] = clip.points.map((point) => {
      if (!isRecord(point) || !finite(point.timeOffsetSec) || !finite(point.value) ||
        point.timeOffsetSec < 0 || point.timeOffsetSec > clipDuration ||
        !['linear', 'ease', 'step'].includes(String(point.curve))) {
        throw new Error('The editor timeline contains an invalid automation point.');
      }
      return { timeOffsetSec: point.timeOffsetSec, value: point.value, curve: point.curve as AutomationPoint['curve'] };
    }).sort((a, b) => a.timeOffsetSec - b.timeOffsetSec);
    return { ...base, type: 'automation', target: clip.target as AutomationTarget, points, generated: clip.generated };
  }
  throw new Error('The editor timeline contains a clip in the wrong track or with invalid data.');
}

export function normalizeEditorTimeline(value: unknown): EditorTimeline {
  if (!isRecord(value) || value.version !== 1 || !finite(value.durationSec) ||
    value.durationSec < 1 || value.durationSec > MAX_TIMELINE_SEC ||
    (value.fps !== 30 && value.fps !== 60) ||
    !['off', 'beat', 'bar', 'phrase'].includes(String(value.snapMode)) ||
    !Array.isArray(value.tracks) || value.tracks.length > 32) {
    if (value === undefined || value === null) {
      throw new Error('An editor timeline is required for normalization.');
    }
    throw new Error('The Schemata project has an invalid editor timeline.');
  }
  const durationSec = value.durationSec;
  const tracks: EditorTrack[] = value.tracks.map((track) => {
    if (!isRecord(track) || typeof track.id !== 'string' || !track.id ||
      typeof track.name !== 'string' || !['audio', 'visual', 'overlay', 'choreography', 'automation'].includes(String(track.kind)) ||
      typeof track.muted !== 'boolean' || typeof track.locked !== 'boolean' ||
      !Array.isArray(track.clips) || track.clips.length > 1000) {
      throw new Error('The Schemata project has an invalid editor track.');
    }
    const kind = String(track.kind);
    const clips = track.clips.map((clip) => validateClip(clip, kind, durationSec));
    const ids = new Set<string>();
    for (const clip of clips) {
      if (ids.has(clip.id)) throw new Error('The editor timeline contains duplicate clip IDs.');
      ids.add(clip.id);
    }
    return { id: track.id, name: track.name, kind: kind as EditorTrack['kind'], muted: track.muted, locked: track.locked, clips };
  });
  if (new Set(tracks.map((track) => track.id)).size !== tracks.length) {
    throw new Error('The editor timeline contains duplicate track IDs.');
  }
  const transitionValues = value.transitions === undefined ? [] : value.transitions;
  if (!Array.isArray(transitionValues) || transitionValues.length > 256) {
    throw new Error('Editor timeline transitions must be an array of at most 256 items.');
  }
  const clipById = new Map<string, VisualEditorClip>();
  for (const track of tracks) {
    if (track.kind !== 'visual') continue;
    for (const clip of track.clips) if (clip.type === 'visual') clipById.set(clip.id, clip);
  }
  const transitionIds = new Set<string>();
  const transitions: EditorTransition[] = transitionValues.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`Editor transition ${index} must be an object.`);
    const id = String(entry.id ?? '');
    const fromClipId = String(entry.fromClipId ?? '');
    const toClipId = String(entry.toClipId ?? '');
    const fromMode = String(entry.fromMode ?? '') as VisualMode;
    const toMode = String(entry.toMode ?? '') as VisualMode;
    const fromClip = clipById.get(fromClipId);
    const toClip = clipById.get(toClipId);
    const startSec = Number(entry.startSec);
    const endSec = Number(entry.endSec);
    if (!id || transitionIds.has(id)) throw new Error(`Editor transition ${index} has a missing or duplicate id.`);
    transitionIds.add(id);
    if (entry.kind !== 'grid-flip' || entry.finishOnDrop !== true) throw new Error(`Editor transition ${id} has an unsupported effect.`);
    if (!VISUAL_IDS.has(fromMode) || !VISUAL_IDS.has(toMode)) throw new Error(`Editor transition ${id} references an unknown visual mode.`);
    if (!fromClip || !toClip || fromClip.visualMode !== fromMode || toClip.visualMode !== toMode) {
      throw new Error(`Editor transition ${id} references missing or mismatched clips.`);
    }
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec < 0 || endSec <= startSec || endSec > durationSec + 0.001) {
      throw new Error(`Editor transition ${id} has invalid timing.`);
    }
    if (Math.abs(fromClip.startSec + fromClip.durationSec - endSec) > 0.1 || Math.abs(toClip.startSec - endSec) > 0.1) {
      throw new Error(`Editor transition ${id} must finish at the adjacent clip boundary.`);
    }
    if (typeof entry.fromSeed !== 'string' || typeof entry.toSeed !== 'string'
      || typeof entry.fromInverted !== 'boolean' || typeof entry.toInverted !== 'boolean'
      || (entry.generated !== undefined && typeof entry.generated !== 'boolean')) {
      throw new Error(`Editor transition ${id} has invalid source or destination state.`);
    }
    return {
      id, kind: 'grid-flip', fromClipId, toClipId, fromMode, toMode,
      fromSeed: entry.fromSeed, toSeed: entry.toSeed,
      fromInverted: entry.fromInverted, toInverted: entry.toInverted,
      startSec, endSec, generated: entry.generated === true, finishOnDrop: true,
    };
  });
  return { version: 1, durationSec, fps: value.fps, snapMode: value.snapMode as EditorSnapMode, tracks, transitions };
}

export function replaceEditorTimeline(
  timeline: EditorTimeline,
  trackId: string,
  update: (track: EditorTrack) => EditorTrack
): EditorTimeline {
  return { ...timeline, tracks: timeline.tracks.map((track) => track.id === trackId ? update(track) : track) };
}

export function insertEditorClip(timeline: EditorTimeline, trackId: string, clip: EditorClip): EditorTimeline {
  return replaceEditorTimeline(timeline, trackId, (track) => ({
    ...track, clips: [...track.clips.filter((item) => item.id !== clip.id), clip].sort((a, b) => a.startSec - b.startSec),
  }));
}

export function updateEditorClip(
  timeline: EditorTimeline,
  trackId: string,
  clipId: string,
  update: (clip: EditorClip) => EditorClip
): EditorTimeline {
  return replaceEditorTimeline(timeline, trackId, (track) => ({
    ...track, clips: track.clips.map((clip) => clip.id === clipId ? update(clip) : clip),
  }));
}

export function deleteEditorClip(timeline: EditorTimeline, trackId: string, clipId: string): EditorTimeline {
  return replaceEditorTimeline(timeline, trackId, (track) => ({
    ...track, clips: track.clips.filter((clip) => clip.id !== clipId),
  }));
}

export function moveEditorClip(
  timeline: EditorTimeline,
  trackId: string,
  clipId: string,
  startSec: number
): EditorTimeline {
  return updateEditorClip(timeline, trackId, clipId, (clip) => ({
    ...clip,
    startSec: roundTime(clamp(startSec, 0, Math.max(0, timeline.durationSec - clip.durationSec))),
  } as EditorClip));
}

export function resizeEditorClip(
  timeline: EditorTimeline,
  trackId: string,
  clipId: string,
  edge: 'start' | 'end',
  deltaSec: number
): EditorTimeline {
  return updateEditorClip(timeline, trackId, clipId, (clip) => {
    if (clip.locked || !Number.isFinite(deltaSec)) return clip;
    if (edge === 'end') {
      const durationSec = roundTime(clamp(clip.durationSec + deltaSec, MIN_CLIP_SEC, timeline.durationSec - clip.startSec));
      return { ...clip, durationSec } as EditorClip;
    }
    const oldEnd = clip.startSec + clip.durationSec;
    const startSec = roundTime(clamp(clip.startSec + deltaSec, 0, oldEnd - MIN_CLIP_SEC));
    const durationSec = roundTime(oldEnd - startSec);
    if (clip.type === 'audio') return { ...clip, startSec, durationSec, sourceOffsetSec: roundTime(clip.sourceOffsetSec + startSec - clip.startSec) };
    if (clip.type === 'automation') {
      const shift = startSec - clip.startSec;
      const points = clip.points.filter((point) => point.timeOffsetSec >= shift).map((point) => ({ ...point, timeOffsetSec: roundTime(point.timeOffsetSec - shift) }));
      return { ...clip, startSec, durationSec, points: points.length >= 2 ? points : [{ timeOffsetSec: 0, value: clip.points[0].value, curve: 'linear' }, { timeOffsetSec: durationSec, value: clip.points.at(-1)!.value, curve: 'linear' }] };
    }
    return { ...clip, startSec, durationSec } as EditorClip;
  });
}

export function splitEditorClip(
  timeline: EditorTimeline,
  trackId: string,
  clipId: string,
  splitAtSec: number,
  rightId = `${clipId}-split`
): EditorTimeline {
  const track = timeline.tracks.find((item) => item.id === trackId);
  const clip = track?.clips.find((item) => item.id === clipId);
  if (!track || !clip || clip.locked || clip.type === 'choreography') return timeline;
  const cut = roundTime(splitAtSec);
  const end = clip.startSec + clip.durationSec;
  if (cut <= clip.startSec + MIN_CLIP_SEC || cut >= end - MIN_CLIP_SEC) return timeline;
  const leftDuration = cut - clip.startSec;
  const rightDuration = end - cut;
  let left: EditorClip = { ...clip, durationSec: leftDuration } as EditorClip;
  let right: EditorClip = { ...clip, id: rightId, name: `${clip.name} B`, startSec: cut, durationSec: rightDuration } as EditorClip;
  if (clip.type === 'audio') right = { ...right, sourceOffsetSec: roundTime(clip.sourceOffsetSec + leftDuration) } as EditorClip;
  if (clip.type === 'automation') {
    const leftPoints = clip.points.filter((point) => point.timeOffsetSec <= leftDuration);
    const rightPoints = clip.points.filter((point) => point.timeOffsetSec >= leftDuration)
      .map((point) => ({ ...point, timeOffsetSec: roundTime(point.timeOffsetSec - leftDuration) }));
    const atCut = evaluateAutomation(clip.points, leftDuration);
    left = { ...left, points: [...leftPoints.filter((point) => point.timeOffsetSec < leftDuration), { timeOffsetSec: leftDuration, value: atCut, curve: 'linear' }] } as EditorClip;
    right = { ...right, points: [{ timeOffsetSec: 0, value: atCut, curve: 'linear' }, ...rightPoints.filter((point) => point.timeOffsetSec > 0)] } as EditorClip;
  }
  return replaceEditorTimeline(timeline, trackId, (current) => ({
    ...current,
    clips: current.clips.flatMap((item) => item.id === clipId ? [left, right] : [item]).sort((a, b) => a.startSec - b.startSec),
  }));
}

export function duplicateEditorClip(timeline: EditorTimeline, trackId: string, clipId: string, id: string): EditorTimeline {
  const clip = timeline.tracks.find((track) => track.id === trackId)?.clips.find((item) => item.id === clipId);
  if (!clip || clip.locked) return timeline;
  const startSec = clamp(clip.startSec + clip.durationSec, 0, Math.max(0, timeline.durationSec - clip.durationSec));
  return insertEditorClip(timeline, trackId, { ...clip, id, name: `${clip.name} copy`, startSec } as EditorClip);
}

export function reorderEditorTrack(timeline: EditorTimeline, trackId: string, direction: -1 | 1): EditorTimeline {
  const index = timeline.tracks.findIndex((track) => track.id === trackId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= timeline.tracks.length) return timeline;
  const tracks = timeline.tracks.slice();
  [tracks[index], tracks[target]] = [tracks[target], tracks[index]];
  return { ...timeline, tracks };
}

export function snapEditorTime(
  timeSec: number,
  mode: EditorSnapMode,
  analysis: TrackAnalysis | null,
  timeline: EditorTimeline
): number {
  if (mode === 'off' || !analysis) return roundTime(timeSec);
  const grid = buildEffectiveBeatGrid(analysis, 1, undefined, 'dynamic');
  const points = mode === 'beat'
    ? grid.beats
    : mode === 'bar'
      ? grid.downbeats
      : timeline.tracks.find((track) => track.kind === 'choreography')?.clips.map((clip) => clip.startSec) ?? [];
  if (!points.length) return roundTime(timeSec);
  let best = points[0];
  let distance = Math.abs(best - timeSec);
  for (const point of points) {
    const next = Math.abs(point - timeSec);
    if (next < distance) { best = point; distance = next; }
  }
  return roundTime(best);
}

export function evaluateAutomation(points: AutomationPoint[], timeOffsetSec: number): number {
  if (!points.length) return 0;
  const sorted = points.slice().sort((a, b) => a.timeOffsetSec - b.timeOffsetSec);
  if (timeOffsetSec <= sorted[0].timeOffsetSec) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (timeOffsetSec >= last.timeOffsetSec) return last.value;
  for (let index = 0; index < sorted.length - 1; index++) {
    const a = sorted[index], b = sorted[index + 1];
    if (timeOffsetSec < a.timeOffsetSec || timeOffsetSec > b.timeOffsetSec) continue;
    if (a.curve === 'step') return a.value;
    const span = Math.max(0.0001, b.timeOffsetSec - a.timeOffsetSec);
    let t = clamp((timeOffsetSec - a.timeOffsetSec) / span, 0, 1);
    if (a.curve === 'ease') t = t * t * (3 - 2 * t);
    return a.value + (b.value - a.value) * t;
  }
  return last.value;
}

export function createChoreographyFromAnalysis(
  timeline: EditorTimeline,
  analysis: TrackAnalysis,
  idPrefix = 'generated'
): EditorTimeline {
  const grid = buildEffectiveBeatGrid(analysis, 1, undefined, 'dynamic');
  const choreography = buildMusicalChoreography(analysis, grid);
  const markers: EditorClip[] = [];
  const automation: EditorClip[] = [];
  const downbeats = grid.downbeats.length ? grid.downbeats : [0];
  for (let index = 0; index < downbeats.length; index += 4) {
    const startSec = downbeats[index];
    const endSec = downbeats[index + 4] ?? Math.min(analysis.durationSec, startSec + 8);
    if (endSec - startSec < MIN_CLIP_SEC) continue;
    const sample = getMusicalChoreographyAt(choreography, (startSec + endSec) * 0.5);
    if (!sample) continue;
    const durationSec = roundTime(endSec - startSec);
    markers.push({
      id: `${idPrefix}-phrase-${index / 4 + 1}`, type: 'choreography',
      name: sample.kind.toUpperCase(), phraseKind: sample.kind,
      startSec: roundTime(startSec), durationSec, intensity: sample.intensity, tension: sample.tension,
      generated: true, enabled: true,
    });
    const definitions: Array<{ target: AutomationTarget; from: number; to: number }> = [
      { target: 'complexity', from: clamp(sample.intensity * 0.52, 0.12, 0.9), to: clamp(sample.intensity * 0.72 + sample.tension * 0.2, 0.18, 1) },
      { target: 'glow', from: clamp(sample.high * 0.4, 0.08, 0.6), to: clamp(sample.tension * 0.78, 0.12, 0.9) },
      { target: 'persistence', from: clamp(0.12 + sample.low * 0.22, 0.08, 0.5), to: clamp(0.18 + sample.mid * 0.36, 0.12, 0.7) },
    ];
    for (const definition of definitions) {
      const clip: AutomationEditorClip = {
        id: `${idPrefix}-${definition.target}-${index / 4 + 1}`,
        type: 'automation',
        name: `${definition.target.toUpperCase()} · ${sample.kind}`,
        startSec: roundTime(startSec), durationSec,
        target: definition.target, generated: true, enabled: true,
        points: [
          { timeOffsetSec: 0, value: definition.from, curve: 'ease' },
          { timeOffsetSec: durationSec, value: definition.to, curve: 'linear' },
        ],
      };
      automation.push(clip);
    }
  }
  const updated = timeline.tracks.map((track) => {
    if (track.kind === 'choreography') return { ...track, clips: [...track.clips.filter((clip) => clip.type !== 'choreography' || !clip.generated), ...markers] };
    if (track.kind === 'automation') return { ...track, clips: [...track.clips.filter((clip) => clip.type !== 'automation' || !clip.generated), ...automation] };
    return track;
  });
  const transitionPlan = createFirstDropTransition(
    timeline,
    analysis,
    grid.downbeats,
    `analysis-${Math.round(analysis.durationSec * 1000)}`,
  );
  const updatedTracks = transitionPlan.tracks.map((track) => {
    const generatedTrack = updated.find((candidate) => candidate.id === track.id);
    return generatedTrack && (track.kind === 'choreography' || track.kind === 'automation')
      ? generatedTrack
      : track;
  });
  return {
    ...timeline,
    durationSec: Math.max(timeline.durationSec, analysis.durationSec),
    tracks: updatedTracks,
    transitions: transitionPlan.transitions,
  };
}

export function resolveEditorFrame(
  basePatch: StudioPatch,
  timeline: EditorTimeline,
  timeSec: number
): ResolvedEditorFrame {
  return resolveCompiledEditorFrame(basePatch, compileEditorTimeline(timeline), timeSec);
}
