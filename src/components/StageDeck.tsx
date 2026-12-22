import React from 'react';
import { Dices, Trash2 } from 'lucide-react';
import { ALL_CHANNELS, CHANNEL_META } from '../data/presets';
import { AppView, ChannelId, StudioPatch } from '../types';
import { generateSeedCode } from '../utils/prng';
import { VintageFader, VintageKnob, VintageToggle } from './VintageControls';
import { VintageIndicator, VintageMeter, VintagePushButton } from './vintage';

interface StageMatrixRackProps {
  patch: StudioPatch;
  currentStep: number;
  onPatchChange: (updater: (prev: StudioPatch) => StudioPatch) => void;
  onAudition: (channel: ChannelId, ratioIndex?: number) => void;
  onNavigate: (view: AppView) => void;
  meterRms: number;
  meterPeak: number;
}

/** Compact 6-channel live matrix rack with vintage mini toggle switches and machined faders. */
export const StageMatrixRack: React.FC<StageMatrixRackProps> = ({
  patch,
  currentStep,
  onPatchChange,
  onAudition,
  onNavigate,
  meterRms,
  meterPeak,
}) => {
  const anySolo = ALL_CHANNELS.some((ch) => patch.synth[ch].solo);
  const mutedCount = ALL_CHANNELS.filter((ch) => patch.synth[ch].muted).length;
  const soloCount = ALL_CHANNELS.filter((ch) => patch.synth[ch].solo).length;
  const [matrixExpanded, setMatrixExpanded] = React.useState(false);

  return (
    <section className="vintage-rack-section vintage-rack-section--matrix shrink-0 px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="vintage-matrix-summary flex items-center gap-2 min-w-0 flex-1 cursor-pointer select-none text-left"
          aria-expanded={matrixExpanded}
          aria-controls="stage-live-matrix"
          onClick={() => setMatrixExpanded((expanded) => !expanded)}
        >
            <span className="vintage-matrix-summary__icon" aria-hidden="true">›</span>
            <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-white whitespace-nowrap">
              Live 6-Channel Matrix
            </span>
            <span className="vintage-matrix-summary__count">{patch.stepCount} STEPS</span>
            <span className="hidden md:inline font-mono text-[9px] text-[#ff0000] whitespace-nowrap">
              {mutedCount} MUTED · {soloCount} SOLO
            </span>
            <span className="vintage-matrix-summary__hint hidden lg:inline">{matrixExpanded ? "COLLAPSE" : "EXPAND"}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <VintageMeter value={meterRms} peak={meterPeak} type="vu" label="MASTER" width={88} height={40} showReadout={false} />
          <VintageMeter value={meterRms} peak={meterPeak} type="led" label="SIG" width={12} height={40} showReadout={false} />
          <VintageIndicator color="red" state={meterPeak > 0.96 ? "on" : "off"} label="PEAK" size="sm" />
          <button
            type="button"
            onClick={() => onNavigate("sequencer")}
            className="font-mono text-[10px] text-white hover:text-[#ff0000] underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            Full Sequencer
          </button>
        </div>
      </div>
        <div id="stage-live-matrix" className="vintage-matrix-content pt-2" hidden={!matrixExpanded}>
          <div className="pt-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 font-mono text-[8px] text-[#ff0000]">
              <span>SPACE: PLAY</span><span>1–6: MODES</span><span>[ / ]: STYLE</span><span>R: ROLL</span><span>I: POLARITY</span>
            </div>
          </div>
          <div className="divide-y divide-white pt-2">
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
  onToggleBpmLock: () => void;
  onSeedInputChange: (val: string) => void;
  onApplySeed: (seed: string) => void;
  onLoadPreset: (preset: StudioPatch) => void;
  onDeleteCustomPreset: (id: string) => void;
  onPatchChange: (updater: (prev: StudioPatch) => StudioPatch) => void;
  onVisualChange: (updates: Partial<StudioPatch['visual']>) => void;
}

/** Right console rack: Seed & Clock + 4 Vintage Rotary Knobs + Composition Studies. */
export const StageSideRack: React.FC<StageSideRackProps> = ({
  patch,
  allPresets,
  seedInput,
  bpmLocked,
  onToggleBpmLock,
  onSeedInputChange,
  onApplySeed,
  onLoadPreset,
  onDeleteCustomPreset,
  onPatchChange,
  onVisualChange,
}) => {
  return (
    <div className="vintage-rack flex-1 min-h-0 flex flex-col bg-[#000000]">
      {/* Seed & BPM Lock Module */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onApplySeed(seedInput);
        }}
        className="vintage-rack__seed shrink-0 p-3 border-b border-[#ffffff] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="seed-input"
            className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#ff0000]"
          >
            Synthesis Seed
          </label>
          <VintageToggle
            size="xs"
            inlineLabel
            checked={bpmLocked}
            onChange={() => onToggleBpmLock()}
            label="BPM LOCK"
            onText="BPM LCK"
            offText="BPM LCK"
            title={bpmLocked ? 'BPM frozen during seed shuffle' : 'Freeze BPM when shuffling seed'}
            ariaLabel="Toggle BPM lock during seed shuffle"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <input
            id="seed-input"
            type="text"
            value={seedInput}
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
            title={bpmLocked ? 'Roll new random seed (BPM frozen)' : 'Roll new random seed'}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono font-semibold bg-[#ff0000] border border-[#ff0000] text-[#ffffff] hover:bg-[#ffffff] hover:border-[#ffffff] hover:text-[#000000] cursor-pointer whitespace-nowrap transition-colors"
          >
            <Dices className="w-3 h-3" />
            <span>Roll</span>
          </button>
        </div>
      </form>

      {/* 4 Vintage Fluted Rotary Calibration Knobs */}
      <div className="vintage-rack__calibration shrink-0 p-3 border-b border-[#ffffff] space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#ffffff]">
            Master Calibration
          </span>
          <span className="font-mono text-[9px] text-[#ff0000]">Drag · Scroll · 2× Reset</span>
        </div>
        <div className="grid grid-cols-4 gap-1 py-1">
          <VintageKnob
            label="Tempo"
            value={patch.bpm}
            min={40}
            max={240}
            step={1}
            defaultValue={128}
            displayValue={`${patch.bpm}`}
            lockedBadge={bpmLocked}
            size={62}
            variant="moog"
            onChange={(v) => onPatchChange((p) => ({ ...p, bpm: v }))}
          />
          <VintageKnob
            label="Master"
            value={Math.round(patch.masterVolume * 100)}
            min={0}
            max={100}
            step={1}
            defaultValue={80}
            displayValue={`${Math.round(patch.masterVolume * 100)}%`}
            size={54}
            variant="chrome"
            onChange={(v) => onPatchChange((p) => ({ ...p, masterVolume: v / 100 }))}
          />
          <VintageKnob
            label="Density"
            value={Math.round(patch.visual.complexity * 100)}
            min={0}
            max={100}
            step={1}
            defaultValue={65}
            displayValue={`${Math.round(patch.visual.complexity * 100)}%`}
            size={54}
            variant="roland"
            onChange={(v) => onVisualChange({ complexity: v / 100 })}
          />
          <VintageKnob
            label="Zoom"
            value={Math.round(patch.visual.vectorScale * 100)}
            min={45}
            max={140}
            step={1}
            defaultValue={85}
            displayValue={`${Math.round(patch.visual.vectorScale * 100)}%`}
            size={54}
            variant="bakelite"
            onChange={(v) => onVisualChange({ vectorScale: v / 100 })}
          />
        </div>
      </div>

      {/* Composition Studies List */}
      <div className="vintage-rack__studies flex-1 min-h-0 flex flex-col p-3 gap-2">
        <div className="flex items-baseline justify-between shrink-0">
          <h2 className="font-mono text-[10px] font-semibold tracking-wider uppercase text-[#ffffff]">
            Composition Studies
          </h2>
          <span className="font-mono text-[10px] tabular-nums text-[#ff0000]">
            {allPresets.length}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#ffffff] border border-[#ffffff]">
          {allPresets.map((preset) => {
            const active = preset.id === patch.id;
            return (
              <div
                key={preset.id}
                className={`vintage-study-row flex items-center justify-between gap-2 px-2 py-2 transition-colors ${active ? 'is-active' : ''} ${
                  active ? 'bg-[#ffffff] text-[#000000]' : 'bg-[#000000] text-[#ffffff] hover:bg-[#ff0000]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onLoadPreset(preset)}
                  className="text-left min-w-0 flex-1 cursor-pointer"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-semibold truncate">{preset.name}</span>
                    <span
                      className={`font-mono text-[9px] tabular-nums shrink-0 ${
                        active ? 'text-[#ff0000]' : 'text-[#ffffff]'
                      }`}
                    >
                      {preset.bpm}
                    </span>
                  </div>
                </button>

                {preset.isCustom && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomPreset(preset.id)}
                    title={`Delete ${preset.name}`}
                    aria-label={`Delete ${preset.name}`}
                    className={`p-0.5 cursor-pointer shrink-0 ${
                      active ? 'text-[#ff0000]' : 'text-[#ffffff] hover:text-[#000000]'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
