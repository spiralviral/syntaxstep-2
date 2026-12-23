import React from 'react';
import { SCORE_DIMENSIONS, type ScoreDimension } from '../benchmark/types';
import type {
  BlindAssignmentRecord,
  ComparisonAssessmentEntry,
  ComparisonAudioAsset,
  ListeningCoverage,
  PreviewPlaybackMode,
} from '../benchmark/audio/types';
import { interpretPreferenceOutcome } from '../benchmark/comparison/ComparisonScoring';
import { evaluateListeningGate } from '../benchmark/comparison/ListeningHistory';

const DIMENSION_LABELS: Record<ScoreDimension, string> = {
  groove: 'Groove',
  harmony: 'Harmony',
  melody: 'Melody',
  arrangement: 'Arrangement',
  transitions: 'Transitions',
  genreIdentity: 'Genre identity',
  soundDesign: 'Sound design',
  production: 'Production',
};

export interface ComparisonAssessmentProps {
  assetA: ComparisonAudioAsset | null;
  assetB: ComparisonAudioAsset | null;
  listeningA: ListeningCoverage;
  listeningB: ListeningCoverage;
  playbackMode: PreviewPlaybackMode;
  blind: BlindAssignmentRecord;
  scoresA: Record<ScoreDimension, number>;
  scoresB: Record<ScoreDimension, number>;
  preference: 'A' | 'B' | 'tie';
  notes: string;
  submitted: ComparisonAssessmentEntry | null;
  onScoreChange: (slot: 'A' | 'B', dim: ScoreDimension, value: number) => void;
  onPreferenceChange: (pref: 'A' | 'B' | 'tie') => void;
  onNotesChange: (notes: string) => void;
  onSubmit: () => void;
}

export const ComparisonAssessment: React.FC<ComparisonAssessmentProps> = ({
  assetA,
  assetB,
  listeningA,
  listeningB,
  playbackMode,
  blind,
  scoresA,
  scoresB,
  preference,
  notes,
  submitted,
  onScoreChange,
  onPreferenceChange,
  onNotesChange,
  onSubmit,
}) => {
  const bothAssetsReady = assetA !== null && assetB !== null;
  const gate = evaluateListeningGate(listeningA, listeningB, playbackMode);
  const canSubmit = bothAssetsReady && gate.allowed && !submitted;

  const outcome = submitted ? interpretPreferenceOutcome(blind, submitted.preference) : null;

  return (
    <section className="border border-[#ffffff] bg-[#000000] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ffffff]/40 pb-2">
        <h3 className="font-mono text-xs font-bold tracking-widest text-[#ffffff]">
          BLIND LISTENING ASSESSMENT
        </h3>
        <span className="font-mono text-[10px] text-[#ffffff]/70">
          {!bothAssetsReady
            ? 'Render both A & B audio before scoring'
            : submitted
            ? 'ASSESSMENT RECORDED — VERSIONS REVEALED'
            : gate.allowed
            ? 'LISTENING REQUIREMENT MET'
            : gate.reason}
        </span>
      </div>

      {/* 8-dimension listening rubric */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono text-xs text-[#ffffff]">
          <thead>
            <tr className="border-b border-[#ffffff]/40 text-left text-[10px] text-[#ffffff]/70">
              <th className="py-1.5 pr-3">CRITERION</th>
              <th className="py-1.5 px-2 text-center">TRACK A (1–5)</th>
              <th className="py-1.5 px-2 text-center">TRACK B (1–5)</th>
            </tr>
          </thead>
          <tbody>
            {SCORE_DIMENSIONS.map((dim) => (
              <tr key={dim} className="border-b border-[#ffffff]/15">
                <td className="py-2 pr-3">{DIMENSION_LABELS[dim]}</td>
                {(['A', 'B'] as const).map((slot) => {
                  const val = slot === 'A' ? scoresA[dim] : scoresB[dim];
                  return (
                    <td key={slot} className="py-1.5 px-2 text-center">
                      <div className="inline-flex gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            disabled={Boolean(submitted)}
                            onClick={() => onScoreChange(slot, dim, n)}
                            className={`h-6 w-6 cursor-pointer border text-[10px] font-bold disabled:cursor-default ${
                              val === n
                                ? 'border-[#ff0000] bg-[#ff0000] text-[#000000]'
                                : 'border-[#ffffff]/60 bg-[#000000] text-[#ffffff] hover:border-[#ff0000]'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Overall preference & notes */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <div className="font-mono text-[10px] tracking-wider text-[#ffffff]/70">
            OVERALL PREFERENCE
          </div>
          <div className="flex gap-2">
            {(['A', 'B', 'tie'] as const).map((p) => (
              <button
                key={p}
                type="button"
                disabled={Boolean(submitted)}
                onClick={() => onPreferenceChange(p)}
                className={`flex-1 cursor-pointer border px-3 py-2 font-mono text-xs font-bold uppercase disabled:cursor-default ${
                  preference === p
                    ? 'border-[#ff0000] bg-[#ff0000] text-[#000000]'
                    : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
                }`}
              >
                {p === 'tie' ? 'TIE' : `TRACK ${p}`}
              </button>
            ))}
          </div>
        </div>

        <label className="space-y-2">
          <span className="block font-mono text-[10px] tracking-wider text-[#ffffff]/70">
            LISTENING NOTES
          </span>
          <textarea
            value={notes}
            disabled={Boolean(submitted)}
            onChange={(e) => onNotesChange(e.target.value)}
            rows={2}
            placeholder="What improved or regressed between A and B?"
            className="w-full border border-[#ffffff] bg-[#000000] p-2 font-mono text-xs text-[#ffffff] placeholder:text-[#ffffff]/40 disabled:opacity-60"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmit}
          className="cursor-pointer border border-[#ff0000] bg-[#ff0000] px-5 py-2 font-mono text-xs font-bold tracking-wider text-[#000000] disabled:cursor-not-allowed disabled:opacity-35 hover:bg-[#ffffff] hover:border-[#ffffff]"
        >
          {submitted ? 'SUBMITTED' : 'SUBMIT & REVEAL'}
        </button>

        {submitted && blind.revealed && (
          <div className="border border-[#ff0000] px-3 py-1.5 font-mono text-xs text-[#ffffff]">
            A = <strong className="text-[#ff0000] uppercase">{blind.aVersion}</strong> · B ={' '}
            <strong className="text-[#ff0000] uppercase">{blind.bVersion}</strong> · RESULT:{' '}
            <strong className="uppercase">
              {outcome === 'candidate-win'
                ? 'CANDIDATE WON'
                : outcome === 'baseline-win'
                ? 'BASELINE WON'
                : 'TIE'}
            </strong>
          </div>
        )}
      </div>
    </section>
  );
};
