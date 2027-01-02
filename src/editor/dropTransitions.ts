import type { TrackAnalysis, VisualMode } from '../types';
import type { EditorTimeline, EditorTransition, EditorTrack, VisualEditorClip } from './types';

const SOURCE_MODE: VisualMode = 'truchet_tiles';
const DESTINATION_MODE: VisualMode = 'circuit_board';
const ALIGNMENT_TOLERANCE_SEC = 0.08;

export interface DropTransitionPlan {
  tracks: EditorTrack[];
  transitions: EditorTransition[];
}

/** Creates the first 34 → 136 grid flip only when adjacent clips already sit on a detected drop. */
export function createFirstDropTransition(
  timeline: EditorTimeline,
  analysis: TrackAnalysis,
  downbeats: number[],
  idPrefix: string,
): DropTransitionPlan {
  const transitions = (timeline.transitions ?? []).filter((transition) => !transition.generated);
  const drops = analysis.drops.filter(Number.isFinite).slice().sort((a, b) => a - b);
  for (const track of timeline.tracks) {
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
      const startSec = Math.max(from.startSec, previousDownbeat ?? dropTime - 2);
      if (dropTime - startSec < 0.25) continue;
      const adjustedTracks = timeline.tracks.map((candidate) => {
        if (candidate.id !== track.id || candidate.kind !== 'visual') return candidate;
        return {
          ...candidate,
          clips: candidate.clips.map((clip) => {
            if (clip.id === from.id && clip.type === 'visual') {
              return { ...clip, durationSec: dropTime - from.startSec };
            }
            if (clip.id === to.id && clip.type === 'visual') {
              return { ...clip, startSec: dropTime };
            }
            return clip;
          }),
        };
      });
      transitions.push({
        id: `${idPrefix}-grid-flip-34-136-${from.id}-${to.id}`,
        kind: 'grid-flip',
        fromClipId: from.id,
        toClipId: to.id,
        fromMode: from.visualMode,
        toMode: to.visualMode,
        fromSeed: from.seed,
        toSeed: to.seed,
        fromInverted: from.inverted,
        toInverted: to.inverted,
        startSec,
        endSec: dropTime,
        generated: true,
        finishOnDrop: true,
      });
      return { tracks: adjustedTracks, transitions };
    }
  }
  return { tracks: timeline.tracks, transitions };
}
