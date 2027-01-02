import type { EditorTransitionKind } from './types';

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function getGridFlipCellProgress(progress: number, column: number, row: number): number {
  const threshold = (((column * 17 + row * 31 + column * row * 7) % 41) / 40) * 0.62;
  return clamp((clamp(progress) - threshold) / 0.38);
}

/** Draw an incoming editor layer with a deterministic, source-colour-preserving reveal. */
export function drawEditorTransition(
  target: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  outputWidth: number,
  outputHeight: number,
  width: number,
  height: number,
  kind: EditorTransitionKind,
  progress: number,
): void {
  const amount = clamp(progress);
  if (amount <= 0) return;
  if (kind === 'wipe') {
    const revealWidth = width * amount;
    target.drawImage(source, 0, 0, outputWidth * amount, outputHeight, 0, 0, revealWidth, height);
    return;
  }
  if (kind === 'slices') {
    const bands = 8;
    const bandHeight = height / bands;
    for (let band = 0; band < bands; band++) {
      const local = clamp((amount - band * 0.055) / (1 - band * 0.055));
      if (local <= 0) continue;
      const revealWidth = width * local;
      const x = band % 2 === 0 ? 0 : width - revealWidth;
      const sourceX = x / width * outputWidth;
      const sourceWidth = revealWidth / width * outputWidth;
      const y = band * bandHeight;
      const sourceY = y / height * outputHeight;
      const sourceHeight = band === bands - 1 ? outputHeight - sourceY : bandHeight / height * outputHeight;
      target.drawImage(source, sourceX, sourceY, sourceWidth, sourceHeight, x, y, revealWidth, bandHeight);
    }
    return;
  }
  const columns = 8, rows = 5;
  const cellWidth = width / columns, cellHeight = height / rows;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const local = getGridFlipCellProgress(amount, column, row);
      if (local <= 0) continue;
      const scaleX = Math.max(0.015, Math.sin(local * Math.PI * 0.5));
      const x = column * cellWidth, y = row * cellHeight;
      const sourceX = x / width * outputWidth, sourceY = y / height * outputHeight;
      const sourceWidth = column === columns - 1 ? outputWidth - sourceX : cellWidth / width * outputWidth;
      const sourceHeight = row === rows - 1 ? outputHeight - sourceY : cellHeight / height * outputHeight;
      target.save();
      target.beginPath();
      target.rect(x, y, cellWidth, cellHeight);
      target.clip();
      target.translate(x + cellWidth * 0.5, 0);
      target.scale(scaleX, 1);
      target.translate(-(x + cellWidth * 0.5), 0);
      target.drawImage(source, sourceX, sourceY, sourceWidth, sourceHeight, x, y, cellWidth, cellHeight);
      target.restore();
    }
  }
}
