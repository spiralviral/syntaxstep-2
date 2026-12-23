import React from 'react';
import {
  ArpDirection,
  ArpWave,
  ChannelId,
  LeadWave,
  PercMode,
  SfxMode,
  StudioPatch,
} from '../types';
import { KitSelector } from './KitSelector';
import { VintagePushButton } from './vintage';

import { INSTRUMENTS } from '../audio/instruments';

interface ExtendedSynthesisPanelProps {
  patch: StudioPatch;
  onPatchChange: (updater: (prev: StudioPatch) => StudioPatch) => void;
  onAudition: (channel: ChannelId, ratioIndex?: number) => void;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  onChange: (value: number) => void;
}> = ({ label, value, unit, min, max, step, decimals = 0, onChange }) => (
  <label className="block space-y-1">
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-xs text-[#ffffff]">{label}</span>
      <span className="font-mono text-xs tabular-nums text-[#ffffff]">
        {value.toFixed(decimals)}
        {unit && <span className="text-[#ff0000] ml-1">{unit}</span>}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="studio-slider"
    />
  </label>
);

const Segmented: React.FC<{
  label: string;
  options: string[];
  value: string;
  onChange: (val: string) => void;
}> = ({ label, options, value, onChange }) => (
  <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
    {options.map((opt) => {
      const active = opt === value;
      return (
        <button
          key={opt}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(opt)}
          className={`px-2 py-1 text-[10px] font-mono uppercase border cursor-pointer transition-colors ${
            active
              ? 'bg-[#ff0000] text-[#000000] border-[#ff0000] font-semibold'
              : 'bg-[#000000] text-[#ffffff] border-[#ffffff] hover:bg-[#ffffff] hover:text-[#000000]'
          }`}
        >
          {opt}
        </button>
      );
    })}
  </div>
);

export const ExtendedSynthesisPanel: React.FC<ExtendedSynthesisPanelProps> = ({
  patch,
  onPatchChange,
  onAudition,
}) => {
  const { perc, lead, arp, sfx } = patch.synth;

  return (
    <div className="space-y-6 pt-6 border-t border-[#ffffff]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#ffffff]">Drum Kit &amp; Extended Voices</h3>
          <p className="text-xs text-[#ff0000]">
            Modeled 707, 808, 909 &amp; 404 drum kits plus Kit Perc, G-Funk Lead, Arpeggiator &amp; FX
          </p>
        </div>
        <KitSelector
          value={patch.kit ?? 'synth'}
          onChange={(kit) => onPatchChange((p) => ({ ...p, kit }))}
        />
      </div>

      <div className="flex flex-wrap gap-4">
        {([['perc', 'Percussion'], ['lead', 'Lead'], ['arp', 'Arp'], ['grain', 'Texture']] as const).map(([lane, label]) => (
          <label key={lane} className="flex flex-col gap-1 text-xs text-[#ffffff]">
            {label} instrument
            <select
              value={patch.synth[lane].instrument ?? ''}
              onChange={(e) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, [lane]: { ...p.synth[lane], instrument: e.target.value || undefined } } }))}
              className="bg-[#000000] border border-[#ff0000] text-[#ffffff] px-2 py-1"
            >
              <option value="">Original voice</option>
              {Object.entries(INSTRUMENTS).map(([id, i]) => (
                <option key={id} value={id}>{i.label}</option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <section className="space-y-4 border-t border-[#ffffff] pt-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-base font-semibold text-[#ffffff]">Kit Perc / Tom</h4>
              <p className="text-xs text-[#ff0000]">Cowbell, tom, conga &amp; chord stab</p>
            </div>
            <VintagePushButton label="TEST" mode="momentary" variant="red" size="sm" onClick={() => onAudition('perc', 1)} ariaLabel="Audition Kit Perc" />
          </div>
          <Segmented
            label="Perc mode"
            options={['tom', 'cowbell', 'conga', 'stab']}
            value={perc.mode}
            onChange={(m) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, perc: { ...p.synth.perc, mode: m as PercMode } } }))}
          />
          <div className="grid grid-cols-2 gap-4">
            <SliderRow label="Pitch" value={perc.freqHz} unit="Hz" min={80} max={2200} step={10} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, perc: { ...p.synth.perc, freqHz: v } } }))} />
            <SliderRow label="Decay" value={perc.decayMs} unit="ms" min={25} max={500} step={5} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, perc: { ...p.synth.perc, decayMs: v } } }))} />
            <SliderRow label="Drive" value={perc.drive * 100} unit="%" min={0} max={100} step={1} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, perc: { ...p.synth.perc, drive: v / 100 } } }))} />
            <SliderRow label="Level" value={perc.level * 100} unit="%" min={0} max={100} step={1} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, perc: { ...p.synth.perc, level: v / 100 } } }))} />
          </div>
        </section>

        <section className="space-y-4 border-t border-[#ffffff] pt-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-base font-semibold text-[#ffffff]">G-Funk Lead</h4>
              <p className="text-xs text-[#ff0000]">Mono portamento glide &amp; vibrato whistle</p>
            </div>
            <VintagePushButton label="TEST" mode="momentary" variant="red" size="sm" onClick={() => onAudition('lead', 3)} ariaLabel="Audition G-Funk Lead" />
          </div>
          <Segmented
            label="Lead waveform"
            options={['sine', 'triangle', 'sawtooth']}
            value={lead.wave}
            onChange={(w) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, wave: w as LeadWave } } }))}
          />
          <div className="grid grid-cols-2 gap-4">
            <SliderRow label="Base Pitch" value={lead.baseFreqHz} unit="Hz" min={80} max={1600} step={5} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, baseFreqHz: v } } }))} />
            <SliderRow label="Glide" value={lead.glideMs} unit="ms" min={0} max={420} step={5} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, glideMs: v } } }))} />
            <SliderRow label="Gate" value={lead.gateMs} unit="ms" min={40} max={900} step={10} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, gateMs: v } } }))} />
            <SliderRow label="Cutoff" value={lead.cutoffHz} unit="Hz" min={300} max={11000} step={50} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, cutoffHz: v } } }))} />
            <SliderRow label="Vibrato Hz" value={lead.vibratoHz} unit="Hz" min={0} max={12} step={0.1} decimals={1} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, vibratoHz: v } } }))} />
            <SliderRow label="Vibrato Depth" value={lead.vibratoDepth * 100} unit="%" min={0} max={100} step={1} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, lead: { ...p.synth.lead, vibratoDepth: v / 100 } } }))} />
          </div>
        </section>

        <section className="space-y-4 border-t border-[#ffffff] pt-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-base font-semibold text-[#ffffff]">Arpeggiator</h4>
              <p className="text-xs text-[#ff0000]">Tempo-synced interval ratio arpeggio</p>
            </div>
            <VintagePushButton label="TEST" mode="momentary" variant="red" size="sm" onClick={() => onAudition('arp', 0)} ariaLabel="Audition Arpeggiator" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Arp waveform"
              options={['sawtooth', 'square', 'triangle']}
              value={arp.wave}
              onChange={(w) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, wave: w as ArpWave } } }))}
            />
            <Segmented
              label="Arp direction"
              options={['up', 'down', 'updown', 'random']}
              value={arp.direction}
              onChange={(d) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, direction: d as ArpDirection } } }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <SliderRow label="Base Pitch" value={arp.baseFreqHz} unit="Hz" min={80} max={1200} step={5} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, baseFreqHz: v } } }))} />
            <SliderRow label="Cutoff" value={arp.cutoffHz} unit="Hz" min={250} max={9000} step={50} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, cutoffHz: v } } }))} />
            <SliderRow label="Gate" value={arp.gateMs} unit="ms" min={20} max={360} step={5} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, gateMs: v } } }))} />
            <div className="flex items-end gap-2">
              <Segmented
                label="Arp rate"
                options={['1', '2', '4']}
                value={String(arp.rate)}
                onChange={(r) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, rate: Number(r) as 1 | 2 | 4 } } }))}
              />
              <Segmented
                label="Arp octaves"
                options={['1', '2']}
                value={String(arp.octaves)}
                onChange={(o) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, arp: { ...p.synth.arp, octaves: Number(o) as 1 | 2 } } }))}
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 border-t border-[#ffffff] pt-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-base font-semibold text-[#ffffff]">FX / Riser</h4>
              <p className="text-xs text-[#ff0000]">Laser zap, riser, downlifter, siren &amp; sub drop</p>
            </div>
            <VintagePushButton label="TEST" mode="momentary" variant="red" size="sm" onClick={() => onAudition('sfx')} ariaLabel="Audition FX synth" />
          </div>
          <Segmented
            label="FX mode"
            options={['laser', 'riser', 'down', 'siren', 'subdrop']}
            value={sfx.mode}
            onChange={(m) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, sfx: { ...p.synth.sfx, mode: m as SfxMode } } }))}
          />
          <div className="grid grid-cols-2 gap-4">
            <SliderRow label="Start Freq" value={sfx.startFreqHz} unit="Hz" min={40} max={9000} step={20} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, sfx: { ...p.synth.sfx, startFreqHz: v } } }))} />
            <SliderRow label="End Freq" value={sfx.endFreqHz} unit="Hz" min={25} max={9000} step={20} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, sfx: { ...p.synth.sfx, endFreqHz: v } } }))} />
            <SliderRow label="Duration" value={sfx.durationMs} unit="ms" min={60} max={2000} step={10} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, sfx: { ...p.synth.sfx, durationMs: v } } }))} />
            <SliderRow label="Resonance" value={sfx.q} unit="Q" min={0.8} max={18} step={0.2} decimals={1} onChange={(v) => onPatchChange((p) => ({ ...p, synth: { ...p.synth, sfx: { ...p.synth.sfx, q: v } } }))} />
          </div>
        </section>
      </div>
    </div>
  );
};
