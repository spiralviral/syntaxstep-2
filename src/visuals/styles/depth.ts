import { StyleRenderCtx, hash2, specAt } from './types';

// Ten procedural depth-map styles. Pure ground, ink, and red only (works in both polarities).
// Everything renders as crisp vectors in frame units for sharp 1080p/2K/4K output.
// All state advances using rc.dtScale so 30 fps and 60 fps exports match.

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;
type Pt = [number, number];
type Fn = (rc: StyleRenderCtx) => void;

interface Ripple {
  x: number;
  y: number;
  r: number;
  amp: number;
  speed: number;
  decay: number;
}

interface DepthState {
  seed: number;
  kick: number;
  snare: number;
  hat: number;
  ripples: Ripple[];
  focusZ: number;
  lightAngle: number;
  morph: number;
  lastBar: number;
  shapeA: number;
  shapeB: number;
  shapeT: number;
  tearShift: number;
}

interface Env {
  g: G;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rad: number;
  u: number;
  t: number;
  rc: StyleRenderCtx;
  st: DepthState;
  beats: number;
  ink: string;
  red: string;
  bg: string;
  zAt: (nx: number, ny: number) => number;
  normalAt: (nx: number, ny: number) => [number, number, number];
  gradAt: (nx: number, ny: number) => [number, number];
  laplacianAt: (nx: number, ny: number) => number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
};

// Four bold sculptural depth primitives in aspect-normalized coordinates (~ -1..1)
function depthPrimitive(kind: number, x: number, y: number, t: number, seed: number): number {
  const r = Math.hypot(x, y);
  const a = Math.atan2(y, x);
  const s = seed * 0.17;
  switch (kind % 4) {
    case 0: {
      // Sculpted domes + orbiting satellite globe
      const d1 = Math.max(0, 1 - (x * x + y * y) / 0.62);
      const ox = Math.cos(t * 0.55 + s) * 0.56;
      const oy = Math.sin(t * 0.42 + s * 1.3) * 0.44;
      const d2 = Math.max(0, 1 - ((x - ox) * (x - ox) + (y - oy) * (y - oy)) / 0.24);
      const ox2 = Math.cos(-t * 0.4 + s + 2.4) * 0.62;
      const oy2 = Math.sin(-t * 0.5 + s + 1.1) * 0.36;
      const d3 = Math.max(0, 1 - ((x - ox2) * (x - ox2) + (y - oy2) * (y - oy2)) / 0.18);
      return Math.min(1, Math.sqrt(d1) * 0.85 + Math.sqrt(d2) * 0.62 + Math.sqrt(d3) * 0.5);
    }
    case 1: {
      // Sculpted torus crater + central spire
      const ringR = 0.54 + Math.sin(t * 0.35 + s) * 0.08;
      const dr = (r - ringR) / 0.28;
      const torus = Math.max(0, 1 - dr * dr);
      const spire = Math.max(0, 1 - r / 0.24);
      const lob = 0.12 * Math.sin(a * 4 + t * 0.5);
      return clamp01(torus * 0.92 + spire * spire * 0.65 + lob * torus);
    }
    case 2: {
      // Stepped architectural monolith / rotated pyramid ridges
      const ca = Math.cos(t * 0.22 + s * 0.5);
      const sa = Math.sin(t * 0.22 + s * 0.5);
      const rx = x * ca - y * sa;
      const ry = x * sa + y * ca;
      const oct = Math.max(Math.abs(rx), Math.abs(ry), (Math.abs(rx) + Math.abs(ry)) * 0.72);
      const pyr = Math.max(0, 1 - oct * 0.88);
      const terrace = Math.floor(pyr * 6) / 6;
      const smooth = pyr * 0.65 + terrace * 0.35;
      const bar = Math.max(0, 1 - Math.abs(ry - Math.sin(t * 0.4) * 0.32) / 0.16) * 0.35;
      return clamp01(smooth + bar * (1 - oct * 0.5));
    }
    default: {
      // Crossed wave saddle & interference peaks
      const w1 = Math.sin(x * 4.2 + t * 0.85 + s) * Math.cos(y * 3.8 - t * 0.6);
      const w2 = Math.cos((x * 0.7 + y * 0.7) * 5.0 - t * 0.7);
      const env = Math.max(0, 1 - r * r * 0.34);
      return clamp01((0.52 + 0.34 * w1 + 0.2 * w2) * env + 0.08 * Math.max(0, 1 - r));
    }
  }
}

const makeStyle = (draw: (e: Env) => void): Fn => (rc) => {
  const st = rc.memory<DepthState>(() => ({
    seed: rc.seedOffset,
    kick: 0,
    snare: 0,
    hat: 0,
    ripples: [],
    focusZ: 0.55,
    lightAngle: -0.7,
    morph: 0,
    lastBar: rc.beat.bar,
    shapeA: Math.floor(Math.abs(rc.seedOffset) * 7) % 4,
    shapeB: (Math.floor(Math.abs(rc.seedOffset) * 7) + 1) % 4,
    shapeT: 0,
    tearShift: 0,
  }));

  const { ctx: g, w, h, beat, frame, dtScale } = rc;
  const isHit = beat.kick || beat.newBeat;
  st.kick = isHit ? 1 : st.kick * Math.pow(0.89, dtScale);
  st.snare = beat.snare ? 1 : st.snare * Math.pow(0.85, dtScale);
  st.hat = beat.hat ? 1 : st.hat * Math.pow(0.79, dtScale);

  // Morph primitive every 2 bars smoothly
  if (beat.bar !== st.lastBar) {
    st.lastBar = beat.bar;
    if (beat.bar % 2 === 0) {
      st.shapeA = st.shapeB;
      st.shapeB = (st.shapeB + 1 + (beat.bar % 2)) % 4;
      st.shapeT = 0;
    }
  }
  st.shapeT = Math.min(1, st.shapeT + 0.018 * dtScale);

  // Spawn depth shockwave ripples on kick/snare
  if (beat.kick) {
    st.ripples.push({
      x: (hash2(beat.bar, beat.beatInBar, st.seed) - 0.5) * 0.45,
      y: (hash2(beat.beatInBar, beat.bar, st.seed + 3) - 0.5) * 0.35,
      r: 0.02,
      amp: 0.38 + frame.subEnergy * 0.28,
      speed: 0.032,
      decay: 0.945,
    });
  } else if (beat.snare) {
    st.ripples.push({
      x: (hash2(beat.beatInBar, st.seed, beat.bar + 7) - 0.5) * 0.9,
      y: (hash2(st.seed, beat.bar, beat.beatInBar + 5) - 0.5) * 0.7,
      r: 0.02,
      amp: 0.28 + frame.midEnergy * 0.2,
      speed: 0.042,
      decay: 0.92,
    });
  }
  if (st.ripples.length > 5) st.ripples.splice(0, st.ripples.length - 5);

  for (let i = st.ripples.length - 1; i >= 0; i--) {
    const rp = st.ripples[i];
    rp.r += rp.speed * dtScale;
    rp.amp *= Math.pow(rp.decay, dtScale);
    if (rp.amp < 0.015 || rp.r > 2.4) st.ripples.splice(i, 1);
  }

  // Advance light, focus plane, and snare tear smoothly with dtScale
  const spinSpeed = rc.reducedMotion ? 0 : 0.01 + frame.midEnergy * 0.012;
  st.lightAngle += spinSpeed * dtScale;
  const targetFocus = 0.2 + 0.65 * (0.5 + 0.5 * Math.sin(rc.phase * 0.6 + st.seed));
  st.focusZ += (targetFocus - st.focusZ) * (1 - Math.pow(0.92, dtScale));
  if (beat.snare) st.tearShift = 1;
  else st.tearShift *= Math.pow(0.84, dtScale);

  const blend = smoothstep(0, 1, st.shapeT);
  const subBoost = 0.16 * frame.subEnergy + 0.22 * st.kick;
  const t = rc.phase;
  const seed = st.seed;
  const ripples = st.ripples;

  const zAt = (nx: number, ny: number): number => {
    const a = depthPrimitive(st.shapeA, nx, ny, t, seed);
    const b = depthPrimitive(st.shapeB, nx, ny, t, seed + 1.1);
    let z = a + (b - a) * blend;
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      const d = Math.hypot(nx - rp.x, ny - rp.y);
      const band = (d - rp.r) / 0.12;
      z += Math.exp(-band * band) * Math.cos(band * 2.2) * rp.amp;
    }
    const r = Math.hypot(nx, ny);
    z += subBoost * Math.max(0, 1 - r * 0.85) * 0.45;
    return clamp01(z);
  };

  const eps = 0.025;
  const gradAt = (nx: number, ny: number): [number, number] => [
    (zAt(nx + eps, ny) - zAt(nx - eps, ny)) / (2 * eps),
    (zAt(nx, ny + eps) - zAt(nx, ny - eps)) / (2 * eps),
  ];

  const normalAt = (nx: number, ny: number): [number, number, number] => {
    const [gx, gy] = gradAt(nx, ny);
    const inv = 1 / Math.hypot(gx * 0.9, gy * 0.9, 1);
    return [-gx * 0.9 * inv, -gy * 0.9 * inv, inv];
  };

  const laplacianAt = (nx: number, ny: number): number => {
    const c = zAt(nx, ny);
    const n = zAt(nx + eps, ny) + zAt(nx - eps, ny) + zAt(nx, ny + eps) + zAt(nx, ny - eps);
    return n * 0.25 - c;
  };

  const step = Math.min(1, beat.phase * 4);
  const rad = Math.min(w, h) * 0.5;
  g.save();
  g.translate(rc.mx, rc.my);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  draw({
    g,
    w,
    h,
    cx: w * 0.5,
    cy: h * 0.5,
    rad,
    u: Math.min(w, h) / 1000,
    t,
    rc,
    st,
    beats: beat.bar * beat.beatsPerBar + beat.beatInBar + step * step * (3 - 2 * step),
    ink: rc.pal.fgHigh,
    red: rc.pal.accent,
    bg: rc.pal.bg,
    zAt,
    normalAt,
    gradAt,
    laplacianAt,
  });
  g.restore();
};

const flushSegments = (g: G, segs: number[], color: string, lw: number) => {
  if (!segs.length) return;
  g.strokeStyle = color;
  g.lineWidth = lw;
  const chunk = 200; // 50 segments per path keeps 4K canvas fast
  for (let i = 0; i < segs.length; i += chunk) {
    g.beginPath();
    const end = Math.min(segs.length, i + chunk);
    for (let j = i; j < end; j += 4) {
      g.moveTo(segs[j], segs[j + 1]);
      g.lineTo(segs[j + 2], segs[j + 3]);
    }
    g.stroke();
  }
};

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
});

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
});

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
});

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
});

// ---------- 356 Parallax Twins ----------
// Stereo red-and-ink horizontal parallax displacement from one crisp depth map.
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
});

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
});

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
});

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
});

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
});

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
});

export const DEPTH: Array<[string, string, string, Fn]> = [
  ['dp_contour_relief', 'Contour Relief', 'Topographic depth contours cut from a moving relief field with kick shockwaves.', contourRelief],
  ['dp_normal_hatch', 'Normal Hatch', 'Engraving hatch angle and weight steered directly by depth-map surface normals.', normalHatch],
  ['dp_z_slices', 'Z-Slice Strata', 'Hidden-line scanline slices stacked over a live height field and torn on the snare.', zSlices],
  ['dp_voxel_towers', 'Depth Columns', 'Oblique architectural plinths rising out of the depth map with red high crests.', voxelTowers],
  ['dp_anaglyph_shift', 'Parallax Twins', 'Red and ink stereo parallax lattice displaced from one live depth map.', anaglyphShift],
  ['dp_dof_dots', 'Focus Field', 'Shallow depth-of-field plane snapping sharp crosshairs while other depths bloom to rings.', dofDots],
  ['dp_shadow_cast', 'Ray Shadow', 'Height-field shadows ray-marched under an orbiting directional light.', shadowCast],
  ['dp_displacement_grid', 'Relief Warp', 'Perspective-warped wire grid bowed over moving sculptural depth peaks.', displacementGrid],
  ['dp_ambient_stipple', 'Crevice Grain', 'Ambient-occlusion stipple packed into concave valleys with red specular crests.', ambientStipple],
  ['dp_refract_lens', 'Refract Depth', 'Moiré line screens bent through a depth-map gradient with red caustic rims.', refractLens],
];
