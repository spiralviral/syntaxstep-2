import type { SyntaxstepAudioEngine } from '../audio/engine';
import type { StudioPatch } from '../types';
import { getExportDimensions } from './exporter';
import { SyntaxstepVisualEngine } from '../visuals/engine';

export interface RenderStageSnapshotOptions {
  patch: StudioPatch;
  audioEngine: SyntaxstepAudioEngine;
  visualEngine: SyntaxstepVisualEngine | null;
  fallbackStep: number;
  isPlaying: boolean;
}

export interface RenderedStageSnapshot {
  blob: Blob | null;
  fileName: string;
}

/** Renders a still frame at the patch's configured export resolution. */
export async function renderStageSnapshot({
  patch,
  audioEngine,
  visualEngine,
  fallbackStep,
  isPlaying,
}: RenderStageSnapshotOptions): Promise<RenderedStageSnapshot | null> {
  const { width, height, label } = getExportDimensions(
    patch.exportConfig.resolution,
    patch.exportConfig.aspectRatio
  );
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const context = offscreen.getContext('2d', { alpha: false });
  if (!context) return null;

  const baseDimensions = getExportDimensions('1080p', patch.exportConfig.aspectRatio);
  const engine = visualEngine ?? new SyntaxstepVisualEngine(patch.seed, patch.visual.automataRule);
  const frame = audioEngine.sampleFrame(0);
  const activeStep = audioEngine.getCurrentStep();
  context.setTransform(
    width / baseDimensions.width,
    0,
    0,
    height / baseDimensions.height,
    0,
    0
  );
  engine.render(
    context,
    baseDimensions.width,
    baseDimensions.height,
    frame,
    patch,
    activeStep >= 0 ? activeStep : fallbackStep,
    isPlaying,
    false,
    {
      showFrameOverlay: patch.exportConfig.showFrameOverlay,
      exportLabel: `${label} · ${patch.exportConfig.aspectRatio}`,
      freezeTime: true,
    }
  );

  const fileName = `syntaxstep-${patch.id}-${patch.seed}-${width}x${height}.png`;
  const blob = await new Promise<Blob | null>((resolve) => offscreen.toBlob(resolve, 'image/png'));
  return { blob, fileName };
}
