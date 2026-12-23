import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, Pause, Play, RefreshCw, Square } from 'lucide-react';
import { SyntaxstepAudioEngine } from '../audio/engine';
import {
  ALL_CHANNELS,
  CHANNEL_META,
  GENRE_PRESETS,
  GENRE_PROFILES,
  applySeedToPatch,
  clonePatch,
} from '../data/presets';
import type { StudioPatch } from '../types';
import { SeedComparisonPanel, type SeedCandidateId } from './SeedComparisonPanel';
import { WavExportButton } from './WavExportButton';

type PlaybackState = 'idle' | 'playing' | 'paused' | 'complete';

const GENRE_OPTIONS = [
  { id: 'hip-hop', code: 'HIPHOP', label: 'Hip-hop' },
  { id: 'ukg', code: 'UKG', label: 'UK Garage' },
  { id: 'house', code: 'HOUSE', label: 'House' },
  { id: 'dnb', code: 'DNB', label: 'Drum & Bass' },
  { id: 'psytrance', code: 'PSYTRANCE', label: 'Psytrance' },
] as const;

const DEFAULT_GENRE = 'ukg';
const DEFAULT_SEED = 'P0-UKG-001';
const PREVIEW_BARS = 8;
const PREVIEW_STEPS = PREVIEW_BARS * 16;

function buildSeedPatch(genreId: string, seed: string): StudioPatch {
  const base = GENRE_PRESETS.find((preset) => preset.id === `${genreId}-01`);
  if (!base) throw new Error(`No starting preset exists for genre "${genreId}".`);
  return applySeedToPatch(clonePatch(base), seed, false, true);
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export default function SeedAuditionView() {
  const [genre, setGenre] = useState<string>(DEFAULT_GENRE);
  const [seed, setSeed] = useState(DEFAULT_SEED);
  const [patch, setPatch] = useState<StudioPatch>(() => buildSeedPatch(DEFAULT_GENRE, DEFAULT_SEED));
  const [generatedFor, setGeneratedFor] = useState({ genre: DEFAULT_GENRE, seed: DEFAULT_SEED });
  const [playback, setPlayback] = useState<PlaybackState>('idle');
  const [songStep, setSongStep] = useState(0);
  const [meter, setMeter] = useState({ peak: 0, rms: 0 });
  const [error, setError] = useState('');
  const [activeCandidate, setActiveCandidate] = useState<SeedCandidateId | null>(null);
  const engineRef = useRef<SyntaxstepAudioEngine | null>(null);

  if (!engineRef.current) engineRef.current = new SyntaxstepAudioEngine(patch);

  const genreProfile = useMemo(
    () => GENRE_PROFILES.find((profile) => profile.id === patch.genre),
    [patch.genre]
  );
  const isDirty = generatedFor.genre !== genre || generatedFor.seed !== seed.trim();
  const activeSteps = ALL_CHANNELS.reduce(
    (count, channel) => count + patch.patterns[channel].filter((cell) => cell.active).length,
    0
  );
  const durationSeconds = PREVIEW_BARS * 4 * 60 / patch.bpm;
  const progress = playback === 'complete'
    ? 100
    : Math.min(100, (songStep / PREVIEW_STEPS) * 100);
  const currentBar = playback === 'complete'
    ? PREVIEW_BARS
    : Math.min(PREVIEW_BARS, Math.floor(songStep / 16) + 1);

  useEffect(() => {
    const engine = engineRef.current!;
    engine.setCallbacks({
      onPreviewComplete: () => {
        setSongStep(PREVIEW_STEPS);
        setMeter({ peak: 0, rms: 0 });
        setPlayback('complete');
      },
    });
    return () => engine.dispose();
  }, []);

  useEffect(() => {
    if (playback !== 'playing') return;
    const engine = engineRef.current!;
    const timer = window.setInterval(() => {
      setSongStep(Math.min(PREVIEW_STEPS, engine.getSongStep()));
      const frame = engine.sampleFrame();
      setMeter({ peak: frame.peakLevel, rms: frame.rmsLevel });
    }, 50);
    return () => window.clearInterval(timer);
  }, [playback]);

  const handleGenreChange = (nextGenre: string) => {
    const option = GENRE_OPTIONS.find((item) => item.id === nextGenre);
    setGenre(nextGenre);
    if (option) setSeed(`P0-${option.code}-001`);
  };

  const handleGenerate = () => {
    const cleanSeed = seed.trim();
    if (!cleanSeed) {
      setError('Enter a seed before generating a patch.');
      return;
    }
    try {
      engineRef.current?.stop();
      const next = buildSeedPatch(genre, cleanSeed);
      setPatch(next);
      setSeed(cleanSeed);
      setGeneratedFor({ genre, seed: cleanSeed });
      setPlayback('idle');
      setActiveCandidate(null);
      setSongStep(0);
      setMeter({ peak: 0, rms: 0 });
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const handlePlay = () => {
    const engine = engineRef.current!;
    try {
      if (playback === 'paused') {
        engine.start(false);
      } else {
        engine.stop();
        engine.updatePatch({
          ...patch,
          arrangement: [],
          synth: {
            ...patch.synth,
            fx: { ...patch.synth.fx, turingMutation: 0 },
          },
        });
        engine.startPreview(PREVIEW_BARS);
        setActiveCandidate(null);
        setSongStep(0);
      }
      setPlayback('playing');
      setError('');
    } catch (cause) {
      setPlayback('idle');
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const handlePlayCandidate = (id: SeedCandidateId, candidatePatch: StudioPatch) => {
    const engine = engineRef.current!;
    try {
      engine.stop();
      engine.updatePatch({
        ...candidatePatch,
        arrangement: [],
        synth: {
          ...candidatePatch.synth,
          fx: { ...candidatePatch.synth.fx, turingMutation: 0 },
        },
      });
      engine.startPreview(PREVIEW_BARS);
      setActiveCandidate(id);
      setPlayback('playing');
      setSongStep(0);
      setMeter({ peak: 0, rms: 0 });
      setError('');
    } catch (cause) {
      setPlayback('idle');
      setActiveCandidate(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const handlePause = () => {
    engineRef.current?.pause();
    setPlayback('paused');
  };

  const handleStop = () => {
    engineRef.current?.stop();
    setPlayback('idle');
    setActiveCandidate(null);
    setSongStep(0);
    setMeter({ peak: 0, rms: 0 });
  };

  const handleDownloadPatch = () => {
    const payload = {
      format: 'SYNTAXSTEP_PATCH_SNAPSHOT',
      version: 1,
      capturedAt: new Date().toISOString(),
      presetId: `${patch.genre}-01`,
      genre: patch.genre,
      seed: patch.seed,
      patch,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${patch.genre}-${patch.seed.replace(/[^a-z0-9_-]/gi, '-')}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const statusLabel = playback === 'playing'
    ? 'PLAYING'
    : playback === 'paused'
      ? 'PAUSED'
      : playback === 'complete'
        ? 'PREVIEW COMPLETE'
        : 'READY';

  return (
    <main className="min-h-screen bg-black text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white px-5 py-3">
        <div className="flex items-center gap-4">
          <a href="/" className="inline-flex items-center gap-2 text-xs font-mono text-white hover:text-red-500">
            <ArrowLeft size={15} /> STUDIO
          </a>
          <div className="h-6 w-px bg-white" />
          <div>
            <div className="text-sm font-bold tracking-[0.16em]">SYNTAXSTEP / SEED LAB</div>
            <div className="text-[10px] font-mono text-white/60">LIVE SEED AUDITION · DEVELOPMENT TOOL</div>
          </div>
        </div>
        <div className="font-mono text-[10px] text-white/60">AUDIO ENGINE · LOCAL · OFFLINE</div>
      </header>

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 p-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <section className="border border-white p-4">
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-sm font-bold tracking-wider">GENERATE SEED</h1>
            <span className="font-mono text-[10px] text-red-500">01 / INPUT</span>
          </div>

          <label className="mb-2 block text-[10px] font-mono text-white/70" htmlFor="seed-genre">GENRE</label>
          <select
            id="seed-genre"
            value={genre}
            onChange={(event) => handleGenreChange(event.target.value)}
            className="mb-4 w-full border border-white bg-black px-3 py-3 text-sm text-white"
          >
            {GENRE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>

          <label className="mb-2 block text-[10px] font-mono text-white/70" htmlFor="seed-value">SEED ID</label>
          <input
            id="seed-value"
            value={seed}
            onChange={(event) => setSeed(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') handleGenerate();
            }}
            spellCheck={false}
            className="mb-4 w-full border border-white bg-black px-3 py-3 font-mono text-sm text-white"
          />

          <button
            type="button"
            onClick={handleGenerate}
            className="flex w-full items-center justify-center gap-2 border border-red-500 bg-red-600 px-4 py-3 text-xs font-bold tracking-wider text-white hover:bg-red-500"
          >
            <RefreshCw size={14} /> GENERATE PATCH
          </button>
          {isDirty && (
            <p className="mt-2 text-[10px] font-mono text-red-400">
              INPUT CHANGED · GENERATE BEFORE PLAYING
            </p>
          )}
          {error && <p role="alert" className="mt-3 border border-red-500 p-2 text-xs text-red-300">{error}</p>}

          <div className="mt-6 border-t border-white/40 pt-4">
            <div className="mb-3 text-[10px] font-mono text-white/60">GENERATED PATCH</div>
            <div className="space-y-3">
              <div>
                <div className="text-[10px] font-mono text-white/50">GENRE PROFILE</div>
                <div className="text-sm">{genreProfile?.label ?? patch.genre}</div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-mono text-white/50">TEMPO</div>
                  <div className="font-mono text-xl">{patch.bpm} <span className="text-xs">BPM</span></div>
                </div>
                <div>
                  <div className="text-[10px] font-mono text-white/50">DRUM KIT</div>
                  <div className="font-mono text-sm uppercase">{patch.kit}</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono text-white/50">SWING</div>
                  <div className="font-mono text-sm">{patch.swing}%</div>
                </div>
                <div>
                  <div className="text-[10px] font-mono text-white/50">ACTIVE STEPS</div>
                  <div className="font-mono text-sm">{activeSteps}</div>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadPatch}
              disabled={isDirty}
              className="mt-5 flex w-full items-center justify-center gap-2 border border-white px-3 py-2 text-[10px] font-bold tracking-wider hover:border-red-500 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Download size={13} /> DOWNLOAD PATCH SNAPSHOT
            </button>
          </div>
        </section>

        <section className="flex min-h-[560px] flex-col border border-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono text-white/55">02 / AUDITION</div>
              <h2 className="mt-1 text-xl font-bold">Eight-bar groove preview</h2>
              <p className="mt-1 text-xs text-white/65">
                {patch.genre} · {patch.seed} · {patch.bpm} BPM · {PREVIEW_BARS} bars
              </p>
            </div>
            <div className="border border-white px-3 py-2 font-mono text-[10px]" aria-live="polite">
              <span className={playback === 'playing' ? 'text-red-400' : 'text-white'}>{statusLabel}</span>
            </div>
          </div>

          <div className="my-8 border-y border-white/40 py-6">
            <div className="flex items-center justify-between font-mono text-[10px] text-white/60">
              <span>BAR {String(currentBar).padStart(2, '0')} / {PREVIEW_BARS}</span>
              <span>{formatTime(durationSeconds)} TOTAL</span>
            </div>
            <div
              className="mt-3 h-2 w-full border border-white/60 bg-black"
              role="progressbar"
              aria-label="Eight-bar preview progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
            >
              <div className="h-full bg-red-500 transition-[width] duration-100" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-2 flex justify-between font-mono text-[9px] text-white/45">
              <span>START</span><span>END · AUTO STOP</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePlay}
              disabled={isDirty || playback === 'playing'}
              className="inline-flex min-w-36 items-center justify-center gap-2 border border-white bg-white px-5 py-3 text-xs font-bold text-black hover:border-red-500 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              {playback === 'paused' ? <Play size={15} /> : <Play size={15} />}
              {playback === 'paused' ? 'RESUME' : 'PLAY 8 BARS'}
            </button>
            <button
              type="button"
              onClick={handlePause}
              disabled={playback !== 'playing'}
              className="inline-flex items-center gap-2 border border-white px-4 py-3 text-xs font-bold hover:border-red-500 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Pause size={14} /> PAUSE
            </button>
            <button
              type="button"
              onClick={handleStop}
              disabled={playback === 'idle'}
              className="inline-flex items-center gap-2 border border-white px-4 py-3 text-xs font-bold hover:border-red-500 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Square size={13} /> STOP
            </button>
          </div>

          <WavExportButton patch={patch} disabled={isDirty} />

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="border border-white/50 p-3">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[10px] font-mono text-white/60">LIVE OUTPUT METER</span>
                <span className="text-[10px] font-mono">{Math.round(meter.peak * 100)}% PEAK</span>
              </div>
              <div className="h-3 border border-white/50 bg-black">
                <div className="h-full bg-red-500" style={{ width: `${Math.min(100, meter.peak * 100)}%` }} />
              </div>
              <div className="mt-3 flex items-center justify-between text-[10px] font-mono text-white/60">
                <span>RMS</span><span>{meter.rms.toFixed(3)}</span>
              </div>
            </div>
            <div className="border border-white/50 p-3">
              <div className="mb-3 text-[10px] font-mono text-white/60">PART ACTIVITY</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {ALL_CHANNELS.map((channel) => {
                  const count = patch.patterns[channel].filter((cell) => cell.active).length;
                  return (
                    <div key={channel} className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-white/65">{CHANNEL_META[channel].shortName}</span>
                      <span>{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-auto border-t border-white/40 pt-4">
            <p className="text-[10px] leading-relaxed text-white/55">
              LIVE SYNTHESIS · This plays the generated patch through the real SYNTAXSTEP audio engine.
              A/B candidate playback is available below. The offline export renders the same voices and
              effects to WAV; the 100-seed baseline audio corpus and blind listening scores are not yet captured.
            </p>
          </div>
        </section>
      </div>
      <SeedComparisonPanel
        generatedPatch={patch}
        playback={playback}
        activeCandidate={activeCandidate}
        onPlay={handlePlayCandidate}
        onPause={handlePause}
        onStop={handleStop}
      />
    </main>
  );
}
