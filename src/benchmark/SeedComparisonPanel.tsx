import { useEffect, useRef, useState } from 'react';
import { Download, FileUp, Play, Square, Upload } from 'lucide-react';
import type { StudioPatch } from '../types';
import { parsePatchSnapshot, serializePatchSnapshot } from './patchSnapshot';

export type SeedCandidateId = 'A' | 'B';
export type SeedPlaybackState = 'idle' | 'playing' | 'paused' | 'complete';

interface Candidate {
  patch: StudioPatch;
  label: string;
  capturedAt: string;
}

interface SeedComparisonPanelProps {
  generatedPatch: StudioPatch;
  playback: SeedPlaybackState;
  activeCandidate: SeedCandidateId | null;
  onPlay: (id: SeedCandidateId, patch: StudioPatch) => void;
  onPause: () => void;
  onStop: () => void;
}

function downloadSnapshot(candidate: Candidate, id: SeedCandidateId): void {
  const content = serializePatchSnapshot(candidate.patch, candidate.label);
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `syntaxstep-${id}-${candidate.patch.genre}-${candidate.patch.seed}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function describeMismatch(a: Candidate | null, b: Candidate | null): string[] {
  if (!a || !b) return ['Load or assign both candidates to enable a controlled comparison.'];
  const differences: string[] = [];
  if (a.patch.genre !== b.patch.genre) differences.push('genre differs');
  if (a.patch.seed !== b.patch.seed) differences.push('seed differs');
  if (a.patch.bpm !== b.patch.bpm) differences.push('BPM differs');
  if (a.patch.kit !== b.patch.kit) differences.push('drum kit differs');
  if (a.patch.stepCount !== b.patch.stepCount) differences.push('pattern length differs');
  return differences;
}

export function SeedComparisonPanel({
  generatedPatch,
  playback,
  activeCandidate,
  onPlay,
  onPause,
  onStop,
}: SeedComparisonPanelProps) {
  const [candidateA, setCandidateA] = useState<Candidate | null>(() => ({
    patch: generatedPatch,
    label: 'Current working copy',
    capturedAt: '',
  }));
  const [candidateB, setCandidateB] = useState<Candidate | null>(null);
  const [error, setError] = useState('');
  const inputA = useRef<HTMLInputElement>(null);
  const inputB = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCandidateA((previous) => previous?.label === 'Current working copy'
      ? { ...previous, patch: generatedPatch }
      : previous);
  }, [generatedPatch]);

  const mismatches = describeMismatch(candidateA, candidateB);
  const comparisonReady = mismatches.length === 0;

  const assignGenerated = (id: SeedCandidateId) => {
    const candidate = {
      patch: structuredClone(generatedPatch),
      label: 'Current working copy',
      capturedAt: new Date().toISOString(),
    };
    if (id === 'A') setCandidateA(candidate);
    else setCandidateB(candidate);
    setError('');
  };

  const loadSnapshot = async (id: SeedCandidateId, file?: File) => {
    if (!file) return;
    try {
      const snapshot = parsePatchSnapshot(await file.text());
      const candidate = {
        patch: snapshot.patch,
        label: snapshot.sourceLabel,
        capturedAt: snapshot.capturedAt,
      };
      if (id === 'A') setCandidateA(candidate);
      else setCandidateB(candidate);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const renderCandidate = (id: SeedCandidateId, candidate: Candidate | null) => {
    const isActive = activeCandidate === id && playback !== 'idle';
    return (
      <section className="border border-white/60 p-3" aria-label={`Candidate ${id}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-xs font-bold tracking-widest">CANDIDATE {id}</div>
            <div className="mt-1 text-[10px] text-white/55">
              {candidate ? candidate.label : 'NO PATCH LOADED'}
            </div>
          </div>
          {isActive && (
            <span className="border border-red-500 px-2 py-1 font-mono text-[9px] text-red-400">
              {playback.toUpperCase()}
            </span>
          )}
        </div>

        {candidate ? (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <div className="text-[9px] font-mono text-white/50">GENRE / SEED</div>
              <div className="mt-1 break-all text-xs">{candidate.patch.genre} / {candidate.patch.seed}</div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-white/50">TEMPO / KIT</div>
              <div className="mt-1 text-xs">{candidate.patch.bpm} BPM / {candidate.patch.kit}</div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-white/50">ACTIVE STEPS</div>
              <div className="mt-1 font-mono text-xs">
                {Object.values(candidate.patch.patterns).reduce(
                  (total, lane) => total + lane.filter((cell) => cell.active).length, 0
                )}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-white/50">CAPTURED</div>
              <div className="mt-1 text-xs">{candidate.capturedAt ? new Date(candidate.capturedAt).toLocaleString() : 'Not recorded'}</div>
            </div>
          </div>
        ) : (
          <div className="mt-4 border border-dashed border-white/30 p-5 text-center text-xs text-white/45">
            Import a saved patch snapshot or assign the current generated patch.
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => candidate && onPlay(id, candidate.patch)}
            disabled={!candidate || playback === 'playing' && isActive}
            className="inline-flex items-center gap-2 border border-white bg-white px-3 py-2 text-[10px] font-bold text-black hover:border-red-500 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
          >
            <Play size={12} /> PLAY {id}
          </button>
          <button
            type="button"
            onClick={() => (id === 'A' ? inputA : inputB).current?.click()}
            className="inline-flex items-center gap-2 border border-white px-3 py-2 text-[10px] font-bold hover:border-red-500 hover:text-red-400"
          >
            <FileUp size={12} /> LOAD {id}
          </button>
          <button
            type="button"
            onClick={() => assignGenerated(id)}
            className="inline-flex items-center gap-2 border border-white/50 px-3 py-2 text-[10px] hover:border-red-500 hover:text-red-400"
          >
            <Upload size={12} /> USE GENERATED
          </button>
          <button
            type="button"
            onClick={() => candidate && downloadSnapshot(candidate, id)}
            disabled={!candidate}
            className="inline-flex items-center gap-2 border border-white/50 px-3 py-2 text-[10px] hover:border-red-500 hover:text-red-400 disabled:opacity-30"
          >
            <Download size={12} /> SAVE SNAPSHOT
          </button>
        </div>
        <input
          ref={id === 'A' ? inputA : inputB}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label={`Load candidate ${id} patch snapshot`}
          onChange={(event) => {
            void loadSnapshot(id, event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />
      </section>
    );
  };

  return (
    <section className="mx-auto mt-5 w-full max-w-[1440px] border border-white p-5" aria-labelledby="seed-comparison-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono text-white/55">03 / VERSION COMPARISON</div>
          <h2 id="seed-comparison-title" className="mt-1 text-xl font-bold">Seed A/B audition</h2>
          <p className="mt-1 max-w-2xl text-xs text-white/60">
            Load two real patch snapshots from different generator versions. Both candidates play through the actual SYNTAXSTEP audio engine.
          </p>
        </div>
        <div className={`border px-3 py-2 font-mono text-[10px] ${comparisonReady ? 'border-green-500 text-green-400' : 'border-white/50 text-white/60'}`}>
          {comparisonReady ? 'MATCHED INPUTS' : 'NOT YET COMPARABLE'}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {renderCandidate('A', candidateA)}
        {renderCandidate('B', candidateB)}
      </div>

      {comparisonReady ? (
        <p className="mt-3 text-xs text-green-400">
          Matched genre, seed, BPM, kit and pattern length. Start either candidate from bar one for a fair comparison.
        </p>
      ) : (
        <p className="mt-3 text-xs text-white/55">
          {mismatches.join(' · ')}
        </p>
      )}

      {error && <p role="alert" className="mt-3 border border-red-500 p-3 text-xs text-red-300">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/30 pt-4">
        <button
          type="button"
          onClick={onPause}
          disabled={playback !== 'playing'}
          className="border border-white px-4 py-2 text-[10px] font-bold hover:border-red-500 hover:text-red-400 disabled:opacity-30"
        >
          PAUSE ACTIVE
        </button>
        <button
          type="button"
          onClick={onStop}
          disabled={playback === 'idle'}
          className="inline-flex items-center gap-2 border border-white px-4 py-2 text-[10px] font-bold hover:border-red-500 hover:text-red-400 disabled:opacity-30"
        >
          <Square size={12} /> STOP
        </button>
        <span className="ml-auto text-[10px] font-mono text-white/45">
          Switching candidates restarts at bar 1 to preserve seeded playback behaviour.
        </span>
      </div>
    </section>
  );
}
