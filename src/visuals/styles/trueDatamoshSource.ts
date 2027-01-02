import type { StyleRenderCtx } from './types';
import { hash2 } from './types';

/** A full-frame, deterministic image source designed to give temporal corruption real structure. */
export function drawTrueDatamoshSource(rc: StyleRenderCtx, time: number, audioDrive = 0): void {
  const { ctx, mx, my, w, h, pal, seedOffset, s } = rc;
  const unit = Math.max(0.55, Math.min(1.5, s));
  const portrait = rc.composition?.profile.layout === 'portrait';
  const cx = mx + w * 0.5;
  const cy = my + h * (portrait ? 0.47 : 0.5);
  const radius = Math.min(w, h) * (portrait ? 0.46 : 0.43);
  const drive = Math.max(0, Math.min(1, audioDrive));
  const rotation = time * 0.075 + drive * 0.22 + hash2(seedOffset, 4, 19) * Math.PI * 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.fillStyle = pal.bg;
  ctx.fillRect(mx, my, w, h);

  // Dense, slowly deforming contour field gives the matcher real image detail everywhere.
  ctx.lineWidth = 0.7 * unit;
  for (let row = 0; row < 58; row++) {
    const y = my + h * row / 57;
    ctx.beginPath();
    for (let col = 0; col <= 54; col++) {
      const x = mx + w * col / 54;
      const nx = col / 54;
      const ny = row / 57;
      const wave = Math.sin(nx * 15 + time * 0.31 + seedOffset * 0.01)
        * Math.cos(ny * 11 - time * 0.23);
      const ridge = Math.sin(nx * 31 + ny * 17 + time * 0.12 + drive * 0.8);
      const py = y + (wave * (0.009 + drive * 0.012) + ridge * (0.003 + drive * 0.005)) * h;
      if (col === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.strokeStyle = row % 11 === 0 ? pal.accent : pal.fg;
    ctx.globalAlpha = row % 11 === 0 ? 0.38 : 0.13;
    ctx.stroke();
  }

  // Large crossing planes create coherent motion regions for block matching.
  for (let band = 0; band < 9; band++) {
    const y = my + h * (0.08 + band * 0.105);
    const offset = Math.sin(time * (0.19 + band * 0.013) + band * 1.7 + drive * (band % 2 ? 0.8 : -0.8)) * w * (0.09 + drive * 0.035);
    const bandHeight = h * (0.012 + hash2(band, 8, seedOffset) * 0.024 + drive * 0.012);
    ctx.globalAlpha = 0.18 + hash2(band, 2, seedOffset) * 0.2;
    ctx.fillStyle = band % 3 === 0 ? pal.accent : pal.fg;
    ctx.fillRect(mx + offset, y, w * (0.62 + hash2(band, 5, seedOffset) * 0.48), bandHeight);
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  // Nested elliptical shells and offset cut-outs form a moving, high-detail central object.
  for (let layer = 0; layer < 13; layer++) {
    const t = layer / 12;
    const rx = radius * (0.2 + t * 0.78) * (1 + drive * 0.08 * (layer % 2 ? 1 : -1));
    const ry = radius * (0.24 + t * 0.56) * (1 + drive * 0.06 * (layer % 3 === 0 ? 1 : -0.5));
    ctx.save();
    ctx.rotate(Math.sin(time * 0.16 + layer * 0.41) * (0.08 + t * 0.11));
    ctx.beginPath();
    ctx.ellipse(
      Math.sin(time * 0.21 + layer) * radius * 0.035,
      Math.cos(time * 0.17 + layer * 0.7) * radius * 0.025,
      rx, ry, 0, 0, Math.PI * 2,
    );
    ctx.strokeStyle = layer % 4 === 0 ? pal.accent : pal.fg;
    ctx.globalAlpha = 0.24 + (1 - t) * 0.42;
    ctx.lineWidth = (layer % 4 === 0 ? 2.2 : 0.8) * unit;
    ctx.stroke();

    if (layer % 2 === 0) {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, time * 0.04, 0, Math.PI * 2);
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = pal.fg;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Radial ribs and curved cross-connections create a dense, non-uniform silhouette.
  for (let spoke = 0; spoke < 84; spoke++) {
    const angle = spoke / 84 * Math.PI * 2;
    const wobble = Math.sin(angle * 7 + time * 0.28) * radius * 0.045;
    const inner = radius * (0.13 + hash2(spoke, 3, seedOffset) * 0.12);
    const outer = radius * (0.55 + hash2(spoke, 7, seedOffset) * 0.38);
    const bend = Math.sin(time * 0.22 + spoke * 0.19 + drive * 0.7) * radius * (0.08 + drive * 0.065);
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.quadraticCurveTo(
      Math.cos(angle + 0.24) * (inner + outer) * 0.5 + bend,
      Math.sin(angle + 0.24) * (inner + outer) * 0.5 - wobble,
      Math.cos(angle) * outer,
      Math.sin(angle) * outer,
    );
    ctx.strokeStyle = spoke % 9 === 0 ? pal.accent : pal.fg;
    ctx.globalAlpha = spoke % 9 === 0 ? 0.82 : 0.28;
    ctx.lineWidth = (spoke % 9 === 0 ? 1.8 : 0.65) * unit;
    ctx.stroke();
  }

  // Offset orbital forms move at different rates, so the source never becomes a static logo.
  for (let orbit = 0; orbit < 7; orbit++) {
    const angle = time * (0.09 + orbit * 0.013) * (orbit % 2 ? -1 : 1) + orbit * 0.91;
    const ox = Math.cos(angle) * radius * (0.25 + orbit * 0.075);
    const oy = Math.sin(angle * 1.17) * radius * (0.2 + orbit * 0.052);
    const r = radius * (0.035 + (orbit % 3) * 0.018);
    ctx.beginPath();
    ctx.ellipse(ox, oy, r * 1.7, r, angle, 0, Math.PI * 2);
    ctx.fillStyle = orbit % 2 ? pal.fg : pal.accent;
    ctx.globalAlpha = 0.76;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ox, oy, r * 2.1, 0, Math.PI * 2);
    ctx.strokeStyle = pal.fg;
    ctx.globalAlpha = 0.56;
    ctx.lineWidth = unit;
    ctx.stroke();
  }
  ctx.restore();

  // Perimeter modules add sharp, high-frequency features outside the central object.
  const cell = Math.max(16 * unit, Math.min(w, h) * (portrait ? 0.031 : 0.035) * (1 - drive * 0.08));
  const columns = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const n = hash2(col, row, seedOffset);
      if (n < 0.68) continue;
      const x = mx + col * cell;
      const y = my + row * cell;
      const inset = cell * 0.12;
      const size = cell * (0.22 + n * 0.48);
      ctx.globalAlpha = 0.18 + n * 0.34;
      ctx.strokeStyle = n > 0.94 ? pal.accent : pal.fg;
      ctx.lineWidth = (n > 0.94 ? 1.6 : 0.65) * unit;
      if (n > 0.84) {
        ctx.beginPath();
        ctx.rect(x + inset, y + inset, size, size);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x + inset, y + cell * 0.5);
        ctx.lineTo(x + cell - inset, y + cell * 0.5);
        ctx.moveTo(x + cell * 0.5, y + inset);
        ctx.lineTo(x + cell * 0.5, y + cell - inset);
        ctx.stroke();
      }
    }
  }

  // A few broad red/white structures guarantee readable macro motion at every aspect ratio.
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.moveTo(mx + w * 0.04, my + h * 0.19);
  ctx.lineTo(mx + w * 0.31, my + h * 0.11);
  ctx.lineTo(mx + w * 0.26, my + h * 0.15);
  ctx.lineTo(mx + w * 0.07, my + h * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = pal.fg;
  ctx.globalAlpha = 0.7;
  ctx.fillRect(mx + w * 0.73, my + h * 0.78, w * 0.22, Math.max(2, h * 0.008));
  ctx.fillRect(mx + w * 0.79, my + h * 0.81, w * 0.16, Math.max(2, h * 0.004));
  ctx.restore();
}
