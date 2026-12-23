import React from 'react';
import { Trash2 } from 'lucide-react';
import { GOLDEN_CORPUS, useSeedComparison } from '../hooks/useSeedComparison';
import { ComparisonAssessment } from './ComparisonAssessment';
import { ComparisonCandidate } from './ComparisonCandidate';
import { ComparisonTransport } from './ComparisonTransport';

export const SeedComparisonView: React.FC = () => {
  const cmp = useSeedComparison();
  const sectionNames =
    cmp.stateA.sectionNames.length > 0 ? cmp.stateA.sectionNames : cmp.stateB.sectionNames;

  return (
    <div className="pt-5 space-y-5">
      <div className="border border-[#ffffff] bg-[#000000] p-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-mono text-base font-bold tracking-widest text-[#ffffff]">
            SEED COMPARISON
          </h2>
          <p className="font-mono text-xs text-[#ffffff]/70">
            {cmp.genreSpec.label} · {cmp.session.seed} · Blind A/B audible comparison with real rendered WAVs
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2 font-mono text-[10px]">
          <label className="space-y-1">
            <span className="block text-[#ffffff]/70">GENRE</span>
            <select
              value={cmp.selectedGenre}
              onChange={(e) => {
                const nextG = e.target.value;
                const spec =
                  GOLDEN_CORPUS.genres.find((g) => g.genreId === nextG) ?? GOLDEN_CORPUS.genres[0];
                cmp.setSelectedGenre(nextG);
                cmp.setSelectedSeed(spec.seeds[0]);
                cmp.startNewSession(nextG, spec.seeds[0], cmp.session.playbackMode);
              }}
              className="border border-[#ffffff] bg-[#000000] px-2.5 py-1.5 text-xs text-[#ffffff]"
            >
              {GOLDEN_CORPUS.genres.map((g) => (
                <option key={g.genreId} value={g.genreId}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block text-[#ffffff]/70">CORPUS SEED</span>
            <select
              value={cmp.selectedSeed}
              onChange={(e) => {
                cmp.setSelectedSeed(e.target.value);
                cmp.startNewSession(cmp.selectedGenre, e.target.value, cmp.session.playbackMode);
              }}
              className="border border-[#ffffff] bg-[#000000] px-2.5 py-1.5 text-xs text-[#ffffff]"
            >
              {cmp.genreSpec.seeds.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              void cmp.renderAndPlay('A', false);
              void cmp.renderAndPlay('B', false);
            }}
            className="cursor-pointer border border-[#ff0000] bg-[#ff0000] px-3 py-1.5 text-xs font-bold text-[#000000] hover:bg-[#ffffff] hover:border-[#ffffff]"
          >
            RENDER BOTH
          </button>
        </div>
      </div>

      {cmp.errorBanner && (
        <div className="border border-[#ff0000] bg-[#000000] px-4 py-2 font-mono text-xs text-[#ff0000]">
          {cmp.errorBanner}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ComparisonCandidate
          label="TRACK A"
          state={cmp.stateA}
          asset={cmp.session.assetA}
          listening={cmp.session.listeningA}
          isActive={cmp.snap.activeSlot === 'A' && cmp.snap.hasA}
          isPlaying={cmp.snap.status === 'playing'}
          isLivePreviewing={cmp.liveSlot === 'A'}
          positionSec={cmp.snap.positionSec}
          loop={cmp.snap.loop}
          revealedLabel={cmp.session.blind.revealed ? cmp.session.blind.aVersion : null}
          onRenderAndPlay={() => void cmp.renderAndPlay('A', true)}
          onCancelRender={() => cmp.cancelRender('A')}
          onPlay={() => cmp.playRendered('A')}
          onPause={() => cmp.playback.pause()}
          onStop={cmp.stopAll}
          onLivePreview={() => cmp.livePreview('A')}
          onSeek={(sec) => cmp.seekSlot('A', sec)}
        />

        <ComparisonCandidate
          label="TRACK B"
          state={cmp.stateB}
          asset={cmp.session.assetB}
          listening={cmp.session.listeningB}
          isActive={cmp.snap.activeSlot === 'B' && cmp.snap.hasB}
          isPlaying={cmp.snap.status === 'playing'}
          isLivePreviewing={cmp.liveSlot === 'B'}
          positionSec={cmp.snap.positionSec}
          loop={cmp.snap.loop}
          revealedLabel={cmp.session.blind.revealed ? cmp.session.blind.bVersion : null}
          onRenderAndPlay={() => void cmp.renderAndPlay('B', true)}
          onCancelRender={() => cmp.cancelRender('B')}
          onPlay={() => cmp.playRendered('B')}
          onPause={() => cmp.playback.pause()}
          onStop={cmp.stopAll}
          onLivePreview={() => cmp.livePreview('B')}
          onSeek={(sec) => cmp.seekSlot('B', sec)}
        />
      </div>

      <ComparisonTransport
        playback={cmp.snap}
        playbackMode={cmp.session.playbackMode}
        sectionNames={sectionNames}
        selectedSectionIndex={cmp.sectionIndex}
        onPlaySlot={cmp.playRendered}
        onPause={() => cmp.playback.pause()}
        onResume={() => cmp.playback.resume()}
        onStop={cmp.stopAll}
        onRestart={() => cmp.playback.restart()}
        onSwitchAb={() => cmp.playback.switchSlot(cmp.snap.activeSlot === 'A' ? 'B' : 'A')}
        onToggleLoop={cmp.toggleLoop}
        onReviewModeChange={cmp.setReviewMode}
        onPlaybackModeChange={(mode) =>
          cmp.startNewSession(cmp.selectedGenre, cmp.selectedSeed, mode)
        }
        onSectionChange={cmp.setSectionIndex}
        onVolumeChange={(v) => cmp.playback.setVolume(v)}
      />

      <ComparisonAssessment
        assetA={cmp.session.assetA}
        assetB={cmp.session.assetB}
        listeningA={cmp.session.listeningA}
        listeningB={cmp.session.listeningB}
        playbackMode={cmp.session.playbackMode}
        blind={cmp.session.blind}
        scoresA={cmp.scoresA}
        scoresB={cmp.scoresB}
        preference={cmp.preference}
        notes={cmp.notes}
        submitted={cmp.session.assessment}
        onScoreChange={(slot, dim, val) => {
          if (slot === 'A') cmp.setScoresA((prev) => ({ ...prev, [dim]: val }));
          else cmp.setScoresB((prev) => ({ ...prev, [dim]: val }));
        }}
        onPreferenceChange={cmp.setPreference}
        onNotesChange={cmp.setNotes}
        onSubmit={cmp.submitAssessment}
      />

      {cmp.savedSessions.length > 0 && (
        <section className="border border-[#ffffff] bg-[#000000] p-4 space-y-2">
          <h3 className="font-mono text-xs font-bold tracking-widest text-[#ffffff]">
            SAVED COMPARISONS ({cmp.savedSessions.length})
          </h3>
          <div className="divide-y divide-[#ffffff]/20">
            {cmp.savedSessions.slice(0, 8).map((rec) => (
              <div
                key={rec.sessionId}
                className="flex flex-wrap items-center justify-between gap-2 py-2 font-mono text-xs"
              >
                <div>
                  <span className="font-bold text-[#ffffff]">{rec.seed}</span>
                  <span className="ml-2 text-[#ffffff]/60">{rec.genreId}</span>
                  <span className="ml-2 text-[#ffffff]/60">
                    {rec.assessment ? 'SCORED' : 'IN PROGRESS'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void cmp.reopenSession(rec)}
                    className="cursor-pointer border border-[#ffffff] px-2.5 py-1 text-[10px] font-bold hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#000000]"
                  >
                    OPEN
                  </button>
                  <button
                    type="button"
                    onClick={() => cmp.deleteSession(rec.sessionId)}
                    aria-label={`Delete saved comparison ${rec.seed}`}
                    className="cursor-pointer border border-[#ffffff]/50 p-1 text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
