import { DepthState, Env, Fn, G, Pt, Ripple, TAU, clamp01, depthPrimitive, flushSegments, makeStyle, smoothstep } from './depthShared';

import { hash2, specAt } from './types';

const anaglyphShift = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const spacing = Math.max(12 * u, Math.min(w, h) / (26 + Math.round(rc.complexity * 20)));
  const cols = Math.ceil(w / spacing) + 2;
  const rows = Math.ceil(h / spacing) + 1;
  const maxShift = (18 + rc.frame.subEnergy * 14 + st.kick * 12) * u;

  const inkSegs: number[] = [];
  const redSegs: number[] = [];
  const barH = spacing * 0.44;
  const lw = Math.max(1.2, 2.2 * u);

  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) * spacing;
    const ny = (y - cy) / rad;
    const waveScan = Math.abs(Math.sin(ny * 3 - rc.phase * 1.4)) > 0.94 ? 1.25 : 1;
    for (let i = -1; i < cols; i++) {
      const x = (i + 0.5) * spacing;
      const nx = (x - cx) / rad;
      const z = zAt(nx, ny);
      const shift = (z - 0.35) * maxShift * waveScan;
      const half = barH * (0.28 + z * 0.72);
      const lx = x - shift;
      const rx = x + shift;
      inkSegs.push(lx, y - half, lx, y + half);
      redSegs.push(rx, y - half, rx, y + half);
    }
  }

  // Draw red channel slightly offset horizontally behind ink so high-depth areas split dramatically
  flushSegments(g, redSegs, red, lw);
  flushSegments(g, inkSegs, ink, lw * 0.92);

  // Thin horizontal datum scanlines through the field for depth anchoring
  const guideSegs: number[] = [];
  for (let j = 2; j < rows; j += 6) {
    const y = (j + 0.5) * spacing;
    guideSegs.push(0, y, w, y);
  }
  flushSegments(g, guideSegs, ink, Math.max(0.8, 0.85 * u));
}, 'anaglyph');

// ---------- 357 Focus Field ----------
// Simulated shallow depth-of-field: in-focus plane snaps sharp, out-of-focus blooms to rings.
const dofDots = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const step = Math.max(18 * u, Math.min(w, h) / (18 + Math.round(rc.complexity * 12)));
  const cols = Math.ceil(w / step);
  const rows = Math.ceil(h / step);
  const focus = st.focusZ + (st.kick * 0.12);

  const crossSegs: number[] = [];
  const sharpPts: number[] = [];
  const ringData: Array<[number, number, number, boolean]> = [];
  const lw = Math.max(1.1, 1.8 * u);

  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) * step;
    const ny = (y - cy) / rad;
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * step;
      const nx = (x - cx) / rad;
      const z = zAt(nx, ny);
      const blur = Math.abs(z - focus);
      if (blur < 0.085) {
        // Razor-sharp focal lock plane (red crosshairs + crisp dot)
        const arm = step * 0.3;
        crossSegs.push(x - arm, y, x + arm, y, x, y - arm, x, y + arm);
        sharpPts.push(x, y);
      } else {
        // Circle-of-confusion aperture rings sized by distance from focus plane
        const r = Math.min(step * 0.46, step * (0.09 + blur * 0.62 + st.hat * 0.05));
        ringData.push([x, y, r, blur > 0.46 && z > 0.6]);
      }
    }
  }

  // Draw out-of-focus rings in crisp batches
  g.strokeStyle = ink;
  g.lineWidth = lw;
  for (let i = 0; i < ringData.length; i += 28) {
    g.beginPath();
    const end = Math.min(ringData.length, i + 28);
    for (let k = i; k < end; k++) {
      const [x, y, r, isOuter] = ringData[k];
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
      if (isOuter && r > step * 0.28) {
        const ir = r * 0.56;
        g.moveTo(x + ir, y);
        g.arc(x, y, ir, 0, TAU);
      }
    }
    g.stroke();
  }

  // Draw razor focal crosshairs & center pips in red
  flushSegments(g, crossSegs, red, Math.max(1.2, 1.8 * u));
  g.fillStyle = ink;
  const pip = Math.max(1.6, 2.4 * u);
  for (let i = 0; i < sharpPts.length; i += 2) {
    g.fillRect(sharpPts[i] - pip, sharpPts[i + 1] - pip, pip * 2, pip * 2);
  }
}, 'focus');

// ---------- 358 Ray Shadow ----------
// Genuine height-field shadow ray-marching under an orbiting directional light.
const shadowCast = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const cell = Math.max(11 * u, Math.min(w, h) / (26 + Math.round(rc.complexity * 20)));
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const dx = Math.cos(st.lightAngle) * 0.085;
  const dy = Math.sin(st.lightAngle) * 0.085;
  const dz = 0.075 + (1 - st.kick) * 0.025;
  const raySteps = 7;

  const shadowRects: Array<[number, number, number, number]> = [];
  const litSegs: number[] = [];
  const rimRects: Array<[number, number, number, number]> = [];

  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) * cell;
    const ny = (y - cy) / rad;
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * cell;
      const nx = (x - cx) / rad;
      const z0 = zAt(nx, ny);
      let occluded = 0;
      for (let s = 1; s <= raySteps; s++) {
        const zSample = zAt(nx + dx * s, ny + dy * s);
        const rayH = z0 + dz * s;
        if (zSample > rayH) {
          occluded = Math.max(occluded, zSample - rayH);
        }
      }
      if (occluded > 0.015) {
        const k = clamp01(0.45 + occluded * 2.8);
        const sw = cell * k * 0.92;
        const sh = cell * 0.88;
        shadowRects.push([x - sw * 0.5, y - sh * 0.5, sw, sh]);
      } else if (z0 > 0.72) {
        const rs = cell * (0.28 + (z0 - 0.72) * 1.6);
        rimRects.push([x - rs * 0.5, y - rs * 0.5, rs, rs]);
      } else {
        const half = cell * (0.12 + z0 * 0.24);
        litSegs.push(x - half, y, x + half, y);
      }
    }
  }

  g.fillStyle = ink;
  for (let i = 0; i < shadowRects.length; i++) {
    const [rx, ry, rw, rh] = shadowRects[i];
    g.fillRect(rx, ry, rw, rh);
  }
  flushSegments(g, litSegs, ink, Math.max(1, 1.3 * u));

  g.fillStyle = red;
  for (let i = 0; i < rimRects.length; i++) {
    const [rx, ry, rw, rh] = rimRects[i];
    g.fillRect(rx, ry, rw, rh);
  }
}, 'shadow');

// ---------- 359 Relief Warp ----------
// Perspective-displaced rectilinear wire grid warped directly by the depth field.
const displacementGrid = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const lines = 22 + Math.round(rc.complexity * 18);
  const segs = 56 + Math.round(rc.complexity * 32);
  const disp = Math.min(w, h) * (0.095 + st.kick * 0.045 + rc.frame.subEnergy * 0.03);

  const mapPt = (xf: number, yf: number): [number, number, number] => {
    const px = xf * w;
    const py = yf * h;
    const nx = (px - cx) / rad;
    const ny = (py - cy) / rad;
    const z = zAt(nx, ny);
    const radial = 1 + (z - 0.35) * 0.14;
    const rx = cx + (px - cx) * radial;
    const ry = cy + (py - cy) * radial - z * disp;
    return [rx, ry, z];
  };

  const inkLW = Math.max(1, 1.45 * u);
  const redLW = Math.max(1.5, 2.35 * u);

  // Horizontal latitude warps
  for (let j = 0; j < lines; j++) {
    const yf = j / (lines - 1);
    const isRed = j === Math.floor(lines * (0.5 + 0.32 * Math.sin(rc.phase * 0.8))) || (st.snare > 0.35 && j % 5 === 0);
    g.beginPath();
    for (let i = 0; i <= segs; i++) {
      const [x, y] = mapPt(i / segs, yf);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = isRed ? red : ink;
    g.lineWidth = isRed ? redLW : inkLW;
    g.stroke();
  }

  // Vertical longitude warps
  const vLines = Math.round(lines * (w / h));
  for (let i = 0; i < vLines; i++) {
    const xf = i / (vLines - 1);
    const isRed = i === Math.floor(vLines * 0.5) && st.kick > 0.25;
    g.beginPath();
    for (let j = 0; j <= segs; j++) {
      const [x, y] = mapPt(xf, j / segs);
      if (j === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = isRed ? red : ink;
    g.lineWidth = isRed ? redLW : inkLW;
    g.stroke();
  }
}, 'displacement');

// ---------- 360 Crevice Grain ----------
// Ambient-occlusion stipple driven by local depth concavity (Laplacian curvature).
const ambientStipple = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt, laplacianAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const cell = Math.max(10 * u, Math.min(w, h) / (30 + Math.round(rc.complexity * 24)));
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const inkPts: Array<[number, number, number]> = [];
  const redPts: Array<[number, number, number]> = [];
  const pulse = 1 + st.kick * 0.2 + rc.frame.highEnergy * 0.12;

  for (let j = 0; j < rows; j++) {
    const y = (j + 0.5) * cell;
    const ny = (y - cy) / rad;
    for (let i = 0; i < cols; i++) {
      const x = (i + 0.5) * cell;
      const nx = (x - cx) / rad;
      const z = zAt(nx, ny);
      const lap = laplacianAt(nx, ny);
      // Positive laplacian = valley/crevice (heavy ambient occlusion grain)
      const ao = clamp01(0.45 + lap * 46 - z * 0.36);
      const spec = clamp01(-lap * 38 + z * 0.45 - 0.52);
      const jitterX = (hash2(i, j, st.seed) - 0.5) * cell * 0.42;
      const jitterY = (hash2(j, i, st.seed + 5) - 0.5) * cell * 0.42;

      if (spec > 0.28 && (i + j) % 2 === 0) {
        const s = cell * (0.2 + spec * 0.42) * pulse;
        redPts.push([x + jitterX, y + jitterY, s]);
      } else if (ao > 0.2) {
        const s = cell * (0.14 + ao * 0.62);
        inkPts.push([x + jitterX, y + jitterY, s]);
      }
    }
  }

  // Draw square/crisp stipple marks in batches (faster and sharper at 4K than arcs)
  g.fillStyle = ink;
  for (let i = 0; i < inkPts.length; i++) {
    const [x, y, s] = inkPts[i];
    g.fillRect(x - s * 0.5, y - s * 0.5, s, s);
  }
  g.fillStyle = red;
  for (let i = 0; i < redPts.length; i++) {
    const [x, y, s] = redPts[i];
    g.fillRect(x - s * 0.5, y - s * 0.5, s, s);
  }
}, 'stipple');

// ---------- 361 Refract Depth ----------
// Marries depth maps and moiré: high-frequency screen refracted by the depth gradient.
const refractLens = makeStyle(({ g, w, h, cx, cy, rad, u, rc, st, ink, red, bg, zAt, gradAt }) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const strips = 36 + Math.round(rc.complexity * 28);
  const segs = 80 + Math.round(rc.complexity * 40);
  const refractPower = (0.09 + specAt(rc.frame, 0.14) * 0.08 + st.kick * 0.06) * rad;
  const rot = Math.sin(rc.phase * 0.22) * 0.35 + st.seed * 0.2;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);

  const inkLW = Math.max(1, 1.55 * u);
  const redLW = Math.max(1.3, 2.2 * u);
  const redSegs: number[] = [];

  for (let li = 0; li < strips; li++) {
    const v = (li / (strips - 1) - 0.5) * 2.2;
    g.beginPath();
    for (let i = 0; i <= segs; i++) {
      const uPos = (i / segs - 0.5) * 2.6;
      const baseX = cx + (uPos * cr - v * sr) * rad;
      const baseY = cy + (uPos * sr + v * cr) * rad;
      const nx = (baseX - cx) / rad;
      const ny = (baseY - cy) / rad;
      const [gx, gy] = gradAt(nx, ny);
      const px = baseX + gx * refractPower;
      const py = baseY + gy * refractPower;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);

      // Extract caustic rim segments where depth gradient steepens sharply
      const slope = Math.hypot(gx, gy);
      if (slope > 1.35 && i > 0) {
        const pu = ((i - 1) / segs - 0.5) * 2.6;
        const pbx = cx + (pu * cr - v * sr) * rad;
        const pby = cy + (pu * sr + v * cr) * rad;
        const [pgx, pgy] = gradAt((pbx - cx) / rad, (pby - cy) / rad);
        redSegs.push(pbx + pgx * refractPower, pby + pgy * refractPower, px, py);
      }
    }
    g.strokeStyle = ink;
    g.lineWidth = inkLW;
    g.stroke();
  }

  // Orthogonal faint interference screen shifted by zAt for moiré depth clash
  const cross = 18 + Math.round(rc.complexity * 14);
  for (let li = 0; li < cross; li++) {
    const uPos = (li / (cross - 1) - 0.5) * 2.4;
    g.beginPath();
    for (let j = 0; j <= segs; j += 2) {
      const v = (j / segs - 0.5) * 2.2;
      const baseX = cx + (uPos * cr - v * sr) * rad;
      const baseY = cy + (uPos * sr + v * cr) * rad;
      const z = zAt((baseX - cx) / rad, (baseY - cy) / rad);
      const shift = (z - 0.4) * refractPower * 0.55;
      const px = baseX - sr * shift;
      const py = baseY + cr * shift;
      if (j === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokeStyle = li % 4 === 0 ? red : ink;
    g.lineWidth = Math.max(0.85, 1.0 * u);
    g.stroke();
  }

  flushSegments(g, redSegs, red, redLW);
}, 'refract');


export const DEPTH_EXTRA: Array<[string, string, string, Fn]> = [
  ['dp_anaglyph_shift', 'Parallax Twins', 'Red and ink stereo parallax lattice displaced from one live depth map.', anaglyphShift],
  ['dp_dof_dots', 'Focus Field', 'Shallow depth-of-field plane snapping sharp crosshairs while other depths bloom to rings.', dofDots],
  ['dp_shadow_cast', 'Ray Shadow', 'Height-field shadows ray-marched under an orbiting directional light.', shadowCast],
  ['dp_displacement_grid', 'Relief Warp', 'Perspective-warped wire grid bowed over moving sculptural depth peaks.', displacementGrid],
  ['dp_ambient_stipple', 'Crevice Grain', 'Ambient-occlusion stipple packed into concave valleys with red specular crests.', ambientStipple],
  ['dp_refract_lens', 'Refract Depth', 'Moiré line screens bent through a depth-map gradient with red caustic rims.', refractLens],
];
