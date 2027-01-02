import { DepthState, Env, Fn, G, Pt, Ripple, TAU, clamp01, depthPrimitive, flushSegments, makeStyle, smoothstep } from './depthShared';

import { hash2, specAt } from './types';

// ---------- 352 Contour Relief ----------
// Crisp marching-squares topographic iso-depth lines with red ridge crests & shock rings.
const contourRelief = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const cols = Math.round(36 + rc.complexity * 34);
  const rows = Math.max(20, Math.round(cols * (h / w)));
  const field = new Float32Array((cols + 1) * (rows + 1));
  for (let j = 0; j <= rows; j++) {
    const y = (j / rows) * h;
    const ny = (y - cy) / rad;
    for (let i = 0; i <= cols; i++) {
      const x = (i / cols) * w;
      const nx = (x - cx) / rad;
      field[j * (cols + 1) + i] = zAt(nx, ny);
    }
  }

  const levels = 11 + Math.round(rc.complexity * 9);
  const fineSegs: number[] = [];
  const boldSegs: number[] = [];
  const redSegs: number[] = [];
  const cw = w / cols;
  const ch = h / rows;
  const interp = (v0: number, v1: number, lv: number) => (lv - v0) / (v1 - v0 || 1e-6);

  for (let li = 1; li < levels; li++) {
    const lv = li / levels;
    const isRed = li >= levels - 2 || (st.kick > 0.35 && li === Math.floor(levels * (0.45 + 0.35 * (1 - st.kick))));
    const isBold = li % 3 === 0;
    const target = isRed ? redSegs : isBold ? boldSegs : fineSegs;
    for (let j = 0; j < rows; j++) {
      const r0 = j * (cols + 1);
      const r1 = r0 + (cols + 1);
      const y0 = j * ch;
      const y1 = y0 + ch;
      for (let i = 0; i < cols; i++) {
        const a = field[r0 + i];
        const b = field[r0 + i + 1];
        const c = field[r1 + i + 1];
        const d = field[r1 + i];
        const mask = (a >= lv ? 1 : 0) | (b >= lv ? 2 : 0) | (c >= lv ? 4 : 0) | (d >= lv ? 8 : 0);
        if (mask === 0 || mask === 15) continue;
        const x0 = i * cw;
        const x1 = x0 + cw;
        const top: Pt = [x0 + interp(a, b, lv) * cw, y0];
        const right: Pt = [x1, y0 + interp(b, c, lv) * ch];
        const bot: Pt = [x0 + interp(d, c, lv) * cw, y1];
        const left: Pt = [x0, y0 + interp(a, d, lv) * ch];
        const push = (p: Pt, q: Pt) => target.push(p[0], p[1], q[0], q[1]);
        switch (mask) {
          case 1: case 14: push(left, top); break;
          case 2: case 13: push(top, right); break;
          case 3: case 12: push(left, right); break;
          case 4: case 11: push(right, bot); break;
          case 5: push(left, top); push(right, bot); break;
          case 6: case 9: push(top, bot); break;
          case 7: case 8: push(left, bot); break;
          case 10: push(left, bot); push(top, right); break;
        }
      }
    }
  }

  flushSegments(g, fineSegs, ink, Math.max(1, 1.15 * u));
  flushSegments(g, boldSegs, ink, Math.max(1.6, 2.5 * u));
  flushSegments(g, redSegs, red, Math.max(2, 3.1 * u));

  // Crisp tick marks on high-elevation centers
  if (st.hat > 0.25) {
    g.strokeStyle = red;
    g.lineWidth = Math.max(1.2, 1.6 * u);
    const arm = (5 + st.hat * 5) * u;
    g.beginPath();
    for (let j = 2; j < rows - 1; j += 4) {
      for (let i = 2; i < cols - 1; i += 4) {
        if (field[j * (cols + 1) + i] > 0.78) {
          const x = i * cw;
          const y = j * ch;
          g.moveTo(x - arm, y);
          g.lineTo(x + arm, y);
          g.moveTo(x, y - arm);
          g.lineTo(x, y + arm);
        }
      }
    }
    g.stroke();
  }
}, 'contour');

// ---------- 353 Normal Hatch ----------
// Surface normals steer engraving hatch angle & density inside each cell.
const normalHatch = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, normalAt, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const cell = Math.max(14 * u, Math.min(w, h) / (18 + Math.round(rc.complexity * 14)));
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const lx = Math.cos(st.lightAngle) * 0.72;
  const ly = Math.sin(st.lightAngle) * 0.72;
  const lz = 0.69;

  const inkSegs: number[] = [];
  const redSegs: number[] = [];
  const half = cell * 0.44;

  for (let j = 0; j < rows; j++) {
    const py = (j + 0.5) * cell;
    const ny = (py - cy) / rad;
    for (let i = 0; i < cols; i++) {
      const px = (i + 0.5) * cell;
      const nx = (px - cx) / rad;
      const z = zAt(nx, ny);
      const [vx, vy, vz] = normalAt(nx, ny);
      const ndl = clamp01(vx * lx + vy * ly + vz * lz);
      const slope = Math.hypot(vx, vy);
      const ang = Math.atan2(vy, vx) + Math.PI * 0.5;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const pxPerp = -sa;
      const pyPerp = ca;

      // Fewer lines on bright lit slopes, dense engraving in shadow/steep areas
      const count = 1 + Math.round((1 - ndl) * 4 + slope * 1.4);
      const len = half * (0.55 + z * 0.5 + st.kick * 0.14);
      const isRed = z > 0.76 || (ndl > 0.91 && z > 0.48) || (st.snare > 0.4 && slope > 0.55);
      const target = isRed ? redSegs : inkSegs;

      for (let k = 0; k < count; k++) {
        const off = count === 1 ? 0 : ((k / (count - 1)) - 0.5) * cell * 0.72;
        const ox = px + pxPerp * off;
        const oy = py + pyPerp * off;
        target.push(ox - ca * len, oy - sa * len, ox + ca * len, oy + sa * len);
      }
    }
  }

  flushSegments(g, inkSegs, ink, Math.max(1, 1.55 * u));
  flushSegments(g, redSegs, red, Math.max(1.2, 2.0 * u));
}, 'hatch');

// ---------- 354 Z-Slice Strata ----------
// Back-to-front hidden-line horizontal slices displaced by depth, torn on the snare.
const zSlices = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const slices = 28 + Math.round(rc.complexity * 26);
  const segs = 76 + Math.round(rc.complexity * 48);
  const lift = Math.min(w, h) * (0.19 + st.kick * 0.06 + rc.frame.subEnergy * 0.05);
  const topPad = h * 0.2;
  const usableH = h * 0.74;
  const activeIdx = Math.floor((0.5 + 0.5 * Math.sin(rc.phase * 1.1)) * slices);

  for (let sIdx = 0; sIdx < slices; sIdx++) {
    const f = sIdx / (slices - 1);
    const baseY = topPad + f * usableH;
    const ny = (baseY - cy) / rad;
    const tear =
      st.tearShift > 0.08
        ? (hash2(sIdx, Math.floor(rc.beat.bar), st.seed) - 0.5) * w * 0.08 * st.tearShift * (hash2(sIdx, 9, st.seed) > 0.68 ? 1 : 0)
        : 0;

    let maxZ = 0;
    g.beginPath();
    for (let i = 0; i <= segs; i++) {
      const xf = i / segs;
      const x = xf * w + tear;
      const nx = (x - cx) / rad;
      const z = zAt(nx, ny);
      if (z > maxZ) maxZ = z;
      const y = baseY - z * lift;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    const isRed = sIdx === activeIdx || (maxZ > 0.88 && sIdx % 4 === 0);

    // Fill occlusion skirt down to bottom so deeper slices hide behind foreground ridges
    g.lineTo(w + tear, h + 4);
    g.lineTo(tear, h + 4);
    g.closePath();
    g.fillStyle = bg;
    g.fill();

    // Stroke only top crest line
    g.beginPath();
    for (let i = 0; i <= segs; i++) {
      const xf = i / segs;
      const x = xf * w + tear;
      const nx = (x - cx) / rad;
      const z = zAt(nx, ny);
      const y = baseY - z * lift;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = isRed ? red : ink;
    g.lineWidth = isRed ? Math.max(1.8, 3.0 * u) : Math.max(1.1, 1.8 * u);
    g.stroke();
  }
}, 'slices');

// ---------- 355 Depth Columns ----------
// Extruded oblique plinth columns rising out of the live depth field.
const voxelTowers = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const cols = 14 + Math.round(rc.complexity * 10);
  const rows = Math.max(9, Math.round(cols * (h / w) * 0.88));
  const cellW = (w * 0.88) / cols;
  const cellH = (h * 0.72) / rows;
  const ox = w * 0.06;
  const oy = h * 0.24;
  const maxLift = Math.min(w, h) * (0.2 + st.kick * 0.07 + rc.frame.subEnergy * 0.04);
  const slantX = cellW * 0.24;
  const slantY = cellH * 0.36;
  const lw = Math.max(1, 1.35 * u);

  g.lineWidth = lw;
  for (let j = 0; j < rows; j++) {
    const baseY = oy + (j + 0.5) * cellH;
    const ny = (baseY - cy) / rad;
    for (let i = 0; i < cols; i++) {
      const baseX = ox + (i + 0.5) * cellW;
      const nx = (baseX - cx) / rad;
      const z = zAt(nx, ny);
      const lift = Math.pow(z, 1.15) * maxLift;
      const hw = cellW * 0.4;
      const hh = cellH * 0.34;
      const tx = baseX;
      const ty = baseY - lift;
      const isPeak = z > 0.73 || (st.snare > 0.45 && z > 0.56);

      // Front face (ink-filled for crisp architectural contrast)
      g.beginPath();
      g.moveTo(tx - hw, ty + hh);
      g.lineTo(tx + hw, ty + hh);
      g.lineTo(tx + hw, baseY + hh);
      g.lineTo(tx - hw, baseY + hh);
      g.closePath();
      g.fillStyle = ink;
      g.fill();
      g.strokeStyle = bg;
      g.stroke();

      // Right side face (ground-filled with ink border)
      g.beginPath();
      g.moveTo(tx + hw, ty + hh);
      g.lineTo(tx + hw + slantX, ty + hh - slantY);
      g.lineTo(tx + hw + slantX, baseY + hh - slantY);
      g.lineTo(tx + hw, baseY + hh);
      g.closePath();
      g.fillStyle = bg;
      g.fill();
      g.strokeStyle = ink;
      g.stroke();

      // Top face (red on high peaks, ground with crisp ink rim otherwise)
      g.beginPath();
      g.moveTo(tx - hw, ty + hh);
      g.lineTo(tx + hw, ty + hh);
      g.lineTo(tx + hw + slantX, ty + hh - slantY);
      g.lineTo(tx - hw + slantX, ty + hh - slantY);
      g.closePath();
      g.fillStyle = isPeak ? red : bg;
      g.fill();
      g.strokeStyle = isPeak ? bg : ink;
      g.stroke();
    }
  }
}, 'columns');

// ---------- 356 Parallax Twins ----------
// Stereo red-and-ink horizontal parallax displacement from one crisp depth map.

export const DEPTH: Array<[string, string, string, Fn]> = [
  ['dp_contour_relief', 'Contour Relief', 'Topographic depth contours cut from a moving relief field with kick shockwaves.', contourRelief],
  ['dp_normal_hatch', 'Normal Hatch', 'Engraving hatch angle and weight steered directly by depth-map surface normals.', normalHatch],
  ['dp_z_slices', 'Z-Slice Strata', 'Hidden-line scanline slices stacked over a live height field and torn on the snare.', zSlices],
  ['dp_voxel_towers', 'Depth Columns', 'Oblique architectural plinths rising out of the depth map with red high crests.', voxelTowers],
];
