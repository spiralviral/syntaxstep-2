import type { AudioFrameData, StudioPatch } from '../types';
import { SyntaxstepVisualEngine, type VisualRenderOptions } from '../visuals/engine';
import type { EditorVisualLayerSnapshot } from './types';
import { drawEditorTransition } from './transitionRender';

const MAX_CACHED_ENGINES = 8;

export class EditorLayerRenderer {
  private canvas = document.createElement('canvas');
  private context: CanvasRenderingContext2D | null = this.canvas.getContext('2d', { alpha: true });
  private engines = new Map<string, SyntaxstepVisualEngine>();
  private seeds = new Map<string, string>();
  private rules = new Map<string, 30 | 90 | 110 | 184>();

  public retainLayers(activeClipIds: readonly string[]): void {
    const active = new Set(activeClipIds);
    for (const clipId of this.engines.keys()) if (!active.has(clipId)) this.dropEngine(clipId);
  }

  public reset(): void {
    for (const [clipId, engine] of this.engines) {
      engine.resetLoop(this.seeds.get(clipId) ?? '', this.rules.get(clipId) ?? 110);
    }
  }

  public clear(): void {
    this.engines.clear();
    this.seeds.clear();
    this.rules.clear();
  }

  private dropEngine(clipId: string): void {
    this.engines.delete(clipId);
    this.seeds.delete(clipId);
    this.rules.delete(clipId);
  }

  private getEngine(layer: EditorVisualLayerSnapshot, basePatch: StudioPatch): SyntaxstepVisualEngine {
    let engine = this.engines.get(layer.clipId);
    if (engine) this.engines.delete(layer.clipId);
    else if (this.engines.size >= MAX_CACHED_ENGINES) {
      const oldest = this.engines.keys().next().value;
      if (oldest) this.dropEngine(oldest);
    }
    if (!engine) engine = new SyntaxstepVisualEngine(layer.seed, basePatch.visual.automataRule);
    if (this.seeds.get(layer.clipId) !== layer.seed || this.rules.get(layer.clipId) !== basePatch.visual.automataRule) {
      engine.resetLoop(layer.seed, basePatch.visual.automataRule);
    }
    this.engines.set(layer.clipId, engine);
    this.seeds.set(layer.clipId, layer.seed);
    this.rules.set(layer.clipId, basePatch.visual.automataRule);
    return engine;
  }

  public render(
    target: CanvasRenderingContext2D, outputWidth: number, outputHeight: number,
    baseWidth: number, baseHeight: number, frame: AudioFrameData, basePatch: StudioPatch,
    step: number, isPlaying: boolean, reducedMotion: boolean, options: VisualRenderOptions,
    layers: EditorVisualLayerSnapshot[]
  ): void {
    if (!layers.length || !this.context) return;
    if (this.canvas.width !== outputWidth || this.canvas.height !== outputHeight) {
      this.canvas.width = outputWidth;
      this.canvas.height = outputHeight;
      this.context = this.canvas.getContext('2d', { alpha: true });
    }
    const ctx = this.context;
    if (!ctx) return;
    for (let index = 0; index < layers.length; index++) {
      const layer = layers[index];
      const engine = this.getEngine(layer, basePatch);
      ctx.setTransform(outputWidth / baseWidth, 0, 0, outputHeight / baseHeight, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, baseWidth, baseHeight);
      const layerPatch: StudioPatch = {
        ...basePatch, seed: layer.seed,
        visual: { ...basePatch.visual, mode: layer.visualMode, inverted: layer.inverted },
      };
      engine.render(ctx, baseWidth, baseHeight, frame, layerPatch, step, isPlaying, reducedMotion, options);
      target.save();
      target.setTransform(outputWidth / baseWidth, 0, 0, outputHeight / baseHeight, 0, 0);
      target.globalCompositeOperation = index === 0 || layer.transition ? 'source-over' : layer.inverted ? 'multiply' : 'screen';
      target.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
      if (layer.transition) {
        drawEditorTransition(
          target, this.canvas, outputWidth, outputHeight, baseWidth, baseHeight,
          layer.transition.kind, layer.transition.progress,
        );
      } else {
        target.drawImage(this.canvas, 0, 0, outputWidth, outputHeight, 0, 0, baseWidth, baseHeight);
      }
      target.restore();
    }
  }
}
