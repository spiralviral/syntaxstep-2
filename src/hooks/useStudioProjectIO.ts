import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { SyntaxstepAudioEngine } from '../audio/engine';
import { clonePatch } from '../data/presets';
import type { AppView, StudioPatch, TrackAnalysis, TrackReactiveSettings } from '../types';
import { normalizePatch } from '../utils/normalizePatch';
import type { EditorTimeline } from '../editor/types';
import { createDefaultEditorTimeline, normalizeEditorTimeline } from '../editor/timeline';
import {
  createEmbeddedTrackAsset,
  createSchemataProject,
  restoreEmbeddedTrackAsset,
  serializeSchemataProject,
  type SchemataProject,
} from '../utils/schemataProject';

interface ProjectTrackState {
  trackFile: File | null;
  trackAnalysis: TrackAnalysis | null;
  trackSettings: TrackReactiveSettings;
  handleClearTrack: () => void;
  handleUpdateTrackSettings: (next: Partial<TrackReactiveSettings>) => void;
  handleRestoreTrack: (file: File, analysis: TrackAnalysis) => Promise<void>;
}

interface UseStudioProjectIOArgs {
  patch: StudioPatch;
  customPresets: StudioPatch[];
  bpmLocked: boolean;
  editorTimeline: EditorTimeline;
  track: ProjectTrackState;
  engineRef: MutableRefObject<SyntaxstepAudioEngine | null>;
  saveBlob: (blob: Blob, fileName: string) => Promise<'folder' | 'downloads'>;
  setPatch: Dispatch<SetStateAction<StudioPatch>>;
  setCustomPresets: Dispatch<SetStateAction<StudioPatch[]>>;
  setBpmLocked: Dispatch<SetStateAction<boolean>>;
  setEditorTimeline: Dispatch<SetStateAction<EditorTimeline>>;
  setView: Dispatch<SetStateAction<AppView>>;
}

/** Keeps .schemata serialization and restoration outside the main view composition. */
export function useStudioProjectIO({
  patch,
  customPresets,
  bpmLocked,
  editorTimeline,
  track,
  engineRef,
  saveBlob,
  setPatch,
  setCustomPresets,
  setBpmLocked,
  setEditorTimeline,
  setView,
}: UseStudioProjectIOArgs) {
  const handleSaveProjectFile = useCallback(async () => {
    const trackAsset = track.trackFile && track.trackAnalysis
      ? await createEmbeddedTrackAsset(track.trackFile, track.trackAnalysis)
      : undefined;
    const project = createSchemataProject({
      patch: clonePatch(patch),
      customPresets: customPresets.map(clonePatch),
      bpmLocked,
      trackSettings: { ...track.trackSettings },
      editorTimeline: normalizeEditorTimeline(editorTimeline),
      ...(trackAsset ? { trackAsset } : {}),
    });
    const content = serializeSchemataProject(project);
    const blob = new Blob([content], { type: 'application/vnd.schemata+json' });
    const stem = patch.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';
    return saveBlob(blob, `${stem}.schemata`);
  }, [patch, customPresets, bpmLocked, editorTimeline, track.trackSettings, track.trackFile, track.trackAnalysis, saveBlob]);

  const handleLoadProjectFile = useCallback(async (projectFile: SchemataProject) => {
    engineRef.current?.stop();
    track.handleClearTrack();
    setCustomPresets(projectFile.project.customPresets.map(normalizePatch));
    setPatch(normalizePatch(projectFile.project.patch));
    setBpmLocked(projectFile.project.bpmLocked);
    setEditorTimeline(normalizeEditorTimeline(projectFile.project.editorTimeline ?? createDefaultEditorTimeline(projectFile.project.patch.exportConfig.durationSec || 15, projectFile.project.patch, Boolean(projectFile.project.trackAsset))));
    track.handleUpdateTrackSettings(projectFile.project.trackSettings);
    setView('stage');

    if (projectFile.project.trackAsset) {
      const restored = restoreEmbeddedTrackAsset(projectFile.project.trackAsset);
      await track.handleRestoreTrack(restored.file, restored.analysis);
    }
  }, [
    engineRef,
    track.handleClearTrack,
    track.handleUpdateTrackSettings,
    track.handleRestoreTrack,
    setCustomPresets,
    setPatch,
    setBpmLocked,
    setEditorTimeline,
    setView,
  ]);

  return { handleSaveProjectFile, handleLoadProjectFile };
}
