import React, { useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { getTempoAtTime } from '../audio/beatTimeline';
import type { TempoPoint, TrackTempoMode } from '../types';

interface TempoMapEditorProps {
  tempoMap: TempoPoint[];
  tempoMode: TrackTempoMode;
  flatBpm: number;
  hasDetectedTempo: boolean;
  manualFlatTempo: boolean;
  durationSec: number;
  playheadSec: number;
  dynamicSyncActive?: boolean;
  onTempoMapChange: (next: TempoPoint[]) => void;
  onFlatBpmChange: (bpm: number) => void;
  onSelectMode: (mode: 'flat' | 'dynamic') => void;
}

function timeLabel(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}`;
}

function tidyMap(points: TempoPoint[], durationSec: number): TempoPoint[] {
  const sorted = points.map((point) => ({
    timeSec: Math.max(0, Math.min(Math.max(0, durationSec - 0.1), Number(point.timeSec))),
    bpm: Math.max(40, Math.min(240, Number(point.bpm))),
  })).filter((point) => Number.isFinite(point.timeSec) && Number.isFinite(point.bpm))
    .sort((a, b) => a.timeSec - b.timeSec);
  if (!sorted.length) return [{ timeSec: 0, bpm: 120 }];
  sorted[0] = { ...sorted[0], timeSec: 0 };
  const unique: TempoPoint[] = [];
  for (const point of sorted) {
    if (!unique.length || point.timeSec - unique[unique.length - 1].timeSec >= 0.25) {
      unique.push({ timeSec: Number(point.timeSec.toFixed(2)), bpm: Number(point.bpm.toFixed(1)) });
    }
  }
  return unique;
}

/** Editable, step-based BPM map shown directly below the audio waveform. */
export const TempoMapEditor: React.FC<TempoMapEditorProps> = ({
  tempoMap, tempoMode, flatBpm, hasDetectedTempo, manualFlatTempo, durationSec, playheadSec, dynamicSyncActive = false,
  onTempoMapChange, onFlatBpmChange, onSelectMode,
}) => {
  const points = useMemo(() => tidyMap(tempoMap, durationSec), [tempoMap, durationSec]);
  const minBpm = Math.max(40, Math.floor(Math.min(...points.map((point) => point.bpm)) - 8));
  const maxBpm = Math.min(240, Math.ceil(Math.max(...points.map((point) => point.bpm)) + 8));
  const yFor = (bpm: number) => 62 - ((bpm - minBpm) / Math.max(8, maxBpm - minBpm)) * 48;
  const xFor = (timeSec: number) => durationSec > 0 ? (timeSec / durationSec) * 1000 : 0;
  let path = `M 0 ${yFor(points[0].bpm)}`;
  points.slice(1).forEach((point, index) => {
    const x = xFor(point.timeSec);
    path += ` L ${x} ${yFor(points[index].bpm)} L ${x} ${yFor(point.bpm)}`;
  });
  path += ` L 1000 ${yFor(points[points.length - 1].bpm)}`;
  const activeTempo = getTempoAtTime(points, playheadSec, points[0].bpm);
  const canAdd = points.length < 32 && durationSec >= 2;

  const updatePoint = (index: number, changes: Partial<TempoPoint>) => {
    const next = points.map((point, pointIndex) => pointIndex === index ? { ...point, ...changes } : point);
    onTempoMapChange(tidyMap(next, durationSec));
  };
  const addPoint = () => {
    if (!canAdd) return;
    const boundaries = [0, ...points.map((point) => point.timeSec), durationSec];
    let start = 0, end = durationSec, largestGap = 0;
    for (let i = 0; i < boundaries.length - 1; i++) {
      const gap = boundaries[i + 1] - boundaries[i];
      if (gap > largestGap) { largestGap = gap; start = boundaries[i]; end = boundaries[i + 1]; }
    }
    if (largestGap < 0.75) return;
    const timeSec = Number(((start + end) / 2).toFixed(2));
    const bpm = getTempoAtTime(points, timeSec, points[0].bpm);
    onTempoMapChange(tidyMap([...points, { timeSec, bpm }], durationSec));
  };

  return (
    <section className="tempo-map-panel border border-[#ffffff] bg-[#000000] p-1.5 space-y-1.5" aria-label="Track BPM map">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="min-w-0">
          <div className="font-mono text-[9px] font-semibold tracking-wider text-[#ff0000] uppercase">BPM MAP · {points.length} POINT{points.length === 1 ? '' : 'S'}</div>
          <div className="font-mono text-[8px] text-[#ffffff]">
            {!hasDetectedTempo && !manualFlatTempo ? 'NO BEAT GRID DETECTED · ENTER BPM TO OVERRIDE' : tempoMode === 'pending' ? 'REVIEW REQUIRED · MAP NOT ACTIVE' : tempoMode === 'dynamic' ? (dynamicSyncActive ? 'DYNAMIC MASTER SYNC · LIVE' : 'DYNAMIC APPROVED · START TRACK TO SYNC') : `FLAT CLOCK · ${flatBpm.toFixed(1)} BPM`}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" title="Use one steady BPM for the whole song. The tempo map stays saved but does not control playback." onClick={() => onSelectMode('flat')} className={`px-2 py-1 border font-mono text-[8px] cursor-pointer ${tempoMode === 'flat' ? 'bg-[#ffffff] text-[#000000] border-[#ffffff]' : 'bg-[#000000] text-[#ffffff] border-[#ffffff] hover:border-[#ff0000]'}`}>
            {tempoMode === 'flat' ? 'APPLY FLAT BPM' : 'USE FLAT BPM'}
          </button>
          <button type="button" disabled={!hasDetectedTempo} title="Use the BPM map below. Each value starts at its listed time and stays active until the next change." onClick={() => onSelectMode('dynamic')} className={`px-2 py-1 border font-mono text-[8px] cursor-pointer ${tempoMode === 'dynamic' ? 'bg-[#ff0000] text-[#ffffff] border-[#ff0000]' : 'bg-[#000000] text-[#ffffff] border-[#ff0000] hover:bg-[#ff0000]'}`}>
            {tempoMode === 'dynamic' ? 'DYNAMIC ACTIVE' : tempoMode === 'pending' ? 'APPROVE DYNAMIC' : 'USE DYNAMIC MAP'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5 font-mono text-[8px] text-[#ffffff] whitespace-nowrap">
          <span>FLAT BPM</span>
          <input type="number" min={40} max={240} step={0.1} title="The steady BPM used in Flat mode. Enter a number from 40 to 240." value={flatBpm}
            onChange={(event) => {
              if (event.target.value.trim() === '') return;
              const value = Number(event.target.value);
              if (Number.isFinite(value)) onFlatBpmChange(Math.max(40, Math.min(240, value)));
            }}
            className="w-[76px] border border-[#ffffff] bg-[#000000] px-1.5 py-1 text-right font-mono text-[10px] text-[#ffffff]"
            aria-label="Flat BPM value"
          />
        </label>
        <span className="font-mono text-[8px] text-[#ffffff]">
          {tempoMode === 'dynamic' ? `LIVE ${activeTempo.toFixed(1)} BPM` : 'One constant clock'}
        </span>
        <button type="button" onClick={addPoint} disabled={!canAdd}
          className="ml-auto inline-flex items-center gap-1 px-2 py-1 border border-[#ffffff] font-mono text-[8px] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          title="Insert a tempo breakpoint in the largest open section"
        >
          <Plus className="w-3 h-3" /> ADD CHANGE
        </button>
      </div>

      <div className="border-y border-[#ffffff] bg-[#000000]" title="The red steps show the song tempo over time. White dots mark editable tempo changes.">
        <svg viewBox="0 0 1000 72" preserveAspectRatio="none" className="block w-full h-[50px]" role="img"
          aria-label={`Tempo map from ${points[0].bpm} BPM to ${points[points.length - 1].bpm} BPM`}
        >
          {[14, 38, 62].map((y) => <line key={y} x1="0" x2="1000" y1={y} y2={y} stroke="#ffffff" strokeOpacity="0.18" strokeDasharray="4 8" />)}
          <path d={path} fill="none" stroke="#ff0000" strokeWidth="4" vectorEffect="non-scaling-stroke" />
          {points.map((point, index) => <circle key={index} cx={xFor(point.timeSec)} cy={yFor(point.bpm)} r="5" fill="#ffffff" stroke="#ff0000" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
          <line x1={xFor(playheadSec)} x2={xFor(playheadSec)} y1="0" y2="72" stroke="#ffffff" strokeWidth="2" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      <div className="grid grid-cols-[22px_minmax(0,1fr)_minmax(0,1fr)_24px] gap-1 max-h-[104px] overflow-y-auto pr-1 font-mono text-[8px] text-[#ffffff]">
        <span>#</span><span>CHANGE AT · M:SS</span><span>BPM</span><span />
        {points.map((point, index) => (
          <React.Fragment key={index}>
            <span className="self-center text-[#ff0000] tabular-nums">{String(index + 1).padStart(2, '0')}</span>
            <label className="min-w-0">
              <span className="sr-only">Change time in seconds</span>
              <input type="number" title={index === 0 ? "The first tempo always begins at the start of the track." : "The exact time when this new BPM begins, in seconds from the start of the track."} min={index === 0 ? 0 : 0.1} max={Math.max(0.1, durationSec - 0.1)} step={0.1}
                value={point.timeSec.toFixed(1)} disabled={index === 0}
                onChange={(event) => {
                  if (event.target.value.trim() === '') return;
                  const value = Number(event.target.value);
                  if (Number.isFinite(value) && index > 0) updatePoint(index, { timeSec: value });
                }}
                className="w-full min-w-0 border border-[#ffffff] bg-[#000000] px-1 py-1 text-[9px] text-[#ffffff] disabled:opacity-50"
                aria-label={`Tempo change ${index + 1} time in seconds`}
              />
              <span className="block pt-0.5 text-[7px] text-[#ff0000]">{timeLabel(point.timeSec)}</span>
            </label>
            <label className="min-w-0">
              <span className="sr-only">BPM at this change</span>
              <input type="number" title="The tempo from this point onward, until the next point. Allowed range: 40 to 240 BPM." min={40} max={240} step={0.1} value={point.bpm.toFixed(1)}
                onChange={(event) => {
                  if (event.target.value.trim() === '') return;
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) updatePoint(index, { bpm: value });
                }}
                className="w-full min-w-0 border border-[#ffffff] bg-[#000000] px-1 py-1 text-[9px] text-[#ffffff]"
                aria-label={`Tempo change ${index + 1} BPM`}
              />
            </label>
            <button type="button" disabled={index === 0} onClick={() => onTempoMapChange(points.filter((_, pointIndex) => pointIndex !== index))}
              aria-label={`Remove tempo change ${index + 1}`} title="Remove this tempo change. The previous BPM will continue until the next point."
              className="self-start flex h-7 w-6 items-center justify-center border border-[#ffffff] text-[#ffffff] hover:border-[#ff0000] hover:text-[#ff0000] disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </React.Fragment>
        ))}
      </div>
      <div className="font-mono text-[7px] text-[#ffffff]">Each BPM holds until the next change. Select Dynamic to use this map; Flat ignores it.</div>
    </section>
  );
};
