import { Env, Fn, G, Pt, TAU, batched, hatch, mix, path, stroke, style } from './textureShared';

import { hash2, specAt } from './types';
import { resolveTextureDrive } from './textureAudio';

const scales = style(({ g, w, h, u, t, rc, seed, kick, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'scales');
  const R = Math.min(w, h) / (7 + Math.round(rc.complexity * 3)) * (1 - drive.detail * 0.08);
  const front = (1 - Math.min(1, kick + drive.pulse * 0.35)) * h * 1.2;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let j = 0; j * R * 0.5 < h + R; j++)
    for (let i = -1; i * R * 2 < w + R; i++) {
      const x = (i + (j % 2) / 2) * R * 2, y = j * R * 0.5;
      const id = j * 97 + i;
      const swell = Math.sin(x / (R * 3) + y / (R * 2.2) - t * 3 + drive.orient * 2) * (1 + drive.deform * 0.55);
      const level = specAt(rc.frame, (j % 16) / 20);
      const hit = Math.abs(h - y - front) < R && kick > 0.1;
      g.beginPath();
      g.arc(x, y, R, 0, TAU);
      g.fillStyle = bg;
      g.fill();
      g.beginPath();
      if (hash2(id, 1, seed) > 0.8) {
        // A ribbed scale among the ringed ones
        for (let k = 0; k <= 22; k++) {
          const a = Math.PI + (k / 22) * Math.PI + swell * 0.07;
          g.moveTo(x + Math.cos(a) * R * 0.25, y + Math.sin(a) * R * 0.25);
          g.lineTo(x + Math.cos(a) * R * 0.94, y + Math.sin(a) * R * 0.94);
        }
        g.moveTo(x + R * 0.96, y);
        g.arc(x, y, R * 0.96, 0, Math.PI, true);
        stroke(g, hit ? red : ink, u * (2 + level * 2));
      } else {
        const rings = 5 + Math.floor(hash2(id, 2, seed) * 3);
        for (let k = 0; k < rings; k++) {
          const r = R * ((k + 0.5 + swell * 0.35) / rings) * 0.97;
          if (r <= 0) continue;
          g.moveTo(x + r, y);
          g.arc(x, y, r, 0, Math.PI, true);
        }
        stroke(g, hit ? red : ink, (R / rings) * (0.2 + level * 0.45));
      }
      if (hash2(id, 3, seed) > 0.84) {
        g.beginPath();
        g.arc(x, y, R * (0.16 + level * 0.12), 0, Math.PI, true);
        g.fillStyle = red;
        g.fill();
      }
    }
});

// ---------- 348 Quasi Quilt (Penrose rhombs) ----------
const quilt = style(({ g, w, h, u, t, rc, kick, beats, ink, red, bg, cache }) => {
  const drive = resolveTextureDrive(rc, 'quilt');
  const levels = rc.complexity > 0.7 ? 6 : 5;
  const R = Math.hypot(w, h) * 0.68;
  const tris = cache(`${w}x${h}:${levels}`, () => {
    const PHI = (1 + Math.sqrt(5)) / 2;
    let out: [number, Pt, Pt, Pt][] = [];
    for (let i = 0; i < 10; i++) {
      let b: Pt = [Math.cos(((2 * i - 1) * Math.PI) / 10) * R, Math.sin(((2 * i - 1) * Math.PI) / 10) * R];
      let c: Pt = [Math.cos(((2 * i + 1) * Math.PI) / 10) * R, Math.sin(((2 * i + 1) * Math.PI) / 10) * R];
      if (i % 2 === 0) [b, c] = [c, b];
      out.push([0, [0, 0], b, c]);
    }
    for (let l = 0; l < levels; l++) {
      const next: typeof out = [];
      for (const [kind, a, b, c] of out) {
        if (kind === 0) {
          const p = mix(a, b, 1 / PHI);
          next.push([0, c, p, b], [1, p, c, a]);
        } else {
          const q = mix(b, a, 1 / PHI), r = mix(b, c, 1 / PHI);
          next.push([1, r, c, a], [1, q, r, b], [0, r, q, a]);
        }
      }
      out = next;
    }
    return out;
  });
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.translate(w / 2, h / 2);
  g.rotate(t * 0.04 + drive.orient * 0.18);
  g.scale(1 + kick * 0.02 + drive.deform * 0.025, 1 + kick * 0.02 + drive.deform * 0.025);
  const ring = ((((beats / 4) + drive.pulse * 0.18) % 1) * R) / 1.2;
  const reach = Math.hypot(w, h) / 2 + R / 8;
  const plain: typeof tris = [], hot: typeof tris = [];
  for (const tri of tris) {
    const d = Math.hypot(tri[1][0], tri[1][1]);
    if (d > reach) continue;
    (Math.abs(d - ring) < R * 0.045 ? hot : plain).push(tri);
  }
  [plain, hot].forEach((set, s) => {
    for (const kind of [0, 1]) {
      const half = set.filter((tri) => tri[0] === kind);
      batched(g, half, ([, a, b, c]) => {
        const level = specAt(rc.frame, (Math.hypot(a[0], a[1]) / R) % 0.8);
        const n = (kind ? 4 : 6) + Math.round(level * 2);
        // Each half of a rhomb is ruled in a different direction
        const [o, p, q] = kind ? [c, a, b] : [b, a, c];
        for (let i = 1; i < n; i++) {
          const from = mix(o, p, i / n), to = mix(o, q, i / n);
          g.moveTo(from[0], from[1]);
          g.lineTo(to[0], to[1]);
        }
      }, s === 1 || kind === 1 ? red : ink, u * (kind ? 3.4 : 2));
    }
  });
  batched(g, [...plain, ...hot], ([, a, b, c]) => {
    g.moveTo(b[0], b[1]);
    g.lineTo(a[0], a[1]);
    g.lineTo(c[0], c[1]);
  }, ink, u * 3.4);
});

// ---------- 349 Spiral Mosaic ----------
const spiral = style(({ g, w, h, u, t, rc, seed, beats, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'spiral');
  const cx = w / 2, cy = h / 2;
  const n = 18 + Math.round(rc.complexity * 10);
  const q = 1 + (TAU / n) * 0.85; // ring ratio that keeps the cells near square
  const r0 = Math.min(w, h) * 0.085;
  const max = Math.hypot(w, h) / 2;
  const zoom = beats * 0.25 + t * 0.2 + drive.pulse * 0.22 + drive.deform * 0.12;
  const whole = Math.floor(zoom), part = zoom - whole;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let k = 0; r0 * q ** (k + part - 1) < max; k++) {
    const id = k - whole;
    const ra = r0 * q ** (k + part - 1), rb = r0 * q ** (k + part);
    const twist = (((id * Math.PI) / n) + drive.orient * 0.2) % TAU;
    const level = specAt(rc.frame, (((id % 14) + 14) % 14) / 18);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + twist, a1 = ((i + 1) / n) * TAU + twist;
      const P = (r: number, a: number): Pt => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      const quad: Pt[] = [P(ra, a0), P(rb, a0), P(rb, a1), P(ra, a1)];
      const kind = (((i + id * 3) % 4) + 4) % 4;
      const color = hash2(i, id, seed) > 0.88 - level * 0.15 ? red : ink;
      const lw = Math.max(u * 0.8, (rb - ra) * 0.035);
      g.beginPath();
      if (kind === 0) {
        for (let j = 1; j < 7; j++) {
          const r = ra + ((rb - ra) * j) / 7;
          g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
          g.arc(cx, cy, r, a0, a1);
        }
        stroke(g, color, lw * (1 + level * 2));
      } else if (kind === 1) {
        for (let j = 1; j < 8; j++) {
          const a = a0 + ((a1 - a0) * j) / 8;
          g.moveTo(cx + Math.cos(a) * ra, cy + Math.sin(a) * ra);
          g.lineTo(cx + Math.cos(a) * rb, cy + Math.sin(a) * rb);
        }
        stroke(g, color, lw * (1 + level * 2));
      } else if (kind === 2) {
        const m: Pt = P((ra + rb) / 2, (a0 + a1) / 2);
        for (const s of [0.86, 0.6, 0.34]) path(g, quad.map((p) => mix(m, p, s)));
        stroke(g, color, lw * 1.4);
        g.beginPath();
        path(g, quad.map((p) => mix(m, p, 0.1 + level * 0.18)));
        g.fillStyle = color;
        g.fill();
      } else {
        path(g, quad);
        g.fillStyle = color;
        g.fill();
        g.beginPath();
        hatch(g, quad, (a0 + a1) / 2 + Math.PI / 4, (rb - ra) * 0.16);
        stroke(g, bg, lw * 1.8);
      }
      g.beginPath();
      path(g, quad);
      stroke(g, ink, lw);
    }
  }
});

// ---------- 350 Slice Monolith ----------
const monolith = style(({ g, w, h, u, t, rc, seed, kick, snare, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'monolith');
  const short = Math.min(w, h);
  // Each shape returns where a horizontal line at y enters and leaves it
  const shapes: ((y: number) => [number, number] | null)[] = [];
  for (let i = 0; i < 9; i++) {
    const cx = w * (0.15 + 0.7 * hash2(i, 1, seed)) + Math.sin(t * (0.7 + i * 0.13) + i + drive.orient) * short * (0.05 + drive.deform * 0.08);
    const cy = h * ((i + 0.5) / 9) + Math.cos(t * (0.5 + i * 0.11) + i * 2) * short * 0.08;
    const r = short * (0.16 + 0.22 * hash2(i, 2, seed)) * (i === 0 ? 1.35 + kick * 0.08 : 1);
    const kind = i === 0 ? 0 : Math.floor(hash2(i, 3, seed) * 4);
    shapes.push((y) => {
      const d = y - cy;
      if (Math.abs(d) >= r) return null;
      const half =
        kind === 0 ? Math.sqrt(r * r - d * d) // disc
        : kind === 1 ? ((d + r) / 2) * 1.1 // triangle
        : kind === 2 ? r - Math.abs(d) // diamond
        : r * 0.7; // slab
      return [cx - half, cx + half];
    });
  }
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const gap = u * (15 - rc.complexity * 6) * (1 - drive.detail * 0.12);
  for (let y = gap / 2, row = 0; y < h; y += gap, row++) {
    const level = specAt(rc.frame, (1 - y / h) * 0.85);
    const tear = (hash2(row >> 2, Math.floor(t * 9), seed) - 0.5) * ((snare + drive.pulse * 0.5) * 90 * u) + Math.sin(y / (short * 0.09) + t * 4 + drive.orient) * (level + drive.deform * 0.25) * 34 * u;
    const thick = gap * (0.3 + level * 0.5);
    const spans = shapes.map((f) => f(y));
    const edges = [0, w, ...spans.flatMap((s) => s ?? [])].filter((x) => x >= 0 && x <= w).sort((a, b) => a - b);
    for (let i = 0; i + 1 < edges.length; i++) {
      const from = edges[i], to = edges[i + 1], mid = (from + to) / 2;
      const over = spans.map((s, n) => (s && mid > s[0] && mid < s[1] ? n : -1)).filter((n) => n >= 0);
      const left = from + tear, width = to - from;
      g.fillStyle = over[0] === 0 ? red : ink;
      if (over.length === 0) {
        // Ground: fine staggered dashes
        if (row % 2 === 0)
          for (let x = from + u * 14; x < to - u * 14; x += u * 36) g.fillRect(x + (row % 4) * u * 6, y - u * 0.8, u * (5 + level * 14), u * 1.6);
      } else if (over.length === 1) {
        const kind = over[0] % 3;
        if (kind === 0) g.fillRect(left, y - thick / 2, width, thick); // ruled
        else if (kind === 1)
          for (let x = left; x < left + width; x += u * 16) g.fillRect(x, y - gap / 2, u * (4 + level * 7), gap * 0.86); // columns
        else
          for (let x = left + (row % 2) * u * 9; x < left + width - u * 8; x += u * 18) g.fillRect(x, y - u * 4, u * 8, u * 8); // checks
      } else if (over.length === 2) {
        for (let x = left + ((row * 5) % 14) * u; x < left + width - u * 3; x += u * 14) g.fillRect(x, y - gap / 2, u * 3.5, gap); // diagonal grain
      } else {
        g.fillStyle = red;
        g.fillRect(left, y - gap / 2, width, gap * 0.82);
      }
    }
  }
});

// ---------- 351 Punch Plates ----------
const plates = style(({ g, w, h, u, t, rc, seed, kick, snare, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'plates');
  const size = Math.min(w, h) / (4 + Math.round(rc.complexity * 2));
  const cols = Math.ceil(w / size) + 1, rows = Math.ceil(h / size);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    const slide = (j % 2 ? 1 : -1) * (kick + drive.pulse * 0.25) * size * 0.16 - (j % 2) * size * 0.5;
    for (let i = 0; i < cols; i++) {
      const id = j * 53 + i;
      const x = i * size + slide, y = j * size;
      const solid = hash2(id, 1, seed) > 0.55;
      const hot = hash2(id, 2 + (snare > 0.3 ? rc.beat.beatInBar + 1 : 0), seed) > 0.84;
      const color = hot ? red : ink;
      const n = 5 + Math.floor(hash2(id, 3, seed) * 5);
      const kind = Math.floor(hash2(id, 4, seed) * 4);
      const cell = (size * 0.9) / n;
      const level = specAt(rc.frame, (id % 13) / 16);
      if (solid) {
        g.fillStyle = color;
        g.fillRect(x + size * 0.02, y + size * 0.02, size * 0.96, size * 0.96);
      }
      g.beginPath();
      for (let a = 0; a < n; a++)
        for (let b = 0; b < n; b++) {
          const px = x + size * 0.05 + (a + 0.5) * cell, py = y + size * 0.05 + (b + 0.5) * cell;
          const wave = 0.5 + 0.5 * Math.sin((px + py * 0.7) / (size * 0.5) - t * 5 + Math.hypot(px - w / 2, py - h / 2) / (size * 0.8) + drive.orient * 2);
          const r = cell * (0.1 + 0.3 * wave + level * 0.12 + drive.deform * 0.12);
          if (kind === 0) {
            g.moveTo(px + r, py);
            g.arc(px, py, r, 0, TAU);
          } else if (kind === 1) {
            const k = r * 0.34;
            g.rect(px - r, py - k, r * 2, k * 2);
            g.rect(px - k, py - r, k * 2, r - k);
            g.rect(px - k, py + k, k * 2, r - k);
          } else if (kind === 2) {
            path(g, [[px - r, py], [px, py - r], [px + r, py], [px, py + r]]);
          } else {
            const ang = wave * Math.PI + level * 2;
            const dx = Math.cos(ang) * cell * 0.42, dy = Math.sin(ang) * cell * 0.42;
            const nx = -dy * 0.28, ny = dx * 0.28;
            path(g, [[px - dx + nx, py - dy + ny], [px + dx + nx, py + dy + ny], [px + dx - nx, py + dy - ny], [px - dx - nx, py - dy - ny]]);
          }
        }
      g.fillStyle = solid ? bg : color;
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = u * 1.5;
      g.strokeRect(x + size * 0.02, y + size * 0.02, size * 0.96, size * 0.96);
    }
  }
});


export const TEXTURE_EXTRA: [string, string, string, Fn][] = [
  ['tx_scales', 'Fan Scales', 'Overlapping ringed and ribbed fans swelling in waves.', scales],
  ['tx_quilt', 'Quasi Quilt', 'Penrose rhombs ruled in two directions, swept by a red ring.', quilt],
  ['tx_spiral', 'Spiral Mosaic', 'Textured cells falling outward along a twisting polar grid.', spiral],
  ['tx_monolith', 'Slice Monolith', 'Overlapping solids cut into scanlines that tear on the snare.', monolith],
  ['tx_plates', 'Punch Plates', 'Perforated plates whose holes breathe with the bass.', plates],
];
