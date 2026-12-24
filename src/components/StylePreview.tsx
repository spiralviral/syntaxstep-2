import React, { useEffect, useRef, useState } from 'react';
import { clonePatch, BUILTIN_PRESETS } from '../data/presets';
import { AudioFrameData, VisualMode } from '../types';
import { SyntaxstepVisualEngine } from '../visuals/engine';

const SAMPLE_COUNT = 1024;

function makePreviewFrame(variant: number): AudioFrameData {
  const leftTime = new Float32Array(SAMPLE_COUNT);
  const rightTime = new Float32Array(SAMPLE_COUNT);
  const spectrum = new Uint8Array(256);
  const phase = variant * 0.37;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = (i / SAMPLE_COUNT) * Math.PI * 2;
    leftTime[i] = Math.sin(t * (2 + variant * 0.12) + phase) * 0.72 + Math.sin(t * 7.1 - phase) * 0.18;
    rightTime[i] = Math.sin(t * (2.04 + variant * 0.12) - phase) * 0.68 + Math.cos(t * 5.7 + phase) * 0.2;
  }
  for (let i = 0; i < spectrum.length; i++) {
    const x = i / spectrum.length;
    const low = Math.exp(-Math.pow((x - 0.09 - variant * 0.008) / 0.09, 2));
    const mid = Math.exp(-Math.pow((x - 0.38) / 0.13, 2));
    const high = Math.exp(-Math.pow((x - 0.76) / 0.18, 2));
    spectrum[i] = Math.round(Math.min(255, (low * 0.62 + mid * 0.44 + high * 0.3) * 255));
  }
  return {
    leftTime, rightTime, spectrum,
    peakLevel: 0.92, rmsLevel: 0.46 + variant * 0.025,
    subEnergy: 0.62, midEnergy: 0.48, highEnergy: 0.36,
    spectralCentroid: 0.42, spectralFlatness: 0.31, zeroCrossingRate: 0.22,
    phaseCorrelation: 0.72, clickPulse: variant === 2 ? 0.76 : 0.22,
    tonePulse: 0.42, noisePulse: variant === 3 ? 0.72 : 0.18,
    subPulse: variant === 0 || variant === 4 ? 0.88 : 0.36,
    grainPulse: 0.52, bytePulse: variant === 3 ? 0.82 : 0.24, lastRatio: 1.5,
  };
}

interface StylePreviewProps {
  mode: VisualMode;
  className?: string;
}

export const StylePreview: React.FC<StylePreviewProps> = ({ mode, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let observer: IntersectionObserver | null = null;

    const paint = () => {
      if (cancelled) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        setFailed(true);
        return;
      }
      try {
        const patch = clonePatch(BUILTIN_PRESETS[0]);
        patch.visual.mode = mode;
        patch.visual.inverted = false;
        patch.visual.exclusionFlash = false;
        patch.visual.pointerMod = false;
        patch.visual.complexity = 0.82;
        patch.visual.barcodeDensity = 0.86;
        patch.visual.glow = 0.4;
        const engine = new SyntaxstepVisualEngine(`STYLE-PREVIEW-${mode}`, patch.visual.automataRule);
        canvas.width = 256;
        canvas.height = 144;
        ctx.setTransform(0.4, 0, 0, 0.4, 0, 0);
        ctx.imageSmoothingEnabled = false;
        const steps = [0, 1, 4, 8, 12];
        for (let i = 0; i < steps.length; i++) {
          engine.render(
            ctx, 640, 360, makePreviewFrame(i), patch, steps[i], true, false,
            { nowMs: 1000 + i * 16, previewTimeSec: mode === 'life_simulation' ? 52 : undefined }
          );
        }
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    if (typeof IntersectionObserver === 'undefined') {
      paint();
    } else {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          paint();
        }
      }, { rootMargin: '140px' });
      observer.observe(canvas);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [mode]);

  return (
    <div className={`relative aspect-video w-full overflow-hidden border border-[#ffffff] bg-[#000000] ${className}`}>
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      {!ready && (
        <>
          <span className="preview-scanline pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#ffffff]/10 to-transparent" />
          <span className="preview-loading-mark absolute inset-0 flex items-center justify-center font-mono text-[9px] tracking-[0.18em] text-[#ff0000]">
            {failed ? 'PREVIEW UNAVAILABLE' : 'RENDERING STYLE'}
          </span>
        </>
      )}
    </div>
  );
};
