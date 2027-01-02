import React from 'react';
import type { AudioControlRoute } from '../types';

interface AudioControlRoutingPanelProps {
  routes: AudioControlRoute[];
  onChange: (routes: AudioControlRoute[]) => void;
}

const TARGETS: Array<{ value: AudioControlRoute['target']; label: string }> = [
  { value: 'complexity', label: 'Complexity' },
  { value: 'barcodeDensity', label: 'Density' },
  { value: 'glow', label: 'Glow' },
  { value: 'vectorScale', label: 'Scale' },
];

export const AudioControlRoutingPanel: React.FC<AudioControlRoutingPanelProps> = ({ routes, onChange }) => {
  const [expanded, setExpanded] = React.useState(false);
  const update = (id: string, changes: Partial<AudioControlRoute>) => {
    onChange(routes.map((route) => route.id === id ? { ...route, ...changes } : route));
  };
  const add = () => {
    const nextId = routes.reduce((max, route) => {
      const match = /^audio-route-(\d+)$/.exec(route.id);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0) + 1;
    onChange([...routes, {
      id: `audio-route-${nextId}`, enabled: true, minHz: 80, maxHz: 250,
      target: 'complexity', amount: 0.5, smoothing: 0.72,
    }]);
  };

  return (
    <section className="shrink-0 border-b border-white bg-black text-white">
      <button type="button" onClick={() => setExpanded((value) => !value)}
        className="flex w-full items-center justify-between px-3 py-2 text-left font-mono text-[10px] uppercase tracking-wider hover:text-[#ff0000]"
        aria-expanded={expanded}>
        <span className="text-[#ff0000]">Composite audio routing · {routes.length}/4</span>
        <span>{expanded ? '−' : '+'}</span>
      </button>
      {expanded && (
        <div className="space-y-3 px-3 pb-3">
          <p className="font-mono text-[9px] leading-relaxed text-white/70">
            Spectrum energy in each frequency range adds to a visual control. Amount sets depth; smoothing damps movement. Saved with this project.
          </p>
          {routes.map((route) => (
            <div key={route.id} className="space-y-2 border border-white p-2">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-mono text-[9px] uppercase">
                  <input type="checkbox" checked={route.enabled} onChange={(event) => update(route.id, { enabled: event.target.checked })} />
                  {route.id}
                </label>
                <button type="button" onClick={() => onChange(routes.filter((item) => item.id !== route.id))}
                  className="font-mono text-[9px] text-[#ff0000] underline underline-offset-2">Remove</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 font-mono text-[9px] uppercase text-white/70">
                  From Hz
                  <input type="number" min={20} max={19999} step={1} value={route.minHz}
                    onChange={(event) => update(route.id, { minHz: Math.max(20, Math.min(route.maxHz - 1, Number(event.target.value) || 20)) })}
                    className="w-full border border-white bg-black px-1.5 py-1 text-[10px] text-white" />
                </label>
                <label className="space-y-1 font-mono text-[9px] uppercase text-white/70">
                  To Hz
                  <input type="number" min={21} max={20000} step={1} value={route.maxHz}
                    onChange={(event) => update(route.id, { maxHz: Math.max(route.minHz + 1, Math.min(20000, Number(event.target.value) || route.minHz + 1)) })}
                    className="w-full border border-white bg-black px-1.5 py-1 text-[10px] text-white" />
                </label>
              </div>
              <label className="block space-y-1 font-mono text-[9px] uppercase text-white/70">
                Control
                <select value={route.target} onChange={(event) => update(route.id, { target: event.target.value as AudioControlRoute['target'] })}
                  className="w-full border border-white bg-black px-1.5 py-1 text-[10px] text-white">
                  {TARGETS.map((target) => <option key={target.value} value={target.value}>{target.label}</option>)}
                </select>
              </label>
              <label className="block space-y-1 font-mono text-[9px] uppercase text-white/70">
                Amount · {route.amount.toFixed(2)}
                <input type="range" min={-1.5} max={1.5} step={0.05} value={route.amount}
                  onChange={(event) => update(route.id, { amount: Number(event.target.value) })}
                  className="w-full accent-[#ff0000]" />
              </label>
              <label className="block space-y-1 font-mono text-[9px] uppercase text-white/70">
                Smoothing · {route.smoothing.toFixed(2)}
                <input type="range" min={0} max={0.98} step={0.01} value={route.smoothing}
                  onChange={(event) => update(route.id, { smoothing: Number(event.target.value) })}
                  className="w-full accent-[#ff0000]" />
              </label>
            </div>
          ))}
          {routes.length === 0 && <p className="font-mono text-[9px] text-white/60">No frequency routes assigned.</p>}
          <button type="button" onClick={add} disabled={routes.length >= 4}
            className="w-full border border-[#ff0000] px-2 py-1.5 font-mono text-[9px] uppercase text-[#ff0000] hover:bg-[#ff0000] hover:text-black disabled:opacity-40 disabled:cursor-not-allowed">
            Add frequency route
          </button>
        </div>
      )}
    </section>
  );
};
