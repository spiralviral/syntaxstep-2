import { MutableRefObject, useCallback, useEffect, useRef, useSyncExternalStore, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { DEFAULT_TRACK_SETTINGS, SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { AudioTransportController } from '../audio/transportController';
import {
  StudioPatch,
  TrackAnalysis,
  TrackReactiveSettings,
} from '../types';

export interface UseTrackControllerArgs {
  engineRef: MutableRefObject<SyntaxstepAudioEngine | null>;
  onSyncPatchBpm: (bpm: number) => void;
}

export function useTrackController({
  engineRef,
  onSyncPatchBpm,
}: UseTrackControllerArgs) {
  const trackPlayerRef = useRef<SyntaxstepTrackPlayer | null>(null);
  if (!trackPlayerRef.current && engineRef.current) {
    trackPlayerRef.current = new SyntaxstepTrackPlayer(engineRef.current);
  }

  const transportRef = useRef<AudioTransportController | null>(null);
  if (!transportRef.current && engineRef.current && trackPlayerRef.current) {
    transportRef.current = new AudioTransportController(
      engineRef.current,
      trackPlayerRef.current
    );
  }
  if (!transportRef.current) {
    throw new Error('The audio transport could not initialise without an audio engine.');
  }
  const transport = transportRef.current;
  const transportState = useSyncExternalStore(
    transport.subscribe,
    transport.getSnapshot,
    transport.getSnapshot
  );

  const [trackAnalysis, setTrackAnalysis] = useState<TrackAnalysis | null>(null);
  const [trackSettings, setTrackSettings] = useState<TrackReactiveSettings>({
    ...DEFAULT_TRACK_SETTINGS,
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStage, setAnalysisStage] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);

  const uploadGenRef = useRef(0);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    trackPlayerRef.current?.setOnEnded(transport.handleTrackEnded);
    return () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      trackPlayerRef.current?.setOnEnded(undefined);
      trackPlayerRef.current?.dispose();
    };
  }, [transport]);

  const handleCancelAnalysis = useCallback(() => {
    uploadGenRef.current += 1;
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setIsAnalyzing(false);
    setAnalysisProgress(0);
    setAnalysisStage('');
  }, []);

  const handleUploadFile = useCallback(
    async (file: File) => {
      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;
      const gen = ++uploadGenRef.current;

      setTrackError(null);
      setIsAnalyzing(true);
      setAnalysisProgress(4);
      setAnalysisStage('Reading audio file');
      let failedStage = 'Reading audio file';
      try {
        const result = await trackPlayerRef.current!.loadFile(
          file,
          (pct, stage) => {
            if (gen !== uploadGenRef.current || controller.signal.aborted) return;
            failedStage = stage;
            setAnalysisProgress(pct);
            setAnalysisStage(stage);
          },
          controller.signal
        );
        if (gen !== uploadGenRef.current || controller.signal.aborted) return;
        setTrackAnalysis(result);
        transport.handleTrackLoaded();
        onSyncPatchBpm(Math.round(result.bpm));
      } catch (err) {
        if (
          gen !== uploadGenRef.current ||
          controller.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[Schemata] Audio upload failed during "${failedStage}" for "${file.name}" (${file.type || 'unknown MIME type'}, ${file.size} bytes):`, err);
        setTrackError(`Audio upload failed during ${failedStage}: ${message}`);
      } finally {
        if (gen === uploadGenRef.current) {
          uploadAbortRef.current = null;
          setIsAnalyzing(false);
        }
      }
    },
    [onSyncPatchBpm, transport]
  );

  const handleClearTrack = useCallback(() => {
    uploadGenRef.current += 1;
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setIsAnalyzing(false);
    setAnalysisProgress(0);
    setAnalysisStage('');
    trackPlayerRef.current?.clear();
    setTrackAnalysis(null);
    setTrackError(null);
    transport.handleTrackCleared();
  }, [transport]);

  const handleUpdateTrackSettings = useCallback((next: Partial<TrackReactiveSettings>) => {
    trackPlayerRef.current?.updateSettings(next);
    setTrackSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const handleSeekTrack = useCallback((sec: number) => {
    trackPlayerRef.current?.seek(sec);
  }, []);

  return {
    trackPlayerRef,
    ...transportState,
    trackAnalysis,
    trackSettings,
    isAnalyzing,
    analysisProgress,
    analysisStage,
    trackError,
    togglePlay: transport.togglePlay,
    startAudioForExport: transport.startForExport,
    startSynthForStudy: transport.startSynthForStudy,
    handleSourceModeChange: transport.setSourceMode,
    handleUploadFile,
    handleCancelAnalysis,
    handleClearTrack,
    handleToggleTrackPlay: transport.toggleTrackPlayback,
    handleStopTrack: transport.stopTrack,
    handleUpdateTrackSettings,
    handleSeekTrack,
  };
}

export type PatchBpmUpdater = (bpm: StudioPatch['bpm']) => void;
