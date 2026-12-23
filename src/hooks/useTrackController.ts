import {
  MutableRefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { DEFAULT_TRACK_SETTINGS, SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import { AudioTransportController } from '../audio/transportController';
import type { CompositionAudioPlayer } from '../audio/compositionPlayer';
import type { AudioSourceMode, StudioPatch, TrackAnalysis, TrackReactiveSettings } from '../types';

export interface UseTrackControllerArgs {
  engineRef: MutableRefObject<SyntaxstepAudioEngine | null>;
  compositionPlayerRef?: MutableRefObject<CompositionAudioPlayer | null>;
  initialSourceMode?: AudioSourceMode;
}

export function useTrackController({
  engineRef,
  compositionPlayerRef,
  initialSourceMode = 'synth',
}: UseTrackControllerArgs) {
  const trackPlayerRef = useRef<SyntaxstepTrackPlayer | null>(null);
  if (!trackPlayerRef.current && engineRef.current) {
    trackPlayerRef.current = new SyntaxstepTrackPlayer(engineRef.current);
  }

  const transportRef = useRef<AudioTransportController | null>(null);
  if (!transportRef.current && engineRef.current && trackPlayerRef.current) {
    transportRef.current = new AudioTransportController(
      engineRef.current,
      trackPlayerRef.current,
      compositionPlayerRef?.current ?? undefined,
      initialSourceMode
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
  const [trackFile, setTrackFile] = useState<File | null>(null);
  const [trackSettings, setTrackSettings] = useState<TrackReactiveSettings>({
    ...DEFAULT_TRACK_SETTINGS,
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStage, setAnalysisStage] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);
  const [compositionPositionSec, setCompositionPositionSec] = useState(0);

  const uploadGenRef = useRef(0);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    trackPlayerRef.current?.setOnEnded(transport.handleTrackEnded);
    compositionPlayerRef?.current?.setOnEnded(transport.handleCompositionEnded);
    return () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      trackPlayerRef.current?.setOnEnded(undefined);
      compositionPlayerRef?.current?.setOnEnded(undefined);
      trackPlayerRef.current?.dispose();
    };
  }, [compositionPlayerRef, transport]);

  useEffect(() => {
    const player = compositionPlayerRef?.current;
    if (!player || transportState.sourceMode !== 'composition' || !transportState.isPlaying) {
      setCompositionPositionSec(player?.getCurrentTime() ?? 0);
      return;
    }
    const timer = window.setInterval(() => {
      setCompositionPositionSec(player.getCurrentTime());
    }, 50);
    return () => window.clearInterval(timer);
  }, [compositionPlayerRef, transportState.sourceMode, transportState.isPlaying]);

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
        setTrackFile(file);
        transport.handleTrackLoaded();
        const detectedBpms = result.tempoMap.map((point) => point.bpm);
        const hasVariableTempo = detectedBpms.length > 1 &&
          Math.max(...detectedBpms) - Math.min(...detectedBpms) >= 3.5;
        const nextTempoSettings = {
          tempoMode: hasVariableTempo ? 'pending' as const : 'flat' as const,
          flatBpm: result.tempoMap[0]?.bpm ?? result.bpm,
        };
        trackPlayerRef.current?.updateSettings(nextTempoSettings);
        setTrackSettings((prev) => ({ ...prev, ...nextTempoSettings }));
      } catch (err) {
        if (
          gen !== uploadGenRef.current ||
          controller.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        console.error(
          `[Schemata] Audio upload failed during "${failedStage}" for "${file.name}" (${file.type || 'unknown MIME type'}, ${file.size} bytes):`,
          err
        );
        setTrackError(`Audio upload failed during ${failedStage}: ${message}`);
      } finally {
        if (gen === uploadGenRef.current) {
          uploadAbortRef.current = null;
          setIsAnalyzing(false);
        }
      }
    },
    [transport]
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
    setTrackFile(null);
    setTrackError(null);
    transport.handleTrackCleared();
  }, [transport]);

  const handleUpdateTrackSettings = useCallback((next: Partial<TrackReactiveSettings>) => {
    trackPlayerRef.current?.updateSettings(next);
    setTrackSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const handleUpdateTempoMap = useCallback((tempoMap: TrackAnalysis['tempoMap']) => {
    const current = trackPlayerRef.current?.getAnalysis();
    if (!current) return;
    const next = tempoMap.map((point) => ({ ...point }));
    trackPlayerRef.current?.updateTempoMap(next);
    setTrackAnalysis({ ...current, tempoMap: next });
  }, []);

  const handleRestoreTrack = useCallback(async (file: File, analysis: TrackAnalysis) => {
    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    const gen = ++uploadGenRef.current;
    setTrackError(null);
    setIsAnalyzing(true);
    setAnalysisProgress(90);
    setAnalysisStage('Restoring saved audio and analysis');
    try {
      await trackPlayerRef.current!.restoreFile(file, analysis, controller.signal);
      if (gen !== uploadGenRef.current || controller.signal.aborted) return;
      setTrackAnalysis(analysis);
      setTrackFile(file);
      transport.handleTrackLoaded();
      setAnalysisProgress(100);
      setAnalysisStage('Project audio restored');
    } catch (err) {
      if (
        gen !== uploadGenRef.current ||
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError')
      ) return;
      const message = err instanceof Error ? err.message : String(err);
      setTrackError(`Could not restore embedded project audio: ${message}`);
      throw err;
    } finally {
      if (gen === uploadGenRef.current) {
        uploadAbortRef.current = null;
        setIsAnalyzing(false);
      }
    }
  }, [transport]);

  const handleSeekTrack = useCallback((sec: number) => {
    trackPlayerRef.current?.seek(sec);
  }, []);

  const handleSeekComposition = useCallback((sec: number) => {
    transport.seekComposition(sec);
    setCompositionPositionSec(compositionPlayerRef?.current?.getCurrentTime() ?? sec);
  }, [compositionPlayerRef, transport]);

  return {
    trackPlayerRef,
    ...transportState,
    trackAnalysis,
    trackFile,
    trackSettings,
    isAnalyzing,
    analysisProgress,
    analysisStage,
    trackError,
    isCompositionPlaying: transportState.sourceMode === 'composition' && transportState.isPlaying,
    compositionPositionSec,
    compositionInfo: compositionPlayerRef?.current?.getInfo() ?? null,
    togglePlay: transport.togglePlay,
    playPlayback: transport.playPlayback,
    pausePlayback: transport.pausePlayback,
    stopPlayback: transport.stopPlayback,
    startAudioForExport: transport.startForExport,
    startSynthForStudy: transport.startSynthForStudy,
    handleSourceModeChange: transport.setSourceMode,
    handleUploadFile,
    handleRestoreTrack,
    handleCancelAnalysis,
    handleClearTrack,
    handleToggleTrackPlay: transport.toggleTrackPlayback,
    handleStopTrack: transport.stopTrack,
    handleUpdateTrackSettings,
    handleUpdateTempoMap,
    handleSeekTrack,
    handleSeekComposition,
  };
}

export type PatchBpmUpdater = (bpm: StudioPatch['bpm']) => void;
