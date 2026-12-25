import { useCallback, useRef, useState } from 'react';
import type { StudioPatch } from '../types';
import { createDefaultEditorTimeline } from '../editor/timeline';
import type { EditorTimeline } from '../editor/types';

export function useVideoEditorSession(patch: StudioPatch) {
  const [timeline, setTimeline] = useState<EditorTimeline>(() =>
    createDefaultEditorTimeline(patch.exportConfig.durationSec || 15, patch)
  );
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const attachSourceAudio = useCallback((durationSec: number) => {
    setTimeline((previous) => {
      if (previous.tracks.some((track) => track.kind === 'audio' && track.clips.length > 0)) return previous;
      const duration = Math.max(previous.durationSec, Math.min(600, Math.max(1, durationSec)));
      const audioTrack = previous.tracks.find((track) => track.kind === 'audio');
      if (!audioTrack) return previous;
      return {
        ...previous,
        durationSec: duration,
        tracks: previous.tracks.map((track) => {
          if (track.id === audioTrack.id) return {
            ...track,
            clips: [{
              id: 'audio-source', name: 'Uploaded audio', type: 'audio', source: 'uploaded-audio',
              startSec: 0, durationSec, sourceOffsetSec: 0, enabled: true, locked: true,
            }],
          };
          if (track.kind === 'visual') return {
            ...track,
            clips: track.clips.map((clip) =>
              clip.startSec === 0 && Math.abs(clip.durationSec - previous.durationSec) < 0.01
                ? { ...clip, durationSec: duration }
                : clip
            ),
          };
          return track;
        }),
      };
    });
  }, []);

  return { timeline, setTimeline, timelineRef, attachSourceAudio };
}
