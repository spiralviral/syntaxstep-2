import { MutableRefObject, useCallback, useEffect, useRef, useState } from 'react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import { DEFAULT_TRACK_SETTINGS, SyntaxstepTrackPlayer } from '../audio/trackPlayer';
import {
  AudioSourceMode,
  StudioPatch,
  TrackAnalysis,
  TrackReactiveSettings,
} from '../types';

export interface UseTrackControllerArgs {
  engineRef: MutableRefObject<SyntaxstepAudioEngine | null>;
  setIsPlaying: (v: boolean) => void;
  onSyncPatchBpm: (bpm: number) => void;
}

export function useTrackController({
  engineRef,
  setIsPlaying,
  onSyncPatchBpm,
}: UseTrackControllerArgs) {
  const [sourceMode, setSourceMode] = useState<AudioSourceMode>('synth');
  const [trackAnalysis, setTrackAnalysis] = useState<TrackAnalysis | null>(null);
  const [trackSettings, setTrackSettings] = useState<TrackReactiveSettings>({
    ...DEFAULT_TRACK_SETTINGS,
  });
  const [isTrackPlaying, setIsTrackPlaying] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStage, setAnalysisStage] = useState('');
  const [trackError, setTrackError] = useState<string | null>(null);

  const trackPlayerRef = useRef<SyntaxstepTrackPlayer | null>(null);
  if (!trackPlayerRef.current && engineRef.current) {
    trackPlayerRef.current = new SyntaxstepTrackPlayer(engineRef.current);
  }

  const sourceModeRef = useRef(sourceMode);
  sourceModeRef.current = sourceMode;
  const uploadGenRef = useRef(0);
  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    trackPlayerRef.current?.setOnEnded(() => {
      setIsTrackPlaying(false);
      if (sourceModeRef.current === 'track') setIsPlaying(false);
    });
    return () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      trackPlayerRef.current?.dispose();
    };
  }, [setIsPlaying]);

  const togglePlay = useCallback(() => {
    const engine = engineRef.current!;
    const tp = trackPlayerRef.current!;
    if (sourceMode === 'track') {
      if (tp.getIsPlaying()) {
        tp.pause();
        setIsTrackPlaying(false);
        setIsPlaying(false);
      } else if (tp.hasTrack()) {
        engine.stop();
        tp.play();
        setIsTrackPlaying(true);
        setIsPlaying(true);
      }
      return;
    }
    if (sourceMode === 'hybrid') {
      const active = engine.getIsPlaying() || tp.getIsPlaying();
      if (active) {
        engine.stop();
        tp.pause();
        setIsTrackPlaying(false);
        setIsPlaying(false);
      } else {
        engine.start();
        if (tp.hasTrack()) {
          tp.play();
          setIsTrackPlaying(true);
        }
        setIsPlaying(true);
      }
      return;
    }
    if (engine.getIsPlaying()) {
      engine.stop();
      setIsPlaying(false);
    } else {
      engine.start();
      setIsPlaying(true);
    }
  }, [engineRef, setIsPlaying, sourceMode]);

  const startAudioForExport = useCallback(() => {
    const engine = engineRef.current!;
    const tp = trackPlayerRef.current!;
    if (sourceMode === 'track' && tp.hasTrack()) {
      if (engine.getIsPlaying()) engine.stop();
      if (!tp.getIsPlaying()) {
        tp.play(0);
        setIsTrackPlaying(true);
      }
      setIsPlaying(true);
    } else if (sourceMode === 'hybrid') {
      if (!engine.getIsPlaying()) engine.start(true);
      if (tp.hasTrack() && !tp.getIsPlaying()) {
        tp.play(0);
        setIsTrackPlaying(true);
      }
      setIsPlaying(true);
    } else {
      if (tp.getIsPlaying()) {
        tp.pause();
        setIsTrackPlaying(false);
      }
      if (!engine.getIsPlaying()) engine.start(true);
      setIsPlaying(true);
    }
  }, [engineRef, setIsPlaying, sourceMode]);

  const handleSourceModeChange = useCallback(
    (next: AudioSourceMode) => {
      const engine = engineRef.current!;
      const tp = trackPlayerRef.current!;

      // Capture state & playback position BEFORE altering either audio source
      const wasSynthPlaying = engine.getIsPlaying();
      const wasTrackPlaying = tp.getIsPlaying();
      const wasAnyPlaying = wasSynthPlaying || wasTrackPlaying;
      const trackPosition = tp.getCurrentTime();

      setSourceMode(next);

      if (next === 'synth') {
        if (wasTrackPlaying) tp.pause();
        setIsTrackPlaying(false);
        if (wasAnyPlaying && !wasSynthPlaying) {
          engine.start();
        }
        setIsPlaying(wasAnyPlaying);
      } else if (next === 'track') {
        if (wasSynthPlaying) engine.stop();
        if (tp.hasTrack() && wasAnyPlaying) {
          if (!wasTrackPlaying) {
            tp.play(trackPosition);
          }
          setIsTrackPlaying(true);
          setIsPlaying(true);
        } else {
          setIsTrackPlaying(false);
          setIsPlaying(false);
        }
      } else {
        // Hybrid: keep both active if playback was running without resetting track position
        if (wasAnyPlaying) {
          if (!wasSynthPlaying) engine.start();
          if (tp.hasTrack() && !wasTrackPlaying) {
            tp.play(trackPosition);
            setIsTrackPlaying(true);
          } else {
            setIsTrackPlaying(wasTrackPlaying);
          }
          setIsPlaying(true);
        } else {
          setIsTrackPlaying(false);
          setIsPlaying(false);
        }
      }
    },
    [engineRef, setIsPlaying]
  );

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
      // Invalidate any earlier in-flight upload/analysis before starting a new one
      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;
      const gen = ++uploadGenRef.current;

      setTrackError(null);
      setIsAnalyzing(true);
      setAnalysisProgress(4);
      setAnalysisStage('Reading audio file');
      try {
        const result = await trackPlayerRef.current!.loadFile(
          file,
          (pct, stage) => {
            if (gen !== uploadGenRef.current || controller.signal.aborted) return;
            setAnalysisProgress(pct);
            setAnalysisStage(stage);
          },
          controller.signal
        );
        if (gen !== uploadGenRef.current || controller.signal.aborted) return;
        setTrackAnalysis(result);
        setSourceMode('track');
        engineRef.current?.stop();
        trackPlayerRef.current!.play(0);
        setIsTrackPlaying(true);
        setIsPlaying(true);
        onSyncPatchBpm(Math.round(result.bpm));
      } catch (err) {
        if (
          gen !== uploadGenRef.current ||
          controller.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        setTrackError('Could not decode this audio file. Try MP3, WAV, OGG, FLAC, or M4A.');
      } finally {
        if (gen === uploadGenRef.current) {
          uploadAbortRef.current = null;
          setIsAnalyzing(false);
        }
      }
    },
    [engineRef, onSyncPatchBpm, setIsPlaying]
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
    setIsTrackPlaying(false);
    setTrackError(null);
    if (sourceMode === 'track' || sourceMode === 'hybrid') {
      setSourceMode('synth');
      setIsPlaying(engineRef.current?.getIsPlaying() ?? false);
    }
  }, [engineRef, setIsPlaying, sourceMode]);

  const handleToggleTrackPlay = useCallback(() => {
    const tp = trackPlayerRef.current!;
    if (!tp.hasTrack()) return;
    if (tp.getIsPlaying()) {
      tp.pause();
      setIsTrackPlaying(false);
      if (sourceMode === 'track') setIsPlaying(false);
    } else {
      if (sourceMode === 'track') engineRef.current?.stop();
      tp.play();
      setIsTrackPlaying(true);
      setIsPlaying(true);
    }
  }, [engineRef, setIsPlaying, sourceMode]);

  const handleStopTrack = useCallback(() => {
    trackPlayerRef.current?.stop();
    setIsTrackPlaying(false);
    if (sourceMode === 'track') setIsPlaying(false);
  }, [setIsPlaying, sourceMode]);

  const handleUpdateTrackSettings = useCallback((next: Partial<TrackReactiveSettings>) => {
    // Keep the imperative audio player in sync outside React's pure state updater.
    trackPlayerRef.current?.updateSettings(next);
    setTrackSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const handleSeekTrack = useCallback((sec: number) => {
    trackPlayerRef.current?.seek(sec);
  }, []);

  return {
    trackPlayerRef,
    sourceMode,
    trackAnalysis,
    trackSettings,
    isTrackPlaying,
    isAnalyzing,
    analysisProgress,
    analysisStage,
    trackError,
    togglePlay,
    startAudioForExport,
    handleSourceModeChange,
    handleUploadFile,
    handleCancelAnalysis,
    handleClearTrack,
    handleToggleTrackPlay,
    handleStopTrack,
    handleUpdateTrackSettings,
    handleSeekTrack,
  };
}

export type PatchBpmUpdater = (bpm: StudioPatch['bpm']) => void;
