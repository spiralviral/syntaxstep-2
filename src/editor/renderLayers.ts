import type { AudioFrameData, StudioPatch } from '../types';
import { SyntaxstepVisualEngine, type VisualRenderOptions } from '../visuals/engine';
import type { EditorVisualLayerSnapshot } from './types';

export class EditorLayerRenderer {
  private canvas = document.createElement('canvas');
  private context: CanvasRenderingContext2D | null = this.canvas.getContext('2d', { alpha: true });
  private engines = new Map<string, SyntaxstepVisualEngine>();
  private seeds = new Map<string, string>();

  public render(
    target: CanvasRenderingContext2D,
    outputWidth: number,
    outputHeight: number,
    baseWidth: number,
    baseHeight: number,
    frame: AudioFrameData,
    basePatch: StudioPatch,
    step: number,
    isPlaying: boolean,
    reducedMotion: boolean,
    options: VisualRenderOptions,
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
    for (const layer of layers) {
      let engine = this.engines.get(layer.clipId);
      if (!engine) {
        engine = new SyntaxstepVisualEngine(layer.seed, basePatch.visual.automataRule);
        this.engines.set(layer.clipId, engine);
        this.seeds.set(layer.clipId, layer.seed);
      } else if (this.seeds.get(layer.clipId) !== layer.seed) {
        engine.resetLoop(layer.seed, basePatch.visual.automataRule);
        this.seeds.set(layer.clipId, layer.seed);
      }
      ctx.setTransform(outputWidth / baseWidth, 0, 0, outputHeight / baseHeight, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, baseWidth, baseHeight);
      const layerPatch: StudioPatch = {
        ...basePatch,
        seed: layer.seed,
        visual: { ...basePatch.visual, mode: layer.visualMode, inverted: layer.inverted },
      };
      engine.render(ctx, baseWidth, baseHeight, frame, layerPatch, step, isPlaying, reducedMotion, options);
      target.save();
      target.setTransform(outputWidth / baseWidth, 0, 0, outputHeight / baseHeight, 0, 0);
      target.globalCompositeOperation = layer.inverted ? 'multiply' : 'screen';
      target.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
      target.drawImage(this.canvas, 0, 0, outputWidth, outputHeight, 0, 0, baseWidth, baseHeight);
      target.restore();
    }
  }
}
