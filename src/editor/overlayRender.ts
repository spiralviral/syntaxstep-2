import type { EditorOverlaySnapshot } from './types';

export function drawEditorOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlays: EditorOverlaySnapshot[]
): void {
  if (!overlays.length) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const overlay of overlays) {
    const text = overlay.text.trim();
    if (!text) continue;
    const x = Math.max(0, Math.min(1, overlay.x)) * width;
    const y = Math.max(0, Math.min(1, overlay.y)) * height;
    ctx.globalAlpha = Math.max(0, Math.min(1, overlay.opacity));
    ctx.font = `700 ${Math.max(8, Math.min(240, overlay.fontSize))}px Arial, sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, overlay.fontSize * 0.12);
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = overlay.color === 'red' ? '#ff0000' : '#ffffff';
    ctx.strokeText(text, x, y, width * 0.9);
    ctx.fillText(text, x, y, width * 0.9);
  }
  ctx.restore();
}
