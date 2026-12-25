import React from 'react';
import { formatDuration } from '../utils/exporter';

interface ShortsWorkflowProps {
  trackName: string | null;
  trackDurationSec: number | null;
  isAnalyzing: boolean;
  visualStyle: string;
}

function StepCard({ number, label, status, detail }: {
  number: string;
  label: string;
  status: string;
  detail: string;
}) {
  return (
    <div className="min-w-0 border border-[#ffffff] bg-[#000000] p-2">
      <div className="flex items-center justify-between gap-2 font-mono text-[8px] tracking-wider text-[#ff0000]">
        <span>{number} · {label}</span>
        <span className="text-white">{status}</span>
      </div>
      <p className="mt-1 truncate text-[10px] font-semibold text-white">{detail}</p>
    </div>
  );
}

export const ShortsWorkflow: React.FC<ShortsWorkflowProps> = ({
  trackName,
  trackDurationSec,
  isAnalyzing,
  visualStyle,
}) => {
  const sourceStatus = isAnalyzing ? 'ANALYZING' : trackName ? 'READY' : 'NEEDED';
  const sourceDetail = isAnalyzing
    ? 'Reading waveform and beat structure'
    : trackName
      ? trackName
      : 'Upload audio in the source panel';
  const durationDetail = trackDurationSec && trackDurationSec > 0
    ? `Source · ${formatDuration(trackDurationSec)}`
    : '15-second output';

  return (
    <section aria-label="Shorts and Reels workflow" className="shrink-0 border-b border-[#ffffff] bg-[#000000] p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-mono text-[11px] font-bold tracking-[0.16em] text-[#ff0000]">15-SECOND SHORTS / REELS</h1>
          <p className="mt-0.5 text-[9px] text-white">Upload a song, shape the visual, preview the vertical frame, then export an MP4.</p>
        </div>
        <span className="border border-[#ffffff] px-2 py-1 font-mono text-[9px] text-white">VERTICAL · 9:16 · 15 SEC</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 xl:grid-cols-4">
        <StepCard number="01" label="SOURCE" status={sourceStatus} detail={sourceDetail} />
        <StepCard number="02" label="VISUAL" status="LIVE" detail={visualStyle.toUpperCase()} />
        <StepCard number="03" label="FORMAT" status="LOCKED" detail={`9:16 · 15 SEC · ${durationDetail}`} />
        <StepCard number="04" label="EXPORT" status="READY" detail="Use Export below the preview" />
      </div>
    </section>
  );
};
