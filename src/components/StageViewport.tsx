import React, { useEffect, useRef, useState } from 'react';
import { Camera, Maximize2, Minimize2 } from 'lucide-react';
import { formatDuration } from '../utils/exporter';
import { VintageIndicator, VintageMeter } from './vintage';

interface FrameSize {
  width: number;
  height: number;
}

interface StageViewportProps {
  stageWrapperRef: React.RefObject<HTMLDivElement | null>;
  frameRef: React.RefObject<HTMLDivElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  fillHeight: boolean;
  compact: boolean;
  isFullscreen: boolean;
  inverted: boolean;
  aspectNumeric: number;
  aspectRatio: string;
  maxStageHeight: number;
  pointer: { x: number; y: number; inside: boolean };
  isExportingVideo: boolean;
  exportElapsed: number;
  targetDuration: number;
  dimsLabel: string;
  onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerLeave: () => void;
  onSnapshot: () => void;
  snapshotStatus?: string;
  onToggleFullscreen: () => void;
  meterRms?: number;
  meterPeak?: number;
}

export const StageViewport: React.FC<StageViewportProps> = ({
  stageWrapperRef, frameRef, canvasRef, fillHeight, compact, isFullscreen, inverted,
  aspectNumeric, aspectRatio, maxStageHeight, pointer, isExportingVideo, exportElapsed,
  targetDuration, dimsLabel, onPointerMove, onPointerLeave, onSnapshot, snapshotStatus, onToggleFullscreen,
  meterRms = 0, meterPeak = 0,
}) => {
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<FrameSize>({ width: 0, height: 0 });

  useEffect(() => {
    const viewport = measureRef.current;
    if (!fillHeight || isFullscreen || !viewport) return;

    const measure = () => {
      const availableWidth = Math.max(0, viewport.clientWidth - 24);
      const availableHeight = Math.max(0, viewport.clientHeight - 24);
      if (availableWidth < 1 || availableHeight < 1) return;

      // Fit the largest possible frame inside the real space left by the controls.
      const width = Math.min(availableWidth, availableHeight * aspectNumeric);
      const height = width / aspectNumeric;
      setFrameSize((previous) =>
        Math.abs(previous.width - width) < 1 && Math.abs(previous.height - height) < 1
          ? previous
          : { width, height }
      );
    };

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    measure();
    return () => observer.disconnect();
  }, [aspectNumeric, fillHeight, isFullscreen]);

  return (
<div
  ref={(node) => {
    measureRef.current = node;
    stageWrapperRef.current = node;
  }}
  className={`w-full flex items-center justify-center bg-[#000000] relative ${
    fillHeight
      ? 'flex-1 min-h-[min(58vh,560px)] border-b border-[#ffffff] p-2'
      : 'border border-[#ffffff] p-3 md:p-5'
  } ${isFullscreen ? 'h-screen border-0' : ''}`}
  style={fillHeight ? { minHeight: 'min(58vh,560px)' } : { minHeight: compact ? '260px' : '360px' }}
>
  <div
    ref={frameRef}
    onPointerMove={onPointerMove}
    onPointerLeave={onPointerLeave}
    className={`relative overflow-hidden border cursor-crosshair select-none ${
      inverted ? 'bg-[#ffffff] border-[#000000]' : 'bg-[#000000] border-[#ffffff]'
    }`}
    style={
      fillHeight && !isFullscreen
        ? {
            aspectRatio: `${aspectNumeric}`,
            width: frameSize.width > 0 ? `${frameSize.width}px` : '100%',
            height: frameSize.height > 0 ? `${frameSize.height}px` : 'auto',
            maxWidth: '100%',
            maxHeight: '100%',
          }
        : {
            aspectRatio: `${aspectNumeric}`,
            height:
              compact ||
              aspectRatio === '9:16' ||
              aspectRatio === '1:1'
                ? `min(${maxStageHeight}px, 60vh)`
                : undefined,
            width:
              compact ||
              aspectRatio === '9:16' ||
              aspectRatio === '1:1'
                ? 'auto'
                : '100%',
            maxWidth: '100%',
            maxHeight: `${maxStageHeight}px`,
          }
    }
  >
    <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
    <div
      className="absolute top-2 right-2 z-20 flex items-center gap-1.5 border border-[#ffffff] bg-[#000000]/90 p-1.5"
      aria-label="Live output signal meters"
      title="These meters show how loud the visualizer output is. The red PEAK light warns when the sound is close to clipping."
    >
      <VintageMeter value={meterRms} peak={meterPeak} type="vu" label="OUT" width={66} height={30} showReadout={false} />
      <VintageMeter value={meterRms} peak={meterPeak} type="led" label="SIG" width={9} height={30} showReadout={false} />
      <VintageIndicator color="red" state={meterPeak > 0.96 ? 'on' : 'off'} label="PEAK" size="sm" />
    </div>

    {pointer.inside && (
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute top-0 bottom-0 w-px bg-[#ff0000]"
          style={{ left: `${pointer.x * 100}%` }}
        />
        <div
          className="absolute left-0 right-0 h-px bg-[#ff0000]"
          style={{ top: `${pointer.y * 100}%` }}
        />
        <div
          className="absolute font-mono text-[10px] tabular-nums px-1.5 py-0.5 bg-[#ff0000] text-[#ffffff]"
          style={{
            left: `min(calc(100% - 104px), calc(${pointer.x * 100}% + 8px))`,
            top: `max(6px, calc(${pointer.y * 100}% - 22px))`,
          }}
        >
          {pointer.x.toFixed(2)}, {pointer.y.toFixed(2)}
        </div>
      </div>
    )}

    {snapshotStatus && (
      <div role="status" className="absolute bottom-3 left-3 z-10 border border-[#ff0000] bg-[#000000] px-2 py-1 font-mono text-[9px] uppercase text-[#ffffff]">
        {snapshotStatus}
      </div>
    )}

    {isExportingVideo && (
      <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#ff0000] text-[#ffffff] px-2.5 py-1 font-mono text-[11px] tabular-nums font-semibold">
        <span>REC</span>
        <span>{formatDuration(exportElapsed)}</span>
        {targetDuration > 0 && <span>/ {formatDuration(targetDuration)}</span>}
      </div>
    )}

    <div className="absolute bottom-2.5 right-3 flex items-center gap-1">
      <button
        type="button"
        onClick={onSnapshot}
        title={`Save ${dimsLabel} PNG snapshot`}
        aria-label={`Save ${dimsLabel} PNG snapshot`}
        className={`p-1.5 border transition-colors cursor-pointer ${
          inverted
            ? 'border-[#000000] bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
            : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
        }`}
      >
        <Camera className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onToggleFullscreen}
        title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
        aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
        className={`p-1.5 border transition-colors cursor-pointer ${
          inverted
            ? 'border-[#000000] bg-[#ffffff] text-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
            : 'border-[#ffffff] bg-[#000000] text-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000] hover:text-[#ffffff]'
        }`}
      >
        {isFullscreen ? (
          <Minimize2 className="w-3.5 h-3.5" />
        ) : (
          <Maximize2 className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  </div>
</div>
  );
};
