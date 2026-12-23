import React, { useEffect, useState } from 'react';
import { getArrangement, sectionAt, Section, totalBars } from '../audio/arrangement';
import { ChannelFx, getFx } from '../audio/fxBus';
import { ALL_CHANNELS } from '../data/presets';
import type { ChannelId, StudioPatch } from '../types';

const SLIDERS: [keyof ChannelFx, string, number, number, number][] = [
  ['tune', 'Tune (semitones)', -24, 24, 1], ['attack', 'Attack ×', 0.2, 20, 0.2], ['decay', 'Decay ×', 0.2, 4, 0.1],
  ['cutoff', 'Filter cutoff', 150, 18000, 50], ['resonance', 'Resonance', 0.1, 18, 0.1], ['drive', 'Drive', 0, 1, 0.01],
  ['chorus', 'Chorus', 0, 1, 0.01], ['delay', 'Delay send', 0, 0.8, 0.01], ['reverb', 'Reverb send', 0, 1, 0.01], ['pan', 'Pan', -1, 1, 0.05],
];
const button = 'border border-[#ff0000] px-2 py-1 text-xs cursor-pointer';

export const ArrangementPanel: React.FC<{ patch: StudioPatch; onPatchChange: (fn: (p: StudioPatch) => StudioPatch) => void }> = ({ patch, onPatchChange }) => {
  const sections = getArrangement(patch);
  const bars = totalBars(sections);
  const [songStep, setSongStep] = useState(-1);
  const [picked, setPicked] = useState(0);
  const [channel, setChannel] = useState<ChannelId>('lead');
  useEffect(() => {
    const on = (e: Event) => setSongStep((e as CustomEvent<number>).detail);
    window.addEventListener('syntaxstep-song', on);
    return () => window.removeEventListener('syntaxstep-song', on);
  }, []);
  const now = songStep >= 0 && bars ? sectionAt(sections, songStep) : null;
  const set = (next: Section[] | undefined) => onPatchChange((p) => ({ ...p, arrangement: next }));
  const section = sections[Math.min(picked, sections.length - 1)];
  const edit = (change: Partial<Section>) => set(sections.map((s) => (s === section ? { ...s, ...change } : s)));
  const fx = getFx(patch, channel);

  return (
    <div className="space-y-3 border-t border-[#ffffff] pt-3 text-[#ffffff]">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">Arrangement · {bars ? `${bars} bars` : 'pattern loop'}{now ? ` · bar ${now.songBar + 1}` : ''}</h4>
        <button type="button" className={button} onClick={() => set(bars ? [] : undefined)}>{bars ? 'Loop pattern only' : 'Play full song'}</button>
      </div>
      <div className="flex w-full gap-px overflow-x-auto">
        {sections.map((s, i) => (
          <button
            key={i}
            type="button"
            style={{ flexGrow: s.bars, flexBasis: 0 }}
            onClick={() => {
              setPicked(i);
              window.dispatchEvent(new CustomEvent('syntaxstep-jump', { detail: totalBars(sections.slice(0, i)) * 16 }));
            }}
            className={`min-w-14 border border-[#ff0000] py-2 text-xs cursor-pointer ${now?.index === i ? 'bg-[#ff0000]' : picked === i ? 'bg-[#ffffff] text-[#000000]' : 'bg-[#000000]'}`}
          >
            {s.name}<br />{s.bars}
          </button>
        ))}
      </div>
      {section && (
        <div className="flex flex-wrap items-center gap-1">
          <label className="text-xs">
            Bars{' '}
            <select value={section.bars} onChange={(e) => edit({ bars: Number(e.target.value) })} className="bg-[#000000] border border-[#ff0000]">
              {[2, 4, 8].filter((n) => bars - section.bars + n >= 16 && bars - section.bars + n <= 32 || n === section.bars).map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          {ALL_CHANNELS.map((c) => (
            <button key={c} type="button" aria-pressed={!section.off.includes(c)} className={`${button} ${section.off.includes(c) ? 'opacity-40' : 'bg-[#ff0000]'}`}
              onClick={() => edit({ off: section.off.includes(c) ? section.off.filter((x) => x !== c) : [...section.off, c] })}>{c}</button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <h4 className="text-sm font-semibold">Sound and effects</h4>
        <select aria-label="Effects channel" value={channel} onChange={(e) => setChannel(e.target.value as ChannelId)} className="bg-[#000000] border border-[#ff0000] text-xs">
          {ALL_CHANNELS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button type="button" className={button} onClick={() => onPatchChange((p) => ({ ...p, channelFx: { ...p.channelFx, [channel]: undefined } }))}>Reset</button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {SLIDERS.map(([key, label, min, max, step]) => (
          <label key={key} className="text-xs">
            {label}: {Math.round(fx[key] * 100) / 100}
            <input type="range" className="w-full accent-[#ff0000]" min={min} max={max} step={step} value={fx[key]}
              onChange={(e) => onPatchChange((p) => ({ ...p, channelFx: { ...p.channelFx, [channel]: { ...p.channelFx?.[channel], [key]: Number(e.target.value) } } }))} />
          </label>
        ))}
      </div>
    </div>
  );
};
