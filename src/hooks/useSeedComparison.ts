import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import corpusData from '../../benchmarks/seed-quality/corpus.v1.json';
import {
  ComparisonPlayback,
  SeedPreviewController,
  audioOwnership,
  buildCandidatePatch,
  buildComparisonAssessment,
  createComparisonSession,
  createDefaultScores,
  defaultAudioAssetStore,
  deleteComparisonSession,
  loadSavedComparisonSessions,
  recordHeardInterval,
  renderAndStoreCandidateAsset,
  revealBlindAssignment,
  saveComparisonSession,
  validateComparisonSubmission,
  type BenchmarkCorpus,
  type CandidateSlot,
  type ComparisonCandidateState,
  type ComparisonPlaybackSnapshot,
  type ComparisonReviewMode,
  type ComparisonSessionRecord,
  type PreviewPlaybackMode,
  type ScoreDimension,
} from '../benchmark';

export const GOLDEN_CORPUS = corpusData as unknown as BenchmarkCorpus;

export function makeCandidateState(slot: CandidateSlot, seed: string, genreId: string): ComparisonCandidateState {
  return {
    candidateId: `${slot}:${genreId}:${seed}`,
    slot,
    status: 'not-rendered',
    progress: 0,
    error: null,
    asset: null,
    bpm: 120,
    excerptBars: 8,
    totalBars: 16,
    sectionNames: [],
  };
}

export function useSeedComparison() {
  const initialGenre = GOLDEN_CORPUS.genres[0].genreId;
  const initialSeed = GOLDEN_CORPUS.genres[0].seeds[0];

  const [selectedGenre, setSelectedGenre] = useState(initialGenre);
  const [selectedSeed, setSelectedSeed] = useState(initialSeed);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [savedSessions, setSavedSessions] = useState<ComparisonSessionRecord[]>(() =>
    loadSavedComparisonSessions()
  );
  const [session, setSession] = useState<ComparisonSessionRecord>(() =>
    createComparisonSession({ genreId: initialGenre, seed: initialSeed, playbackMode: 'excerpt-8bar' })
  );
  const [stateA, setStateA] = useState<ComparisonCandidateState>(() =>
    makeCandidateState('A', initialSeed, initialGenre)
  );
  const [stateB, setStateB] = useState<ComparisonCandidateState>(() =>
    makeCandidateState('B', initialSeed, initialGenre)
  );
  const [scoresA, setScoresA] = useState<Record<ScoreDimension, number>>(() => createDefaultScores(3));
  const [scoresB, setScoresB] = useState<Record<ScoreDimension, number>>(() => createDefaultScores(3));
  const [preference, setPreference] = useState<'A' | 'B' | 'tie'>('tie');
  const [notes, setNotes] = useState('');
  const [liveSlot, setLiveSlot] = useState<CandidateSlot | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const playbackRef = useRef<ComparisonPlayback | null>(null);
  if (!playbackRef.current) playbackRef.current = new ComparisonPlayback();
  const previewRef = useRef<SeedPreviewController | null>(null);
  if (!previewRef.current) previewRef.current = new SeedPreviewController();
  const abortRef = useRef<Record<CandidateSlot, { aborted: boolean } | null>>({ A: null, B: null });

  const [snap, setSnap] = useState<ComparisonPlaybackSnapshot>(() =>
    playbackRef.current!.getSnapshot()
  );

  const genreSpec = useMemo(
    () => GOLDEN_CORPUS.genres.find((g) => g.genreId === selectedGenre) ?? GOLDEN_CORPUS.genres[0],
    [selectedGenre]
  );

  useEffect(() => {
    const playback = playbackRef.current!;
    const preview = previewRef.current!;

    const unsubSnap = playback.subscribe(setSnap);
    const unsubSeg = playback.onHeardSegment((slot, startSec, endSec, completed) => {
      setSession((prev) => {
        const asset = slot === 'A' ? prev.assetA : prev.assetB;
        if (!asset) return prev;
        const current = slot === 'A' ? prev.listeningA : prev.listeningB;
        const nextCov = recordHeardInterval(current, startSec, endSec, asset.durationSeconds, {
          completedRun: completed,
        });
        return slot === 'A' ? { ...prev, listeningA: nextCov } : { ...prev, listeningB: nextCov };
      });
    });

    const unregister = audioOwnership.register('comparison', () => {
      playback.pause();
      preview.stop();
      setLiveSlot(null);
    });

    return () => {
      unsubSnap();
      unsubSeg();
      unregister();
      if (abortRef.current.A) abortRef.current.A.aborted = true;
      if (abortRef.current.B) abortRef.current.B.aborted = true;
      preview.dispose();
      playback.dispose();
    };
  }, []);

  const persistSession = useCallback((next: ComparisonSessionRecord) => {
    setSession(next);
    saveComparisonSession(next);
    setSavedSessions(loadSavedComparisonSessions());
  }, []);

  const stopAll = useCallback(() => {
    playbackRef.current?.stop();
    previewRef.current?.stop();
    setLiveSlot(null);
  }, []);

  const startNewSession = useCallback((genreId: string, seed: string, playbackMode: PreviewPlaybackMode) => {
    stopAll();
    playbackRef.current?.clearSlot('A');
    playbackRef.current?.clearSlot('B');
    setErrorBanner(null);

    const next = createComparisonSession({ genreId, seed, playbackMode });
    setSession(next);
    setStateA(makeCandidateState('A', seed, genreId));
    setStateB(makeCandidateState('B', seed, genreId));
    setScoresA(createDefaultScores(3));
    setScoresB(createDefaultScores(3));
    setPreference('tie');
    setNotes('');
  }, [stopAll]);

  const renderAndPlay = useCallback(async (slot: CandidateSlot, autoPlay = true) => {
    setErrorBanner(null);
    previewRef.current?.stop();
    setLiveSlot(null);
    if (abortRef.current[slot]) abortRef.current[slot]!.aborted = true;
    const signal = { aborted: false };
    abortRef.current[slot] = signal;

    const version = slot === 'A' ? session.blind.aVersion : session.blind.bVersion;
    const setSt = slot === 'A' ? setStateA : setStateB;
    setSt((prev) => ({ ...prev, status: 'rendering', progress: 0.05, error: null }));

    try {
      const res = await renderAndStoreCandidateAsset({
        genreId: session.genreId,
        seed: session.seed,
        version,
        playbackMode: session.playbackMode,
        excerptBars: session.excerptBars,
        sectionIndex,
        sampleRate: 48000,
        bitDepth: 24,
        store: defaultAudioAssetStore,
        signal,
        onProgress: (info) => {
          if (!signal.aborted) setSt((prev) => ({ ...prev, progress: info.fraction }));
        },
      });
      if (signal.aborted) return;

      await playbackRef.current!.loadSlotWav(slot, res.wavBytes, {
        lufs: res.asset.integratedLoudness,
        truePeak: res.asset.truePeak,
      });

      setSt((prev) => ({
        ...prev,
        status: 'ready',
        progress: 1,
        error: null,
        asset: res.asset,
        bpm: res.bpm,
        totalBars: res.totalBars,
        excerptBars: res.excerptBars,
        sectionNames: res.sectionNames,
      }));

      setSession((prev) => {
        const updated: ComparisonSessionRecord =
          slot === 'A'
            ? { ...prev, assetA: res.asset, listeningA: { ...prev.listeningA, durationSec: res.asset.durationSeconds } }
            : { ...prev, assetB: res.asset, listeningB: { ...prev.listeningB, durationSec: res.asset.durationSeconds } };
        saveComparisonSession(updated);
        setSavedSessions(loadSavedComparisonSessions());
        return updated;
      });

      if (autoPlay) playbackRef.current!.play(slot, 0);
    } catch (err) {
      if (signal.aborted) {
        setSt((prev) => ({ ...prev, status: 'not-rendered', progress: 0, error: null }));
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      setSt((prev) => ({ ...prev, status: 'failed', progress: 0, error: message }));
    } finally {
      if (abortRef.current[slot] === signal) abortRef.current[slot] = null;
    }
  }, [sectionIndex, session.blind.aVersion, session.blind.bVersion, session.excerptBars, session.genreId, session.playbackMode, session.seed]);

  const cancelRender = useCallback((slot: CandidateSlot) => {
    const sig = abortRef.current[slot];
    if (sig) sig.aborted = true;
  }, []);

  const livePreview = useCallback((slot: CandidateSlot) => {
    playbackRef.current?.stop();
    const version = slot === 'A' ? session.blind.aVersion : session.blind.bVersion;
    const patch = buildCandidatePatch(session.genreId, session.seed, version);
    previewRef.current!.loadSnapshot(patch, {
      excerptBars: session.excerptBars,
      loop: snap.loop,
      onEnded: () => setLiveSlot(null),
    });
    setLiveSlot(slot);
    previewRef.current!.play(true);
  }, [session.blind.aVersion, session.blind.bVersion, session.excerptBars, session.genreId, session.seed, snap.loop]);

  const playRendered = useCallback((slot: CandidateSlot) => {
    previewRef.current?.stop();
    setLiveSlot(null);
    playbackRef.current!.play(slot);
  }, []);

  const seekSlot = useCallback((slot: CandidateSlot, sec: number) => {
    if (playbackRef.current!.getSnapshot().activeSlot !== slot) {
      playbackRef.current!.switchSlot(slot);
    }
    playbackRef.current!.seek(sec);
  }, []);

  const reopenSession = useCallback(async (rec: ComparisonSessionRecord) => {
    stopAll();
    setErrorBanner(null);
    setSelectedGenre(rec.genreId);
    setSelectedSeed(rec.seed);
    setSession(rec);
    setScoresA(rec.assessment?.scoresA ?? createDefaultScores(3));
    setScoresB(rec.assessment?.scoresB ?? createDefaultScores(3));
    setPreference(rec.assessment?.preference ?? 'tie');
    setNotes(rec.assessment?.notes ?? '');

    for (const slot of ['A', 'B'] as const) {
      const asset = slot === 'A' ? rec.assetA : rec.assetB;
      const setSt = slot === 'A' ? setStateA : setStateB;
      if (!asset) {
        playbackRef.current?.clearSlot(slot);
        setSt(makeCandidateState(slot, rec.seed, rec.genreId));
        continue;
      }
      const stored = await defaultAudioAssetStore.get(asset.audioBlobKey);
      if (!stored) {
        playbackRef.current?.clearSlot(slot);
        setSt({
          ...makeCandidateState(slot, rec.seed, rec.genreId),
          status: 'failed',
          error: 'Stored WAV asset not found in local store. Click Retry Render.',
        });
        continue;
      }
      await playbackRef.current!.loadSlotWav(slot, stored.bytes, {
        lufs: stored.meta.integratedLoudness,
        truePeak: stored.meta.truePeak,
      });
      setSt({ ...makeCandidateState(slot, rec.seed, rec.genreId), status: 'ready', progress: 1, asset: stored.meta });
    }
  }, [stopAll]);

  const submitAssessment = useCallback(() => {
    const check = validateComparisonSubmission({
      assetA: session.assetA,
      assetB: session.assetB,
      listeningA: session.listeningA,
      listeningB: session.listeningB,
      playbackMode: session.playbackMode,
      scoresA,
      scoresB,
      preference,
    });
    if (!check.valid) {
      setErrorBanner(check.errors.join(' '));
      return;
    }
    setErrorBanner(null);
    const assessment = buildComparisonAssessment({
      sessionId: session.sessionId,
      seed: session.seed,
      genreId: session.genreId,
      listenerId: 'local-listener',
      reviewMode: snap.reviewMode,
      scoresA,
      scoresB,
      preference,
      notes,
      listeningA: session.listeningA,
      listeningB: session.listeningB,
    });
    persistSession({ ...session, blind: revealBlindAssignment(session.blind), assessment });
  }, [notes, persistSession, preference, scoresA, scoresB, session, snap.reviewMode]);

  const deleteSession = useCallback((sessionId: string) => {
    deleteComparisonSession(sessionId);
    setSavedSessions(loadSavedComparisonSessions());
  }, []);

  const setReviewMode = useCallback((mode: ComparisonReviewMode) => {
    playbackRef.current!.setReviewMode(mode);
    setSession((prev) => ({ ...prev, reviewMode: mode }));
  }, []);

  const toggleLoop = useCallback(() => {
    const next = !playbackRef.current!.getSnapshot().loop;
    playbackRef.current!.setLoop(next);
    previewRef.current?.setLoop(next);
  }, []);

  return {
    selectedGenre,
    selectedSeed,
    sectionIndex,
    genreSpec,
    savedSessions,
    session,
    stateA,
    stateB,
    scoresA,
    scoresB,
    preference,
    notes,
    liveSlot,
    errorBanner,
    snap,
    playback: playbackRef.current!,
    setSelectedGenre,
    setSelectedSeed,
    setSectionIndex,
    setScoresA,
    setScoresB,
    setPreference,
    setNotes,
    startNewSession,
    renderAndPlay,
    cancelRender,
    livePreview,
    playRendered,
    seekSlot,
    stopAll,
    reopenSession,
    submitAssessment,
    deleteSession,
    setReviewMode,
    toggleLoop,
  };
}
