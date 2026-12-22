import React, { useId } from 'react';

export type VintageMeterType = 'vu' | 'led' | 'stereo';

export interface VintageMeterProps {
  value: number;
  peak?: number;
  type?: VintageMeterType;
  label?: string;
  width?: number;
  height?: number;
  showReadout?: boolean;
}

const clamp = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

const LEDColumn: React.FC<{ value: number; peak: number; label: string; width: number; height: number }> = ({ value, peak, label, width, height }) => {
  const count = 14;
  const activeCount = Math.round(clamp(value) * count);
  const peakIndex = Math.min(count - 1, Math.floor(clamp(peak) * count));
  return (
    <div className="vintage-led-meter" style={{ width, height, minHeight: height }} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamp(value) * 100)}>
      {Array.from({ length: count }, (_, index) => {
        const level = count - index;
        const lit = level <= activeCount;
        const tone = level >= 12 ? 'red' : level >= 9 ? 'amber' : 'green';
        return (
          <span
            key={index}
            className={['vintage-led-meter__segment', `is-${tone}`, lit ? 'is-lit' : '', index === count - 1 - peakIndex ? 'is-peak' : ''].join(' ')}
          />
        );
      })}
    </div>
  );
};

const VUMeter: React.FC<{ value: number; peak: number; width: number; height: number; gradientId: string }> = ({ value, peak, width, height, gradientId }) => {
  const needleAngle = -54 + clamp(value) * 108;
  const peakAngle = -54 + clamp(peak) * 108;
  const marks = [-20, -10, -7, -5, -3, -1, 0, 1, 2, 3];
  return (
    <div className="vintage-vu" style={{ width, height }} role="meter" aria-label="Output level VU meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamp(value) * 100)}>
      <svg viewBox="0 0 220 112" className="vintage-vu__face" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f5e9c9" />
            <stop offset="1" stopColor="#d8c79f" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="216" height="108" rx="5" fill={`url(#${gradientId})`} />
        <path d="M24 82 A86 68 0 0 1 196 82" fill="none" stroke="#35302a" strokeWidth="2" />
        {marks.map((mark, index) => {
          const t = index / (marks.length - 1);
          const angle = Math.PI + t * Math.PI;
          const x1 = 110 + Math.cos(angle) * 73;
          const y1 = 83 + Math.sin(angle) * 59;
          const x2 = 110 + Math.cos(angle) * 83;
          const y2 = 83 + Math.sin(angle) * 68;
          const tx = 110 + Math.cos(angle) * 62;
          const ty = 83 + Math.sin(angle) * 49;
          return (
            <g key={mark}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#302b24" strokeWidth={index % 3 === 0 ? 2 : 1} />
              <text x={tx} y={ty} fill="#302b24" fontSize="9" textAnchor="middle">{mark}</text>
            </g>
          );
        })}
        <text x="110" y="74" fill="#4a3424" fontSize="15" textAnchor="middle" fontWeight="700">VU</text>
        <text x="183" y="95" fill="#a53c2d" fontSize="8" textAnchor="middle">+3</text>
        <g transform={`rotate(${peakAngle} 110 83)`} opacity="0.35">
          <line x1="110" y1="83" x2="110" y2="18" stroke="#b13c2e" strokeWidth="3" />
        </g>
        <g transform={`rotate(${needleAngle} 110 83)`}>
          <line x1="110" y1="83" x2="110" y2="15" stroke="#24201d" strokeWidth="2.3" />
          <circle cx="110" cy="83" r="4" fill="#292522" />
        </g>
      </svg>
    </div>
  );
};

export const VintageMeter: React.FC<VintageMeterProps> = ({
  value, peak = value, type = 'vu', label = 'OUTPUT LEVEL', width, height, showReadout = true,
}) => {
  const meterWidth = width ?? (type === 'vu' ? 184 : 18);
  const meterHeight = height ?? (type === 'vu' ? 100 : 98);
  const gradientId = `vintage-vu-paper-${useId().replace(/:/g, '')}`;
  const safeValue = clamp(value);
  const safePeak = Math.max(safeValue, clamp(peak));
  return (
    <div className="vintage-meter">
      <div className="vintage-meter__instrument">
        {type === 'vu' ? (
          <VUMeter value={safeValue} peak={safePeak} width={meterWidth} height={meterHeight} gradientId={gradientId} />
        ) : (
          <div className={type === 'stereo' ? 'vintage-meter__stereo' : 'vintage-meter__led-wrap'}>
            <LEDColumn value={safeValue} peak={safePeak} label={label} width={meterWidth} height={meterHeight} />
            {type === 'stereo' && <LEDColumn value={safeValue * 0.96} peak={safePeak * 0.96} label="Right channel level" width={meterWidth} height={meterHeight} />}
          </div>
        )}
      </div>
      <div className="vintage-meter__footer">
        <span className="vintage-control__label">{label}</span>
        {showReadout && <span className="vintage-meter__readout">{Math.round(safeValue * 100)}%</span>}
      </div>
    </div>
  );
};
