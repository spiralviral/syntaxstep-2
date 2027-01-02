import type { TrackAnalysis, VisualMode } from '../types';
import type { EditorTimeline, EditorTrack, VisualEditorClip } from './types';

const SOURCE_MODE: VisualMode = 'truchet_tiles';
const DESTINATION_MODE: VisualMode = 'circuit_board';
const ALIGNMENT_TOLERANCE_SEC = 0.08;

export interface DropTransitionPlan {
  tracks: EditorTrack[];
  createdCount: number;
}

/** Adds the first 34 → 136 grid flip, snapped to the detected drop boundary. */
export function createFirstDropTransition(
  timeline: EditorTimeline,
  analysis: TrackAnalysis,
  downbeats: number[],
): DropTransitionPlan {
  const cleanedTracks = timeline.tracks.map((track) => track.kind === 'visual'
    ? {
      ...track,
      clips: track.clips.map((clip) => clip.type === 'visual' && clip.transitionIn?.generated
        ? { ...clip, transitionIn: undefined }
        : clip),
    }
    : track);
  const drops = analysis.drops.filter(Number.isFinite).slice().sort((a, b) => a - b);
  for (const track of cleanedTracks) {
    if (track.kind !== 'visual' || track.muted) continue;
    const clips = track.clips
      .filter((clip): clip is VisualEditorClip => clip.type === 'visual')
      .slice()
      .sort((a, b) => a.startSec - b.startSec);
    for (let index = 0; index < clips.length - 1; index++) {
      const from = clips[index];
      const to = clips[index + 1];
      if (from.visualMode !== SOURCE_MODE || to.visualMode !== DESTINATION_MODE) continue;
      const fromEnd = from.startSec + from.durationSec;
      const dropTime = drops.find((drop) =>
        Math.abs(drop - to.startSec) <= ALIGNMENT_TOLERANCE_SEC
        && Math.abs(drop - fromEnd) <= ALIGNMENT_TOLERANCE_SEC);
      if (dropTime === undefined || dropTime - from.startSec < 0.25) continue;
      const previousDownbeat = downbeats.filter((time) => time < dropTime - 0.001).pop();
      const startSec = Math.max(from.startSec, dropTime - 4, previousDownbeat ?? dropTime - 2);
      const durationSec = dropTime - startSec;
      if (durationSec < 0.1 || durationSec > 4) continue;
      const adjustedTracks = cleanedTracks.map((candidate) => {
        if (candidate.id !== track.id || candidate.kind !== 'visual') return candidate;
        return {
          ...candidate,
          clips: candidate.clips.map((clip) => {
            if (clip.id === from.id && clip.type === 'visual') {
              return { ...clip, durationSec: dropTime - from.startSec };
            }
            if (clip.id === to.id && clip.type === 'visual') {
              return {
                ...clip,
                startSec: dropTime,
                transitionIn: { kind: 'grid-flip' as const, durationSec, generated: true, finishOnDrop: true },
              };
            }
            return clip;
          }),
        };
      });
      return { tracks: adjustedTracks, createdCount: 1 };
    }
  }
  return { tracks: cleanedTracks, createdCount: 0 };
}
