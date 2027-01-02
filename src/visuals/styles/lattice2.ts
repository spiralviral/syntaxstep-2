import { StyleRenderCtx, hash2, specAt } from './types';
import { resolveLatticePhase } from './latticeAudio';
import { getDitherConfig, orderedThreshold } from './ditherPrint';
import { createTruchetCells } from './truchetTiling';

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

/** Ordered Bayer Dither Field — drop-switched two-ink screen with bass-sized dots */
export function drawBayerDither(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const config = getDitherConfig(rc, 14 - complexity * 4, 3);
  const cols = Math.ceil(w / config.step), rows = Math.ceil(h / config.step);
  const fg = new Path2D(), red = new Path2D();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const nx = (col + 0.5) / cols - 0.5, ny = (row + 0.5) / rows - 0.5;
      const distance = Math.hypot(nx, ny) * 2;
      const value = specAt(frame, Math.abs(Math.sin(distance * 2.4 - phase * 1.4))) * 0.8 + (1 - Math.min(1, distance)) * 0.35;
      if (value <= orderedThreshold(col, row, config.pattern, 117)) continue;
      const radius = Math.max(0.8 * rc.s, config.step * 0.38 * config.dotScale * (0.48 + value * 0.52));
      const target = value > 0.86 ? red : fg;
      const x = mx + (col + 0.5) * config.step, y = my + (row + 0.5) * config.step;
      target.moveTo(x + radius, y); target.arc(x, y, radius, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = pal.fg; ctx.fill(fg);
  ctx.fillStyle = pal.accent; ctx.fill(red);
}

/** Cairo Pentagonal Tiling — architectural interlocking basketweave grid */
export function drawCairoPentagons(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, complexity: baseComplexity } = rc;
  const phase = resolveLatticePhase(rc, 'cairo');
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const tile = Math.max(28, (64 - complexity * 22) * s);
  const cols = Math.ceil(w / tile) + 1;
  const rows = Math.ceil(h / tile) + 1;
  const fg = new Path2D();
  const red = new Path2D();
  const stroke = new Path2D();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = mx + c * tile + tile * 0.5;
      const cy = my + r * tile + tile * 0.5;
      const sp = specAt(frame, Math.abs(Math.sin((c + r) * 0.25 + phase * 0.6)));
      const swap = (r + c) % 2 === 0;
      stroke.rect(cx - tile * 0.5, cy - tile * 0.5, tile, tile);
      if (swap) {
        stroke.moveTo(cx - tile * 0.25, cy - tile * 0.5);
        stroke.lineTo(cx + tile * 0.25, cy + tile * 0.5);
      } else {
        stroke.moveTo(cx - tile * 0.5, cy - tile * 0.25);
        stroke.lineTo(cx + tile * 0.5, cy + tile * 0.25);
      }
      if (sp > 0.58) {
        (sp > 0.72 ? red : fg).rect(cx - tile * 0.28, cy - tile * 0.28, tile * 0.56, tile * 0.56);
      }
    }
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.stroke(stroke);
}

/** Warp & Weft Loom — shared-edge woven cells with a drop-switched isohedral basis */
export function drawWeaveWarpWeft(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, seedOffset } = rc;
  const state = rc.memory(() => ({ oblique: false, epoch: 0, wasDrop: false, bend: 0 }));
  if (rc.beat.isDrop && !state.wasDrop) { state.oblique = !state.oblique; state.epoch += 1; }
  state.wasDrop = rc.beat.isDrop;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const unit = Math.min(w, h);
  const tileWidth = Math.max(22, unit * (portrait ? 0.09 : 0.075));
  const tileHeight = tileWidth * (portrait ? 1.22 : 0.82);
  const target = Math.max(0, Math.min(1, rc.motion.mid * 0.62 + rc.motion.low * 0.25 + rc.motion.flux * 0.13)) * (1 - rc.beat.build);
  state.bend += (target - state.bend) * (1 - Math.pow(0.84, Math.max(0, rc.dtScale)));
  const cells = createTruchetCells({
    x: mx - tileWidth * 2, y: my - tileHeight * 2, width: w + tileWidth * 4, height: h + tileHeight * 4,
    tileWidth, tileHeight, skew: state.oblique ? 0.28 : 0, bend: tileHeight * 0.1 * state.bend,
    phase: rc.motion.phase, seed: seedOffset, epoch: state.epoch,
  });
  const warp = new Path2D(), weft = new Path2D(), red = new Path2D(), seams = new Path2D();
  for (const cell of cells) {
    const [a, b, c, d] = cell.corners;
    const [top, right, bottom, left] = cell.controls;
    const [tm, rm, bm, lm] = cell.edgeMids;
    seams.moveTo(a.x, a.y); seams.quadraticCurveTo(top.x, top.y, b.x, b.y);
    seams.quadraticCurveTo(right.x, right.y, c.x, c.y);
    seams.quadraticCurveTo(bottom.x, bottom.y, d.x, d.y);
    seams.quadraticCurveTo(left.x, left.y, a.x, a.y);
    const sp = specAt(frame, ((cell.col * 0.17 + cell.row * 0.31) % 1 + 1) % 1);
    const path = sp > 0.7 ? red : (cell.turn ? warp : weft);
    if (cell.turn) {
      path.moveTo(tm.x, tm.y); path.quadraticCurveTo(b.x, b.y, rm.x, rm.y);
      path.moveTo(bm.x, bm.y); path.quadraticCurveTo(d.x, d.y, lm.x, lm.y);
    } else {
      path.moveTo(tm.x, tm.y); path.quadraticCurveTo(a.x, a.y, lm.x, lm.y);
      path.moveTo(bm.x, bm.y); path.quadraticCurveTo(c.x, c.y, rm.x, rm.y);
    }
  }
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.strokeStyle = pal.fg; ctx.lineWidth = Math.max(1, 1.2 * s); ctx.stroke(seams);
  ctx.lineWidth = Math.max(2, (2.8 + rc.motion.bass * 2.4) * s); ctx.strokeStyle = pal.fg; ctx.stroke(warp);
  ctx.strokeStyle = pal.accent; ctx.stroke(red);
  ctx.lineWidth = Math.max(1.5, 2 * s); ctx.strokeStyle = pal.fg; ctx.stroke(weft);
  ctx.restore();
}

/** Bridget Riley Op-Art Waves — sinuous high-contrast optical zebra bands */
export function drawOpartWaves(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, complexity: baseComplexity } = rc;
  const phase = resolveLatticePhase(rc, 'op-art');
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const stripes = Math.round(18 + complexity * 18);
  const sh = h / stripes;
  const fg = new Path2D();
  const red = new Path2D();
  const segs = 48;

  for (let i = 0; i < stripes; i++) {
    if (i % 2 === 1) continue;
    const t = i % 6 === 0 && frame.subPulse > 0.45 ? red : fg;
    const baseY = my + i * sh;
    for (let j = 0; j <= segs; j++) {
      const u = j / segs;
      const x = mx + u * w;
      const dy = Math.sin(u * Math.PI * 5 + phase * 1.8 + i * 0.35) * sh * (0.9 + frame.subEnergy * 1.6);
      if (j === 0) t.moveTo(x, baseY + dy);
      else t.lineTo(x, baseY + dy);
    }
    for (let j = segs; j >= 0; j--) {
      const u = j / segs;
      const x = mx + u * w;
      const dy = Math.sin(u * Math.PI * 5 + phase * 1.8 + i * 0.35) * sh * (0.9 + frame.subEnergy * 1.6);
      t.lineTo(x, baseY + sh * 0.88 + dy);
    }
    t.closePath();
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  ctx.restore();
  void s;
}

/** Vasarely Sphere Illusion — warped checkerboard bulging around center */
export function drawVasarelySphere(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s } = rc;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const maxR = Math.min(w, h) * 0.44;
  const n = 16;
  const cell = (maxR * 2) / n;
  const ox = cx - maxR;
  const oy = cy - maxR;
  const fg = new Path2D();
  const red = new Path2D();

  const warp = (px: number, py: number): [number, number] => {
    const dx = (px - cx) / maxR;
    const dy = (py - cy) / maxR;
    const r = Math.hypot(dx, dy);
    if (r >= 1 || r < 1e-4) return [px, py];
    const bulge = Math.sin(r * Math.PI * 0.5) * (0.65 + frame.subPulse * 0.25 + Math.sin(phase) * 0.08);
    const scale = bulge / r;
    return [cx + dx * scale * maxR, cy + dy * scale * maxR];
  };

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if ((r + c) % 2 === 0) continue;
      const p0 = warp(ox + c * cell, oy + r * cell);
      const p1 = warp(ox + (c + 1) * cell, oy + r * cell);
      const p2 = warp(ox + (c + 1) * cell, oy + (r + 1) * cell);
      const p3 = warp(ox + c * cell, oy + (r + 1) * cell);
      const dist = Math.hypot(c - n * 0.5 + 0.5, r - n * 0.5 + 0.5) / (n * 0.5);
      const t = dist < 0.36 ? red : fg;
      t.moveTo(p0[0], p0[1]);
      t.lineTo(p1[0], p1[1]);
      t.lineTo(p2[0], p2[1]);
      t.lineTo(p3[0], p3[1]);
      t.closePath();
    }
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  void s;
}

/** Staggered Brick Bond — rhythmic masonry grid pulsing width with FFT */
export function drawBrickMasonry(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const rows = Math.round(14 + complexity * 14);
  const cols = Math.round(10 + complexity * 8);
  const rh = h / rows;
  const cw = w / cols;
  const fg = new Path2D();
  const red = new Path2D();
  const tick = Math.floor(phase * 2);

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const sp = specAt(frame, Math.abs(c / cols - 0.5) * 2);
      const n = hash2(c, r, seedOffset + tick);
      if (n < 0.25 && sp < 0.5) continue;
      const x = Math.max(mx, mx + c * cw + off + 2);
      const rw = Math.min(mx + w - x, cw - 4);
      if (rw <= 1) continue;
      (sp > 0.65 || n > 0.88 ? red : fg).rect(x, my + r * rh + 2, rw, Math.max(1, rh - 4));
    }
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
}

/** Kinetic Diagonal Hazard Stripes — sweeping architectural slash field */
export function drawDiagonalStripes(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const gap = Math.max(16, (44 - complexity * 16) * s);
  const scroll = (phase * 70) % (gap * 2);
  const fg = new Path2D();
  const red = new Path2D();
  let idx = 0;

  for (let x = -h; x < w + h; x += gap) {
    const sp = specAt(frame, Math.abs(((x / w) % 1)));
    const thick = gap * (0.25 + sp * 0.52);
    const sx = mx + x + scroll;
    const target = idx % 5 === 0 && frame.subPulse > 0.45 ? red : fg;
    target.moveTo(sx, my);
    target.lineTo(sx + thick, my);
    target.lineTo(sx + thick - h, my + h);
    target.lineTo(sx - h, my + h);
    target.closePath();
    idx++;
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  ctx.restore();
}

/** Perspective Floor Checkerboard — infinite synth horizon rushing forward */
export function drawCheckerPerspective(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal } = rc;
  const horY = my + h * (0.34 - frame.subPulse * 0.04);
  const rows = 14;
  const cols = 16;
  const cx = mx + w * 0.5;
  const fg = new Path2D();
  const red = new Path2D();
  const scroll = (phase * 2.4) % 2;

  for (let r = 0; r < rows; r++) {
    const z0 = (r + 0.4) / rows;
    const z1 = (r + 1.4) / rows;
    const y0 = horY + Math.pow(z0, 1.9) * (my + h - horY);
    const y1 = horY + Math.pow(z1, 1.9) * (my + h - horY);
    for (let c = -cols / 2; c < cols / 2; c++) {
      if ((r + c + Math.floor(scroll)) % 2 !== 0) continue;
      const x00 = cx + (c / 3.5) * w * Math.pow(z0, 1.4);
      const x01 = cx + ((c + 1) / 3.5) * w * Math.pow(z0, 1.4);
      const x11 = cx + ((c + 1) / 3.5) * w * Math.pow(z1, 1.4);
      const x10 = cx + (c / 3.5) * w * Math.pow(z1, 1.4);
      const t = (c === 0 || c === -1) && frame.subPulse > 0.5 ? red : fg;
      t.moveTo(x00, y0);
      t.lineTo(x01, y0);
      t.lineTo(x11, y1);
      t.lineTo(x10, y1);
      t.closePath();
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(mx, horY - 1, w, 2);
  ctx.restore();
}

/** Industrial Diamond Plate — alternating stamped metallic tread grid */
export function drawDiamondPlate(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const step = Math.max(18, (40 - complexity * 14) * s);
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;
  const fg = new Path2D();
  const red = new Path2D();

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = mx + (c + 0.5) * step;
      const py = my + (r + 0.5) * step;
      const sp = specAt(frame, (c + r) / (cols + rows));
      const a = (r + c) % 2 === 0 ? Math.PI * 0.25 : -Math.PI * 0.25;
      const l = step * (0.28 + sp * 0.28);
      const t = sp > 0.64 ? red : fg;
      t.moveTo(px - Math.cos(a) * l, py - Math.sin(a) * l);
      t.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(2, 4 * s);
  ctx.lineCap = 'round';
  ctx.stroke(fg);
  ctx.strokeStyle = pal.accent;
  ctx.stroke(red);
  ctx.lineCap = 'butt';
}

/** Audio Labyrinth Maze — diagonal wall field flipping corridors on flux */
export function drawPixelMaze(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const cell = Math.max(14, Math.round((32 - complexity * 12) * s));
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const fg = new Path2D();
  const red = new Path2D();
  const tick = Math.floor(phase * 1.4);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sp = specAt(frame, (c + r * 0.5) / (cols + rows));
      const flip = hash2(c, r, seedOffset + (sp > 0.55 ? tick : 0)) > 0.5;
      const x = mx + c * cell;
      const y = my + r * cell;
      const t = sp > 0.68 ? red : fg;
      if (flip) {
        t.moveTo(x, y);
        t.lineTo(x + cell, y + cell);
      } else {
        t.moveTo(x + cell, y);
        t.lineTo(x, y + cell);
      }
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.5, 2.6 * s);
  ctx.stroke(fg);
  ctx.strokeStyle = pal.accent;
  ctx.stroke(red);
}
