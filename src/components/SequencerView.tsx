import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  ListMusic,
  Lock,
  Play,
  RotateCcw,
  Shuffle,
  Trash2,
  Unlock,
} from 'lucide-react';
import { getArrangement, sectionAt, totalBars } from '../audio/arrangement';
import {
  ALL_CHANNELS,
  CHANNEL_META,
  createEmptySteps,
  generateSeededPatterns,
} from '../data/presets';
import { ChannelId, StudioPatch } from '../types';
import { generateSeedCode } from '../utils/prng';
import { ArrangementPanel } from './ArrangementPanel';
import { GenreStudiesList } from './GenreStudiesList';
import { KitSelector } from './KitSelector';
import { SequencerTools } from './SequencerTools';

interface SequencerViewProps {
  patch: StudioPatch;
  allPresets: StudioPatch[];
  currentStep: number;
  bpmLocked: boolean;
  genreLocked: boolean;
  onToggleBpmLock: () => void;
  onToggleGenreLock: () => void;
  onPatchChange: (updater: (prev: StudioPatch) => StudioPatch) => void;
  onApplySeed: (seed: string) => void;
  onLoadPreset: (preset: StudioPatch) => void;
  onDeleteCustomPreset: (id: string) => void;
  onAudition: (channel: ChannelId, ratioIndex?: number) => void;
  onSavePreset: (name: string) => void;
}

export const SequencerView: React.FC<SequencerViewProps> = ({
  patch,
  allPresets,
  currentStep,
  bpmLocked,
  genreLocked,
  onToggleBpmLock,
  onToggleGenreLock,
  onPatchChange,
  onApplySeed,
  onLoadPreset,
  onDeleteCustomPreset,
  onAudition,
  onSavePreset,
}) => {
  const [editMode, setEditMode] = useState<'trigger' | 'ratchet' | 'ratio'>('trigger');
  const [showCompositions, setShowCompositions] = useState(true);
  const [songStep, setSongStep] = useState(-1);
  const stepCount = patch.stepCount;

  useEffect(() => {
    const onSong = (e: Event) => setSongStep((e as CustomEvent<number>).detail);
    window.addEventListener('syntaxstep-song', onSong);
    return () => window.removeEventListener('syntaxstep-song', onSong);
  }, []);

  const sections = getArrangement(patch);
  const activeSection = songStep >= 0 && totalBars(sections) ? sectionAt(sections, songStep) : null;

  const getChannelTag = (ch: ChannelId): string => {
    const v = patch.synth[ch];
    if (ch === 'byte' && v && 'bass' in v && v.bass) return `${CHANNEL_META[ch].shortName} · ${v.bass.type.toUpperCase()}`;
    if (v && 'instrument' in v && v.instrument) return `${CHANNEL_META[ch].shortName} · ${v.instrument.toUpperCase()}`;
    return CHANNEL_META[ch].shortName;
  };

  const handleStepClick = (channel: ChannelId, idx: number, shiftKey: boolean) => {
    onPatchChange((prev) => {
      const nextSteps = prev.patterns[channel].map((s) => ({ ...s }));
      const cell = nextSteps[idx];

      if (editMode === 'ratchet' || shiftKey) {
        if (!cell.active) {
          cell.active = true;
          cell.ratchet = 2;
        } else {
          cell.ratchet = ((cell.ratchet % 4) + 1) as 1 | 2 | 3 | 4;
        }
      } else if (editMode === 'ratio') {
        if (!cell.active) cell.active = true;
        cell.ratioIndex = (cell.ratioIndex + 1) % prev.intervalRatios.length;
      } else {
        cell.active = !cell.active;
      }

      return {
        ...prev,
        patterns: { ...prev.patterns, [channel]: nextSteps },
      };
    });
  };

  const shiftChannel = (channel: ChannelId, delta: number) => {
    onPatchChange((prev) => {
      const len = prev.stepCount;
      const src = prev.patterns[channel];
      const next = src.map((s) => ({ ...s }));
      for (let i = 0; i < len; i++) {
        const from = (i - delta + len * 4) % len;
        next[i] = { ...src[from] };
      }
      return { ...prev, patterns: { ...prev.patterns, [channel]: next } };
    });
  };

  const clearChannel = (channel: ChannelId) => {
    onPatchChange((prev) => ({
      ...prev,
      patterns: { ...prev.patterns, [channel]: createEmptySteps() },
    }));
  };

  const randomizeBySeed = () => {
    const newSeed = generateSeedCode();
    onPatchChange((prev) => ({
      ...prev,
      seed: newSeed,
      patterns: generateSeededPatterns(newSeed, prev.stepCount, prev.intervalRatios.length),
    }));
  };

  return (
    <div className="space-y-6 py-6">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/30 pb-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-wider text-[#ff0000]">
            <span>{patch.genre ? patch.genre.replace(/-/g, ' ') : 'Studio Study'}</span>
            <span className="text-white/60">·</span>
            <span className="text-[#ffffff]">{patch.name}</span>
            <span className="text-white/60">·</span>
            <span className="tabular-nums text-[#ffffff]">{patch.bpm} BPM</span>
            <span className="text-white/60">·</span>
            <span className="text-[#ff0000]">{(patch.kit ?? 'synth').toUpperCase()} KIT</span>
            {activeSection && (
              <>
                <span className="text-white/60">·</span>
                <span className="text-[#000000] bg-[#ff0000] px-1.5 py-0.5 font-semibold">
                  {activeSection.section.name}
                </span>
              </>
            )}
          </div>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#ffffff]">
            10-Channel Drum Kit &amp; Synth Matrix
          </h2>
          <p className="mt-1 text-sm text-[#ffffff]">
            {patch.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={showCompositions}
            onClick={() => setShowCompositions((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border cursor-pointer whitespace-nowrap transition-colors ${
              showCompositions
                ? 'bg-[#ff0000] border-[#ff0000] text-[#000000] font-semibold'
                : 'bg-[#000000] border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Compositions ({allPresets.length})</span>
          </button>
          <KitSelector
            value={patch.kit ?? 'synth'}
            onChange={(kit) => onPatchChange((p) => ({ ...p, kit }))}
          />
          <div className="flex items-center border border-white/45">
            {(
              [
                { id: 'trigger', label: 'Trigger' },
                { id: 'ratchet', label: 'Ratchet' },
                { id: 'ratio', label: 'Interval' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                aria-pressed={editMode === mode.id}
                onClick={() => setEditMode(mode.id)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  editMode === mode.id
                    ? 'bg-[#ffffff] text-[#000000] font-semibold'
                    : 'bg-[#000000] text-white/85 hover:text-[#ff0000]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center border border-white/45">
            {([16, 32] as const).map((len) => (
              <button
                key={len}
                type="button"
                aria-pressed={patch.stepCount === len}
                onClick={() => onPatchChange((p) => ({ ...p, stepCount: len }))}
                className={`px-3 py-1.5 text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                  patch.stepCount === len
                    ? 'bg-[#ffffff] text-[#000000] font-semibold'
                    : 'bg-[#000000] text-white/85 hover:text-[#ff0000]'
                }`}
              >
                {len}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={randomizeBySeed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000] cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Seed Pattern</span>
          </button>

          <button
            type="button"
            onClick={onToggleBpmLock}
            aria-pressed={bpmLocked}
            title={bpmLocked ? 'BPM frozen during seed shuffle (click to unlock)' : 'Freeze BPM when shuffling seed'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border cursor-pointer whitespace-nowrap transition-colors ${
              bpmLocked
                ? 'bg-[#ffffff] border-[#ffffff] text-[#000000] font-semibold'
                : 'bg-[#000000] border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]'
            }`}
          >
            {bpmLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{bpmLocked ? `${patch.bpm} BPM Locked` : 'Lock BPM'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleGenreLock}
            aria-pressed={genreLocked}
            title={genreLocked ? 'Seed rolls stay in the current genre and kit' : 'Allow seed rolls across all kits and genres'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border cursor-pointer whitespace-nowrap transition-colors ${
              genreLocked
                ? 'bg-[#ffffff] border-[#ffffff] text-[#000000] font-semibold'
                : 'bg-[#000000] border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000]'
            }`}
          >
            {genreLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{genreLocked ? 'Genre Locked' : 'Genre Free'}</span>
          </button>

          <button
            type="button"
            onClick={() => onApplySeed(generateSeedCode())}
            title={bpmLocked ? 'Shuffle full patch seed (BPM frozen)' : 'Shuffle full patch seed'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#ff0000] bg-[#ff0000] text-[#000000] hover:bg-[#000000] hover:text-[#ff0000] cursor-pointer whitespace-nowrap font-semibold"
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Seed Full Patch</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onPatchChange((prev) => ({
                ...prev,
                patterns: {
                  sub: createEmptySteps(),
                  click: createEmptySteps(),
                  tone: createEmptySteps(),
                  noise: createEmptySteps(),
                  grain: createEmptySteps(),
                  byte: createEmptySteps(),
                  perc: createEmptySteps(),
                  lead: createEmptySteps(),
                  arp: createEmptySteps(),
                  sfx: createEmptySteps(),
                },
              }))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#ffffff] bg-[#000000] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear All</span>
          </button>
        </div>
      </div>

      {/* Compositions Sidebar + 10-Channel Step Grid */}
      <div className={showCompositions ? 'grid grid-cols-1 xl:grid-cols-[290px_minmax(0,1fr)] gap-6 items-start' : 'block'}>
        {showCompositions && (
          <aside
            aria-label="Composition studies browser"
            className="flex flex-col border border-[#ffffff] bg-[#000000] h-[380px] xl:h-[760px] xl:sticky xl:top-16"
          >
            <GenreStudiesList
              patch={patch}
              allPresets={allPresets}
              onLoadPreset={onLoadPreset}
              onDeleteCustomPreset={onDeleteCustomPreset}
            />
          </aside>
        )}

      <div className="min-w-0 space-y-8">
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[780px] space-y-2.5">
          <div className="grid grid-cols-[200px_1fr_84px] gap-4 items-center">
            <div className="text-[11px] font-mono text-[#ff0000]">Channel / Actions</div>
            <div
              className="grid gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${stepCount}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: stepCount }, (_, i) => {
                const isNow = i === currentStep;
                const isBar = i % 4 === 0;
                return (
                  <div
                    key={i}
                    className={`text-center font-mono text-[10px] tabular-nums pb-1 ${
                      isNow
                        ? 'text-[#ff0000] font-bold'
                        : isBar
                        ? 'text-[#ffffff] font-semibold'
                        : 'text-[#ffffff]'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </div>
                );
              })}
            </div>
            <div className="text-right text-[11px] font-mono text-[#ff0000]">Prob %</div>
          </div>

          {ALL_CHANNELS.map((ch) => {
            const voice = patch.synth[ch];
            const meta = CHANNEL_META[ch];
            const steps = patch.patterns[ch].slice(0, stepCount);
            const mutedInSection = Boolean(activeSection?.section.off.includes(ch));

            return (
              <div
                key={ch}
                className={`grid grid-cols-[200px_1fr_84px] gap-4 items-center py-2.5 border-t border-white/20 ${mutedInSection ? 'opacity-50' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-[#ffffff] truncate block">
                      {meta.name}
                    </span>
                    <div className="flex items-center gap-1.5 text-[10px] text-[#ff0000] font-mono truncate">
                      <span>{getChannelTag(ch)}</span>
                      {mutedInSection && <span className="text-white/80">OFF</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAudition(ch)}
                      title={`Audition ${meta.name}`}
                      aria-label={`Audition ${meta.name}`}
                      className="p-1 border border-[#ffffff] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000] cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftChannel(ch, -1)}
                      title="Shift left"
                      aria-label={`Shift ${meta.name} left`}
                      className="p-1 border border-[#ffffff] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000] cursor-pointer"
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => shiftChannel(ch, 1)}
                      title="Shift right"
                      aria-label={`Shift ${meta.name} right`}
                      className="p-1 border border-[#ffffff] text-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000] cursor-pointer"
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => clearChannel(ch)}
                      title="Clear channel"
                      aria-label={`Clear ${meta.name}`}
                      className="p-1 border border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div
                  className="grid gap-[3px]"
                  style={{ gridTemplateColumns: `repeat(${stepCount}, minmax(0, 1fr))` }}
                >
                  {steps.map((cell, idx) => {
                    const isNow = idx === currentStep;
                    const isBeat = idx % 4 === 0;
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={cell.active}
                        aria-label={`${meta.name} step ${idx + 1}`}
                        onClick={(e) => handleStepClick(ch, idx, e.shiftKey)}
                        title={`Step ${idx + 1} · ${cell.ratchet}× · Ratio ${patch.intervalRatios[cell.ratioIndex] ?? 1}`}
                        className={`relative h-9 border transition-colors cursor-pointer flex items-center justify-center font-mono text-[10px] tabular-nums focus-visible:outline-2 focus-visible:outline-[#ff0000] focus-visible:outline-offset-[-1px] ${
                          cell.active
                            ? isNow
                              ? 'bg-[#ff0000] border-[#ff0000] text-[#000000] font-bold'
                              : 'bg-[#ffffff] border-[#ffffff] text-[#000000] font-semibold'
                            : isNow
                            ? 'bg-[#000000] border-[#ff0000] text-[#ff0000]'
                            : isBeat
                            ? 'bg-[#000000] border-white/55 hover:border-[#ff0000] text-transparent'
                            : 'bg-[#000000] border-white/20 hover:bg-[#ff0000] hover:border-[#ff0000] text-transparent'
                        }`}
                      >
                        {cell.active && editMode === 'ratio' ? (
                          <span>{cell.ratioIndex + 1}</span>
                        ) : cell.active && cell.ratchet > 1 ? (
                          <span>{cell.ratchet}×</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col items-end gap-0.5">
                  <span className="font-mono text-xs tabular-nums text-[#ffffff]">
                    {voice.probability}%
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={voice.probability}
                    aria-label={`${meta.name} trigger probability`}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onPatchChange((prev) => ({
                        ...prev,
                        synth: {
                          ...prev.synth,
                          [ch]: { ...prev.synth[ch], probability: val },
                        },
                      }));
                    }}
                    className="studio-slider"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ArrangementPanel patch={patch} onPatchChange={onPatchChange} />

      <SequencerTools
        patch={patch}
        onPatchChange={onPatchChange}
        onSavePreset={onSavePreset}
      />
      </div>
      </div>
    </div>
  );
};
