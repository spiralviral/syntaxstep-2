import { useCallback, useEffect, useRef, useState } from 'react';
import { renderTimelineOffline } from '../audio/render/offlineRenderer';
import { loadLocalSampleBank } from '../audio/samples/loader';
import { CompositionAudioPlayer, type CompositionPlayerInfo } from '../audio/compositionPlayer';
import { generateFullSong } from '../composer/arrangement';
import { listCompositionGenreIds } from '../composer';
import type { SyntaxstepAudioEngine } from '../audio/engine';
import type { StudioPatch } from '../types';

export type CompositionRenderStatus = 'rendering' | 'ready' | 'error';

export interface GeneratedCompositionState {
  status: CompositionRenderStatus;
  progress: number;
  stage: string;
  info: CompositionPlayerInfo | null;
  error: string | null;
}

interface UseGeneratedCompositionArgs {
  audioEngine: SyntaxstepAudioEngine;
  patch: StudioPatch;
  bpmLocked: boolean;
}

export function useGeneratedComposition({
  audioEngine,
  patch,
  bpmLocked,
}: UseGeneratedCompositionArgs) {
  const playerRef = useRef<CompositionAudioPlayer | null>(null);
  if (!playerRef.current) playerRef.current = new CompositionAudioPlayer(audioEngine);

  const generationRef = useRef(0);
  const activeSignalRef = useRef<{ aborted: boolean } | null>(null);
  const [state, setState] = useState<GeneratedCompositionState>({
    status: 'rendering',
    progress: 0,
    stage: 'Preparing composition',
    info: null,
    error: null,
  });

  const genreIds = listCompositionGenreIds();
  const requestedGenre = patch.genre && genreIds.includes(patch.genre)
    ? patch.genre
    : 'house';
  const requestedSeed = patch.seed.trim() || 'SYNTAXSTEP-DEFAULT';
  const bpmOverride = bpmLocked
    ? Math.max(40, Math.min(240, Math.round(patch.bpm)))
    : undefined;

  const renderComposition = useCallback(async () => {
    const generation = ++generationRef.current;
    if (activeSignalRef.current) activeSignalRef.current.aborted = true;
    const signal = { aborted: false };
    activeSignalRef.current = signal;
    playerRef.current?.stop();

    setState({
      status: 'rendering',
      progress: 0.03,
      stage: 'Building musical composition',
      info: null,
      error: null,
    });

    // Give the studio a paint opportunity before the deterministic render.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    if (signal.aborted || generation !== generationRef.current) return;

    try {
      const song = generateFullSong(requestedGenre, requestedSeed, {
        lengthMode: 'standard',
        playbackMode: 'one-shot',
        bpm: bpmOverride,
      });
      setState((previous) => ({
        ...previous,
        progress: 0.12,
        stage: 'Decoding local sample bank',
      }));
      const sampleBank = await loadLocalSampleBank();
      if (signal.aborted || generation !== generationRef.current) return;
      setState((previous) => ({
        ...previous,
        progress: 0.18,
        stage: 'Rendering full arrangement',
      }));

      const rendered = renderTimelineOffline(song.timeline, {
        sampleRate: 48000,
        tailSec: 1.25,
        seed: requestedSeed,
        sampleBank,
        signal,
        onProgress: (fraction) => {
          if (signal.aborted || generation !== generationRef.current) return;
          setState((previous) => ({
            ...previous,
            progress: 0.18 + Math.max(0, Math.min(1, fraction)) * 0.72,
            stage: 'Rendering full arrangement',
          }));
        },
      });

      if (signal.aborted || generation !== generationRef.current) return;
      if (rendered.cancelled) throw new Error('Composition render was cancelled.');

      playerRef.current!.load(song, rendered);
      const info = playerRef.current!.getInfo();
      if (!info) throw new Error('Composition render completed without a playable timeline.');

      setState({
        status: 'ready',
        progress: 1,
        stage: 'Full composition ready',
        info,
        error: null,
      });
    } catch (cause) {
      if (signal.aborted || generation !== generationRef.current) return;
      const message = cause instanceof Error ? cause.message : String(cause);
      setState({
        status: 'error',
        progress: 0,
        stage: 'Composition failed',
        info: null,
        error: message,
      });
    } finally {
      if (activeSignalRef.current === signal) activeSignalRef.current = null;
    }
  }, [bpmOverride, requestedGenre, requestedSeed]);

  useEffect(() => {
    void renderComposition();
    return () => {
      if (activeSignalRef.current) activeSignalRef.current.aborted = true;
      generationRef.current += 1;
    };
  }, [renderComposition]);


  useEffect(() => () => {
    if (activeSignalRef.current) activeSignalRef.current.aborted = true;
    playerRef.current?.dispose();
  }, []);

  return {
    playerRef,
    state,
    renderComposition,
  };
}
