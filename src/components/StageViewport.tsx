import React, { useEffect, useRef, useState } from 'react';
import { Camera, Maximize2, Minimize2 } from 'lucide-react';
import { formatDuration, getContainedFrameSize } from '../utils/exporter';
import { STAGE_HEIGHT_MAX, STAGE_HEIGHT_MIN, STAGE_SCALE_MAX, STAGE_SCALE_MIN } from '../hooks/useLayoutSizes';
import { ResizeHandle } from './ResizeHandle';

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
  shortsMode?: boolean;
  isFullscreen: boolean;
  inverted: boolean;
  aspectNumeric: number;
  aspectRatio: string;
  maxStageHeight: number;
  customHeight?: number | null;
  frameScale?: number;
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
  onHeightChange?: (nextHeight: number) => void;
  onHeightReset?: () => void;
  onFrameScaleChange?: (nextScale: number) => void;
  onFrameScaleReset?: () => void;
}

export const StageViewport: React.FC<StageViewportProps> = ({
  stageWrapperRef, frameRef, canvasRef, fillHeight, compact, shortsMode = false, isFullscreen, inverted,
  aspectNumeric, aspectRatio, maxStageHeight, customHeight = null, frameScale = 100,
  pointer, isExportingVideo, exportElapsed, targetDuration, dimsLabel,
  onPointerMove, onPointerLeave, onSnapshot, snapshotStatus, onToggleFullscreen,
  onHeightChange, onHeightReset, onFrameScaleChange, onFrameScaleReset,
}) => {
  const [frameSize, setFrameSize] = useState<FrameSize>({ width: 0, height: 0 });
  const [draggingCorner, setDraggingCorner] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(true);
  const cornerDragRef = useRef<{
    pointerId: number;
    centerX: number;
    centerY: number;
    startDist: number;
    startScale: number;
  } | null>(null);

  const scaleFactor = Math.max(STAGE_SCALE_MIN, Math.min(STAGE_SCALE_MAX, frameScale)) / 100;
  const effectiveMaxHeight = customHeight != null ? Math.max(STAGE_HEIGHT_MIN - 24, customHeight - 24) : maxStageHeight;
  const scalePercent = Math.round(scaleFactor * 100);
  // Cap width using the height limit and selected ratio. Never clamp height
  // independently after width has been chosen, which would stretch landscape output.
  const frameWidthLimit = `min(${scalePercent}%, ${Math.round(effectiveMaxHeight * aspectNumeric * scaleFactor)}px)`;
  const usesMeasuredBox = (fillHeight || customHeight != null) && !isFullscreen;

  useEffect(() => {
    const viewport = stageWrapperRef.current;
    if (!usesMeasuredBox || !viewport) return;

    const measure = () => {
      const availableWidth = Math.max(0, (viewport.clientWidth - 24) * scaleFactor);
      const availableHeight = Math.max(0, (viewport.clientHeight - 24) * scaleFactor);
      if (availableWidth < 1 || availableHeight < 1) return;

      // Fit the largest possible frame inside the real space left by the controls and user scale.
      const { width, height } = getContainedFrameSize(
        availableWidth,
        availableHeight,
        aspectNumeric
      );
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
  }, [aspectNumeric, usesMeasuredBox, scaleFactor, stageWrapperRef]);

  useEffect(() => {
    return () => {
      cornerDragRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  const handleCornerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!onFrameScaleChange || !frameRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    const rect = frameRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const startDist = Math.max(24, Math.hypot(e.clientX - centerX, e.clientY - centerY));
    cornerDragRef.current = { pointerId: e.pointerId, centerX, centerY, startDist, startScale: frameScale };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDraggingCorner(true);
    document.body.style.cursor = 'nesw-resize';
    document.body.style.userSelect = 'none';
  };

  const handleCornerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = cornerDragRef.current;
    if (!state || e.pointerId !== state.pointerId || !onFrameScaleChange) return;
    e.stopPropagation();
    const dist = Math.hypot(e.clientX - state.centerX, e.clientY - state.centerY);
    const next = Math.round(state.startScale * (dist / state.startDist));
    onFrameScaleChange(Math.max(STAGE_SCALE_MIN, Math.min(STAGE_SCALE_MAX, next)));
  };

  const endCornerDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = cornerDragRef.current;
    if (!state || e.pointerId !== state.pointerId) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    cornerDragRef.current = null;
    setDraggingCorner(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  };

  const wrapperStyle: React.CSSProperties = isFullscreen
    ? {}
    : customHeight != null
      ? { height: `${customHeight}px`, minHeight: `${STAGE_HEIGHT_MIN}px`, flex: 'none' }
      : fillHeight
        ? { minHeight: 'min(42vh, 420px)' }
        : { minHeight: compact ? '200px' : '280px' };

  const currentHeightValue = customHeight ?? Math.round(stageWrapperRef.current?.getBoundingClientRect().height ?? 420);

  return (
    <>
      <div
        ref={stageWrapperRef}
        className={`w-full flex items-center justify-center bg-[#000000] relative ${
          fillHeight
            ? `${customHeight != null ? 'flex-none' : 'flex-1'} border-b ${!isFullscreen && onHeightChange ? 'border-transparent' : 'border-[#ffffff]'} p-2`
            : `border ${!isFullscreen && onHeightChange ? 'border-b-0' : ''} border-[#ffffff] p-3 md:p-5`
        } ${isFullscreen ? 'h-screen border-0' : ''}`}
        style={wrapperStyle}
      >
        <div
          ref={frameRef}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
          className={`relative overflow-hidden border cursor-crosshair select-none ${
            inverted ? 'bg-[#ffffff] border-[#000000]' : 'bg-[#000000] border-[#ffffff]'
          }`}
          style={
            usesMeasuredBox
              ? {
                  aspectRatio: `${aspectNumeric}`,
                  width: frameSize.width > 0 ? `${frameSize.width}px` : frameWidthLimit,
                  height: frameSize.height > 0 ? `${frameSize.height}px` : 'auto',
                }
              : {
                  aspectRatio: `${aspectNumeric}`,
                  width: frameWidthLimit,
                  height: 'auto',
                  maxWidth: `${scalePercent}%`,
                }
          }
        >
          <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />
          {shortsMode && showSafeZones && (
            <div className="pointer-events-none absolute inset-0 z-10" aria-label="Safe-zone guide, preview only">
              <div className="absolute inset-x-[8%] top-[10%] bottom-[22%] border border-dashed border-[#ff0000]/80" />
              <span className="absolute top-[11%] left-1/2 -translate-x-1/2 bg-black/80 px-1.5 py-0.5 text-[8px] font-mono tracking-wider text-white">SAFE AREA · PREVIEW ONLY</span>
            </div>
          )}
          {pointer.inside && !draggingCorner && (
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
            <div role="status" className="absolute bottom-3 left-8 z-10 border border-[#ff0000] bg-[#000000] px-2 py-1 font-mono text-[9px] uppercase text-[#ffffff]">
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

          {!isFullscreen && onFrameScaleChange && (
            <button
              type="button"
              onPointerDown={handleCornerDown}
              onPointerMove={handleCornerMove}
              onPointerUp={endCornerDrag}
              onPointerCancel={endCornerDrag}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onFrameScaleReset?.();
              }}
              aria-label="Drag to resize visual screen"
              title="Drag corner to make screen smaller or larger (double-click to reset)"
              className={`absolute bottom-0 left-0 z-20 w-5 h-5 cursor-nesw-resize touch-none flex items-end justify-start p-1 border-t border-r transition-colors ${
                draggingCorner
                  ? 'bg-[#ff0000] border-[#ff0000]'
                  : inverted
                    ? 'bg-[#ffffff]/90 border-[#000000] hover:bg-[#ff0000] hover:border-[#ff0000]'
                    : 'bg-[#000000]/90 border-[#ffffff] hover:bg-[#ff0000] hover:border-[#ff0000]'
              }`}
            >
              <svg viewBox="0 0 10 10" className="w-2.5 h-2.5 block pointer-events-none" aria-hidden="true">
                <path d="M1 3V9H7M1 9L8 2" fill="none" stroke={draggingCorner ? '#000000' : inverted ? '#000000' : '#ffffff'} strokeWidth="1.5" />
              </svg>
            </button>
          )}

          <div className="absolute bottom-2.5 right-3 flex items-center gap-1">
            {shortsMode && (
              <button type="button" aria-label="Safe-zone guide" aria-pressed={showSafeZones}
                onClick={() => setShowSafeZones((visible) => !visible)}
                title="Toggle generic safe zones. These guides are preview-only and never appear in the exported video."
                className="px-1.5 py-1 border border-[#ffffff] bg-[#000000] text-[8px] font-mono text-white hover:border-[#ff0000] hover:text-[#ff0000] cursor-pointer">
                SAFE
              </button>
            )}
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

        {!isFullscreen && onFrameScaleChange && (frameScale < 100 || draggingCorner) && (
          <button
            type="button"
            onClick={() => onFrameScaleReset?.()}
            title="Reset screen size to 100%"
            className="absolute top-2 right-2 z-20 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums border border-[#ff0000] bg-[#000000] text-[#ff0000] hover:bg-[#ff0000] hover:text-[#000000] cursor-pointer transition-colors"
          >
            {Math.round(frameScale)}% · RESET
          </button>
        )}
      </div>

      {!isFullscreen && onHeightChange && (
        <ResizeHandle
          orientation="horizontal"
          label="Resize stage screen height"
          value={currentHeightValue}
          min={STAGE_HEIGHT_MIN}
          max={STAGE_HEIGHT_MAX}
          readout={`${Math.round(currentHeightValue)}PX`}
          getStartValue={() => Math.round(stageWrapperRef.current?.getBoundingClientRect().height ?? 420)}
          onResize={onHeightChange}
          onReset={onHeightReset}
          className={fillHeight ? '' : 'border-x border-[#ffffff]'}
        />
      )}
    </>
  );
};

