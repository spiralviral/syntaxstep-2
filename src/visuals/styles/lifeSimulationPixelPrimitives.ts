export type PixelCtx = CanvasRenderingContext2D;

export const C = {
  ink: '#07111f', shadow: '#0b1d2b', navy: '#122d3b', navy2: '#1b4050',
  teal0: '#1b5961', teal1: '#287e7b', teal2: '#49b09a', mint: '#a2d7b4',
  cream: '#f0e4bd', pale: '#cad9bd', gold0: '#9c633e', gold1: '#d58b53',
  orange: '#edaa65', coral: '#d9685d', red: '#a94349', blue0: '#315f87',
  blue1: '#548eae', violet: '#8079a9', white: '#fff1d2', grid: '#173343',
};

export function rect(ctx: PixelCtx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

export function line(ctx: PixelCtx, x0: number, y0: number, x1: number, y1: number, color: string, thickness = 1): void {
  let x = Math.round(x0), y = Math.round(y0);
  const endX = Math.round(x1), endY = Math.round(y1);
  const dx = Math.abs(endX - x), sx = x < endX ? 1 : -1;
  const dy = -Math.abs(endY - y), sy = y < endY ? 1 : -1;
  let err = dx + dy;
  const half = Math.max(0, Math.floor(thickness / 2));
  for (;;) {
    rect(ctx, x - half, y - half, thickness, thickness, color);
    if (x === endX && y === endY) break;
    const twice = err * 2;
    if (twice >= dy) { err += dy; x += sx; }
    if (twice <= dx) { err += dx; y += sy; }
  }
}

export function poly(ctx: PixelCtx, points: ReadonlyArray<[number, number]>, fill: string, outline?: string): void {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(Math.round(points[0][0]), Math.round(points[0][1]));
  for (let i = 1; i < points.length; i++) ctx.lineTo(Math.round(points[i][0]), Math.round(points[i][1]));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.lineJoin = 'miter';
    ctx.stroke();
  }
}

export function ellipse(ctx: PixelCtx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  const rX = Math.max(1, Math.round(rx));
  const rY = Math.max(1, Math.round(ry));
  const centerX = Math.round(cx), centerY = Math.round(cy);
  for (let y = -rY; y <= rY; y++) {
    const span = Math.floor(rX * Math.sqrt(Math.max(0, 1 - (y * y) / (rY * rY))));
    rect(ctx, centerX - span, centerY + y, span * 2 + 1, 1, color);
  }
}

export function ring(ctx: PixelCtx, cx: number, cy: number, rx: number, ry: number, thickness: number, outside: string, inside: string): void {
  ellipse(ctx, cx, cy, rx, ry, outside);
  ellipse(ctx, cx, cy, Math.max(1, rx - thickness), Math.max(1, ry - thickness), inside);
}

export function dot(ctx: PixelCtx, x: number, y: number, color: string, size = 2): void {
  rect(ctx, Math.round(x), Math.round(y), size, size, color);
}

export function label(ctx: PixelCtx, value: string, x: number, y: number, size: number, color = C.cream, align: CanvasTextAlign = 'left'): void {
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.max(6, Math.round(size))}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(value, Math.round(x), Math.round(y));
}

export function panel(ctx: PixelCtx, x: number, y: number, w: number, h: number, title?: string): void {
  rect(ctx, x, y, w, h, C.shadow);
  rect(ctx, x + 1, y + 1, w - 2, h - 2, C.navy);
  line(ctx, x, y, x + w - 1, y, C.blue1);
  line(ctx, x, y + h - 1, x + w - 1, y + h - 1, C.navy2);
  line(ctx, x, y, x, y + h - 1, C.blue1);
  line(ctx, x + w - 1, y, x + w - 1, y + h - 1, C.ink);
  if (title) {
    rect(ctx, x + 5, y + 5, Math.min(w - 10, title.length * 5 + 8), 13, C.ink);
    label(ctx, title, x + 9, y + 7, 7, C.mint);
  }
}

export function arrow(ctx: PixelCtx, x1: number, y1: number, x2: number, y2: number, color = C.gold1): void {
  line(ctx, x1, y1, x2, y2, color, 2);
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len, uy = dy / len;
  line(ctx, x2, y2, x2 - ux * 5 - uy * 3, y2 - uy * 5 + ux * 3, color, 2);
  line(ctx, x2, y2, x2 - ux * 5 + uy * 3, y2 - uy * 5 - ux * 3, color, 2);
}

export function ditherRgb565(ctx: PixelCtx, width: number, height: number): void {
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = image.data;
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const quantize = (value: number, levels: number, threshold: number) => {
    const scaled = value / 255 * levels;
    return Math.round(Math.max(0, Math.min(levels, Math.floor(scaled + threshold))) / levels * 255);
  };
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const threshold = (bayer[y & 3][x & 3] + 0.5) / 16;
      pixels[i] = quantize(pixels[i], 31, threshold);
      pixels[i + 1] = quantize(pixels[i + 1], 63, (bayer[(y + 1) & 3][(x + 2) & 3] + 0.5) / 16);
      pixels[i + 2] = quantize(pixels[i + 2], 31, (bayer[(y + 2) & 3][(x + 1) & 3] + 0.5) / 16);
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function drawBackdrop(ctx: PixelCtx, width: number, height: number, phase: number): void {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#071421');
  gradient.addColorStop(0.52, '#102b38');
  gradient.addColorStop(1, '#081722');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const step = Math.max(12, Math.round(Math.min(width, height) / 18));
  for (let x = step; x < width; x += step) line(ctx, x, 0, x, height, C.grid);
  for (let y = step; y < height; y += step) line(ctx, 0, y, width, y, C.grid);
  for (let i = 0; i < 92; i++) {
    const x = (i * 73 + 19) % width;
    const y = (i * 47 + 13) % height;
    if ((i * 11) % 7 < 2) dot(ctx, x, y, i % 9 === 0 ? C.blue1 : C.navy2, 1);
  }
  const scanY = Math.floor((phase * 7) % Math.max(1, height));
  rect(ctx, 0, scanY, width, 1, '#24404b');
}

export function ditherEllipse(
  ctx: PixelCtx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ramp: readonly [string, string, string],
  lightBias = 0.48,
): void {
  const matrix = [
    [0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5],
  ];
  const left = Math.floor(cx - rx), right = Math.ceil(cx + rx);
  const top = Math.floor(cy - ry), bottom = Math.ceil(cy + ry);
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const nx = (x - cx) / Math.max(1, rx), ny = (y - cy) / Math.max(1, ry);
      const radius = nx * nx + ny * ny;
      if (radius > 1) continue;
      const illumination = Math.max(0, Math.min(1,
        lightBias - nx * 0.17 - ny * 0.24 + (1 - radius) * 0.13
      ));
      const threshold = (matrix[y & 3][x & 3] + 0.5) / 16;
      const shade = Math.max(0, Math.min(2, Math.floor(illumination * 2 + threshold)));
      if (shade > 0) rect(ctx, x, y, 1, 1, ramp[shade]);
    }
  }
}

export function cubicPixels(ctx: PixelCtx, p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], color: string, thickness = 2): void {
  let previous = p0;
  for (let i = 1; i <= 24; i++) {
    const t = i / 24, q = 1 - t;
    const current: [number, number] = [
      q*q*q*p0[0] + 3*q*q*t*p1[0] + 3*q*t*t*p2[0] + t*t*t*p3[0],
      q*q*q*p0[1] + 3*q*q*t*p1[1] + 3*q*t*t*p2[1] + t*t*t*p3[1],
    ];
    line(ctx, previous[0], previous[1], current[0], current[1], color, thickness);
    previous = current;
  }
}
