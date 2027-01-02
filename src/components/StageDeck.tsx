import React from 'react';
import { Dices } from 'lucide-react';
import { ALL_CHANNELS, CHANNEL_META } from '../data/presets';
import { AppView, ChannelId, StudioPatch } from '../types';
import { generateSeedCode } from '../utils/prng';
import { GenreStudiesList } from './GenreStudiesList';
import { KitSelector } from './KitSelector';
import { VintageFader, VintageToggle } from './VintageControls';
import { VintagePushButton } from './vintage';
import { AudioControlRoutingPanel } from './AudioControlRoutingPanel';

interface StageMatrixRackProps {
  patch: StudioPatch;
  currentStep: number;
  onPatchChange: (updater: (prev: StudioPatch) => StudioPatch) => void;
  onAudition: (channel: ChannelId, ratioIndex?: number) => void;
  onNavigate: (view: AppView) => void;
}

/** Compact 10-channel live matrix rack with kit selector, vintage switches, and faders. */
export const StageMatrixRack: React.FC<StageMatrixRackProps> = ({
  patch,
  currentStep,
  onPatchChange,
  onAudition,
  onNavigate,
}) => {
  const anySolo = ALL_CHANNELS.some((ch) => patch.synth[ch]?.solo);
  const mutedCount = ALL_CHANNELS.filter((ch) => patch.synth[ch]?.muted).length;
  const soloCount = ALL_CHANNELS.filter((ch) => patch.synth[ch]?.solo).length;
  const [matrixExpanded, setMatrixExpanded] = React.useState(false);

  return (
    <section className="vintage-rack-section vintage-rack-section--matrix shrink-0 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="vintage-matrix-summary flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none text-left"
          aria-expanded={matrixExpanded}
          aria-controls="stage-live-matrix"
          title="Open or close the ten sound channels and their step patterns."
          onClick={() => setMatrixExpanded((expanded) => !expanded)}
        >
            <span className="vintage-matrix-summary__icon" aria-hidden="true">{matrixExpanded ? "⌄" : "›"}</span>
            <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-white whitespace-nowrap">
              Live 10-Channel Matrix
            </span>
            <span className="vintage-matrix-summary__count">{patch.stepCount} STEPS</span>
            <span className="hidden md:inline font-mono text-[9px] text-[#ff0000] whitespace-nowrap">
              {(patch.kit ?? 'synth').toUpperCase()} · {mutedCount}M · {soloCount}S
            </span>
            <span className="vintage-matrix-summary__hint hidden xl:inline">{matrixExpanded ? "HIDE CHANNELS" : "SHOW CHANNELS"}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <KitSelector
            compact
            value={patch.kit ?? 'synth'}
            onChange={(kit) => onPatchChange((p) => ({ ...p, kit }))}
          />
          <div className="flex items-center gap-2 shrink-0 border border-[#ffffff] px-2 py-1">
            <button
              type="button"
              onClick={() => onNavigate("sequencer")}
              className="font-mono text-[10px] text-white hover:text-[#ff0000] underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              Full Sequencer
            </button>
          </div>
        </div>
      </div>
        <div id="stage-live-matrix" className="vintage-matrix-content pt-2" hidden={!matrixExpanded}>
          <div className="pt-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 font-mono text-[8px] text-[#ff0000]">
              <span>SPACE: PLAY</span><span>1–6: MODES</span><span>[ / ]: STYLE</span><span>R: ROLL</span><span>I: POLARITY</span>
            </div>
          </div>
          <div className="max-h-[300px] overflow-y-auto divide-y divide-white pt-1 pr-1">
            {ALL_CHANNELS.map((ch) => {
              const meta = CHANNEL_META[ch];
              const voice = patch.synth[ch];
              const audible = anySolo ? voice.solo : !voice.muted;
              const steps = patch.patterns[ch].slice(0, patch.stepCount);

              return (
                <div
                  key={ch}
                  className="vintage-channel-row py-1 grid grid-cols-1 sm:grid-cols-[180px_minmax(0,1fr)_96px] gap-2 items-center"
                >
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <VintagePushButton
                        label="TRIG"
                        mode="momentary"
                        variant="red"
                        size="xs"
                        indicator={false}
                        onClick={() => onAudition(ch)}
                        ariaLabel={"Trigger " + meta.name}
                        helpText={"Press to play a quick test sound for " + meta.name + ". It does not change the sequence."}
                      />
                      <div className="min-w-0">
                        <div className={"text-[11px] font-semibold leading-none truncate " + (audible ? "text-white" : "text-[#ff0000] line-through")}>
                          {meta.shortName}
                          <span className="font-mono font-normal text-[9px] text-[#ff0000] ml-1">
                            {voice.probability}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <VintageToggle
                        size="xs"
                        inlineLabel
                        checked={voice.muted}
                        onChange={(next) =>
                          onPatchChange((p) => ({
                            ...p,
                            synth: { ...p.synth, [ch]: { ...p.synth[ch], muted: next } },
                          }))
                        }
                        label="M"
                        title={voice.muted ? "Unmute " + meta.name : "Mute " + meta.name}
                        ariaLabel={"Mute " + meta.name}
                      />
                      <VintageToggle
                        size="xs"
                        inlineLabel
                        checked={voice.solo}
                        onChange={(next) =>
                          onPatchChange((p) => ({
                            ...p,
                            synth: { ...p.synth, [ch]: { ...p.synth[ch], solo: next } },
                          }))
                        }
                        label="S"
                        title={voice.solo ? "Unsolo " + meta.name : "Solo " + meta.name}
                        ariaLabel={"Solo " + meta.name}
                      />
                    </div>
                  </div>

                  <div
                    className="grid gap-[2px] h-6 items-center"
                    style={{ gridTemplateColumns: "repeat(" + patch.stepCount + ", minmax(0, 1fr))" }}
                  >
                    {steps.map((s, idx) => {
                      const isNow = idx === currentStep;
                      let cellState = "bg-black border-white hover:bg-[#ff0000]";
                      if (s.active) cellState = isNow
                        ? "bg-[#ff0000] border-[#ff0000]"
                        : audible ? "bg-white border-white" : "bg-black border-[#ff0000]";
                      else if (isNow) cellState = "bg-black border-[#ff0000]";
                      else if (idx % 4 !== 0) cellState = "bg-black border-black border-b-white hover:border-[#ff0000]";

                      return (
                        <button
                          key={idx}
                          type="button"
                          title={s.active ? `Turn off ${meta.name} on step ${idx + 1}.` : `Turn on ${meta.name} on step ${idx + 1}.`}
                          onClick={() =>
                            onPatchChange((prev) => {
                              const next = prev.patterns[ch].map((c) => ({ ...c }));
                              next[idx].active = !next[idx].active;
                              return { ...prev, patterns: { ...prev.patterns, [ch]: next } };
                            })
                          }
                          aria-label={meta.name + " step " + (idx + 1)}
                          aria-pressed={s.active}
                          className={"vintage-step-cell h-full border transition-colors cursor-pointer " + (isNow ? "is-current " : "") + cellState}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <VintageFader
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(voice.level * 100)}
                      ariaLabel={meta.name + " level"}
                      helpText={"Sets how loud the " + meta.name + " sound channel is compared with the other channels."}
                      onChange={(val) =>
                        onPatchChange((prev) => ({
                          ...prev,
                          synth: {
                            ...prev.synth,
                            [ch]: { ...prev.synth[ch], level: val / 100 },
                          },
                        }))
                      }
                    />
                    <span className="font-mono text-[9px] tabular-nums text-white w-7 text-right shrink-0">
                      {Math.round(voice.level * 100)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

    </section>
  );
};

interface StageSideRackProps {
  patch: StudioPatch;
  allPresets: StudioPatch[];
  seedInput: string;
  bpmLocked: boolean;
  genreLocked: boolean;
  onToggleBpmLock: () => void;
  onToggleGenreLock: () => void;
  onSeedInputChange: (val: string) => void;
  onApplySeed: (seed: string) => void;
  onLoadPreset: (preset: StudioPatch) => void;
  onDeleteCustomPreset: (id: string) => void;
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
}

/** Right console rack: Seed, BPM/Genre Locks + Collapsible Genre Studies. */
export const StageSideRack: React.FC<StageSideRackProps> = ({
  patch,
  allPresets,
  seedInput,
  bpmLocked,
  genreLocked,
  onToggleBpmLock,
  onToggleGenreLock,
  onSeedInputChange,
  onApplySeed,
  onLoadPreset,
  onDeleteCustomPreset,
  onVisualChange,
}) => {
  return (
    <div className="vintage-rack flex-1 min-h-0 flex flex-col bg-[#000000]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onApplySeed(seedInput);
        }}
        className="vintage-rack__seed shrink-0 p-3 border-b border-[#ffffff] space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="seed-input"
            title="This text seed determines the pattern and visual arrangement."
            className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#ff0000]"
          >
            Synthesis Seed
          </label>
          <div className="flex items-center gap-2">
            <VintageToggle
              size="xs"
              inlineLabel
              checked={genreLocked}
              onChange={() => onToggleGenreLock()}
              label="GNR"
              onText="GNR LCK"
              offText="GNR FREE"
              title={genreLocked ? 'Seed rolls stay locked to the current genre and drum kit' : 'Allow seed rolls to randomize kit and genre freely'}
              ariaLabel="Toggle genre lock during seed shuffle"
            />
            <VintageToggle
              size="xs"
              inlineLabel
              checked={bpmLocked}
              onChange={() => onToggleBpmLock()}
              label="BPM"
              onText="BPM LCK"
              offText="BPM FREE"
              title={bpmLocked ? 'BPM stays fixed when changing seed' : 'Freeze BPM when shuffling seed; manually editing Tempo enables this automatically'}
              ariaLabel="Toggle BPM lock during seed shuffle"
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            id="seed-input"
            type="text"
            value={seedInput}
            title="Enter a seed code to recreate a particular starting composition."
            onChange={(e) => onSeedInputChange(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono bg-[#000000] border border-[#ffffff] text-[#ffffff] focus:outline-none focus:border-[#ff0000]"
          />
          <button
            type="submit"
            className="px-2 py-1 text-[10px] font-mono border border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000] cursor-pointer whitespace-nowrap"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => onApplySeed(generateSeedCode())}
            title={genreLocked ? 'Roll new seed within current genre' : 'Roll random seed across all kits'}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-semibold bg-[#ff0000] border border-[#ff0000] text-[#000000] hover:bg-[#ffffff] hover:border-[#ffffff] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Dices className="w-3 h-3" />
            <span>Roll</span>
          </button>
        </div>
      </form>

      {patch.visual.mode === 'composite' && (
        <AudioControlRoutingPanel routes={patch.visual.audioControlRoutes ?? []} onChange={(audioControlRoutes) => onVisualChange({ audioControlRoutes })} />
      )}
      <GenreStudiesList
        patch={patch}
        allPresets={allPresets}
        onLoadPreset={onLoadPreset}
        onDeleteCustomPreset={onDeleteCustomPreset}
      />
    </div>
  );
};
