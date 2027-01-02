import { Env, Fn, G, Pt, TAU, batched, hatch, mix, path, stroke, style } from './textureShared';

import { hash2, specAt } from './types';
import { resolveTextureDrive } from './textureAudio';

const facets = style(({ g, w, h, u, t, rc, seed, kick, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'facets');
  const size = Math.min(w, h) / (3 + Math.round(rc.complexity * 3));
  const cols = Math.ceil(w / size), rows = Math.ceil(h / size);
  const vert = (i: number, j: number): Pt => {
    const edge = i <= 0 || j <= 0 || i >= cols || j >= rows ? 0 : size * (0.24 + drive.deform * 0.3);
    const a = hash2(i, j, seed) * TAU + t * (0.6 + hash2(j, i, seed)) + drive.orient * Math.PI / 3;
    return [(i * w) / cols + Math.cos(a) * edge, (j * h) / rows + Math.sin(a) * edge];
  };
  const front = (1 - kick) * Math.hypot(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const [a, b, c, d] = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)];
      const tris = (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      tris.forEach((tri, k) => {
        const id = (j * cols + i) * 2 + k;
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const wave = Math.exp(-(((Math.hypot(cx - w / 2, cy - h / 2) - front) / (size * 0.8)) ** 2)) * kick;
        const level = specAt(rc.frame, hash2(id, 3, seed) * 0.8);
        const angle = Math.floor(hash2(id, 1, seed) * 6) * (Math.PI / 6) + wave * Math.PI * 0.5 + drive.orient * 0.5;
        const gap = u * (8 + 16 * hash2(id, 2, seed)) * (1.15 - level * 0.55 - drive.detail * 0.18);
        g.beginPath();
        hatch(g, tri, angle, gap, t * u * 30);
        if (level > 0.45 || hash2(id, 5, seed) > 0.78) hatch(g, tri, angle + Math.PI / 2, gap * 1.6);
        stroke(g, hash2(id, 4, seed) > 0.86 || wave > 0.4 ? red : ink, gap * (0.22 + level * 0.3));
        g.beginPath();
        path(g, tri);
        stroke(g, bg, u * 9);
        stroke(g, ink, u * 1.6);
      });
    }
});

// ---------- 343 Grain Spheres ----------
const spheres = style(({ g, w, h, u, t, rc, seed, kick, snare, ink, red, bg, cache }) => {
  const drive = resolveTextureDrive(rc, 'spheres');
  const balls = cache(`${w}x${h}`, () => {
    // Greedy circle packing, largest first
    const out: number[][] = [];
    const short = Math.min(w, h);
    for (let i = 0; i < 1800 && out.length < 26; i++) {
      const x = hash2(i, 1, seed) * w, y = hash2(i, 2, seed) * h;
      let r = short * (i < 40 ? 0.28 : i < 500 ? 0.17 : 0.09);
      for (const [ox, oy, or] of out) r = Math.min(r, Math.hypot(x - ox, y - oy) - or - short * 0.012);
      if (r > short * 0.04) out.push([x, y, r]);
    }
    return out;
  });
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.beginPath();
  hatch(g, [[0, 0], [w, 0], [w, h], [0, h]], -0.6, u * 14, t * u * 40);
  stroke(g, ink, u * 1.1);
  balls.forEach(([x, y, r0], n) => {
    const r = r0 * (1 + (n % 3 === 0 ? kick * 0.07 : 0) + rc.frame.subEnergy * 0.03 + drive.deform * 0.06);
    g.beginPath();
    g.arc(x, y, r + u * 8, 0, TAU);
    g.fillStyle = bg;
    g.fill();
    const az = t * (n % 2 ? 1.3 : -1) + n + drive.orient * TAU;
    const lx = Math.cos(az) * 0.7, ly = Math.sin(az) * 0.7, lz = 0.55;
    const count = Math.min(5200, Math.round((r * r) / (u * u * 9)));
    const dot = u * 3.4;
    g.beginPath();
    for (let i = 0; i < count; i++) {
      const q = Math.sqrt(hash2(i, n, 7)), a = hash2(n, i, 11) * TAU;
      const px = Math.cos(a) * q, py = Math.sin(a) * q;
      const light = Math.max(0, px * lx + py * ly + Math.sqrt(1 - q * q) * lz);
      if (hash2(i, n, 13) > light * light * 1.3 + 0.03) continue;
      const s = dot * (0.7 + light + drive.detail * 0.3);
      g.rect(x + px * r - s / 2, y + py * r - s / 2, s, s);
    }
    g.fillStyle = n % 4 === 1 ? red : ink;
    g.fill();
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    stroke(g, ink, u * 1.6);
    // Latitude bands flash on the snare
    if (snare > 0.15 && n % 2 === 0) {
      g.beginPath();
      for (let k = -2; k <= 2; k++) {
        const ry = (k / 3) * r, half = Math.sqrt(r * r - ry * ry);
        g.moveTo(x - half, y + ry);
        g.quadraticCurveTo(x, y + ry + r * 0.22, x + half, y + ry);
      }
      stroke(g, n % 4 === 1 ? ink : red, u * 5 * snare);
    }
  });
});

// ---------- 344 Segment Dial ----------
const dial = style(({ g, w, h, u, t, rc, seed, beats, hat, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'dial');
  const cx = w / 2, cy = h / 2, max = Math.hypot(w, h) / 2;
  const band = Math.min(w, h) / (13 + Math.round(rc.complexity * 5));
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let k = 1; k * band < max; k++) {
    const r0 = k * band + u * 4, r1 = (k + 1) * band - u * 4;
    const n = 4 + Math.floor(hash2(k, 1, seed) * 4) + Math.floor(k / 2);
    const turn = (k % 2 ? 1 : -1) * ((beats * TAU) / (n * 4) + t * 0.15 + drive.orient * 0.32);
    const level = specAt(rc.frame, (k % 20) / 24);
    for (let i = 0; i < n; i++) {
      const id = k * 61 + i;
      const a0 = (i / n) * TAU + turn, a1 = ((i + 1) / n) * TAU + turn - (u * 9) / r1;
      const kind = Math.floor(hash2(id, 2, seed) * 5);
      const color = hash2(id, 3 + Math.floor(beats), seed) > 0.9 ? red : ink;
      g.beginPath();
      if (kind === 0) {
        // Radial ticks
        const step = (u * (9 - level * 4)) / r1;
        for (let a = a0; a < a1; a += step) {
          g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
          g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        }
        stroke(g, color, u * 2.4);
      } else if (kind === 1) {
        // Concentric hairlines
        for (let r = r0 + u * 2; r < r1; r += u * (11 - level * 5)) {
          g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
          g.arc(cx, cy, r, a0, a1);
        }
        stroke(g, color, u * 2.6);
      } else if (kind === 2) {
        // Dot courses
        for (let r = r0 + u * 6, row = 0; r < r1; r += u * 13, row++)
          for (let a = a0 + (row % 2) * ((u * 6) / r); a < a1; a += (u * 13) / r) {
            const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, d = u * (2.4 + level * 2.5 + hat);
            g.moveTo(x + d, y);
            g.arc(x, y, d, 0, TAU);
          }
        g.fillStyle = color;
        g.fill();
      } else if (kind === 3) {
        // Solid sector, cut by a zigzag
        g.arc(cx, cy, r1, a0, a1);
        g.arc(cx, cy, r0, a1, a0, true);
        g.fillStyle = color;
        g.fill();
        g.beginPath();
        const step = (u * 22) / r1;
        for (let a = a0, j = 0; a < a1; a += step, j++) {
          const r = j % 2 ? r0 + (r1 - r0) * 0.25 : r1 - (r1 - r0) * 0.25;
          g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        stroke(g, bg, u * 4);
      } else {
        g.arc(cx, cy, r1, a0, a1);
        g.arc(cx, cy, r0, a1, a0, true);
        g.closePath();
        stroke(g, color, u * 1.8);
      }
    }
  }
});

// ---------- 345 Pursuit Tiles ----------
const pursuit = style(({ g, w, h, u, t, rc, seed, kick, beats, ink, red, bg }) => {
  const drive = resolveTextureDrive(rc, 'pursuit');
  const size = Math.min(w, h) / (3 + Math.round(rc.complexity * 3));
  const cols = Math.ceil(w / size), rows = Math.ceil(h / size);
  const ox = (w - cols * size) / 2, oy = (h - rows * size) / 2;
  const lines: Pt[][] = [], accents: Pt[][] = [], cores: Pt[][] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x = ox + i * size, y = oy + j * size;
      const sq: Pt[] = [[x, y], [x + size, y], [x + size, y + size], [x, y + size]];
      const split = hash2(i, j, seed) > 0.55;
      const shapes = !split ? [sq] : hash2(j, i, seed) > 0.5 ? [[sq[0], sq[1], sq[2]], [sq[0], sq[2], sq[3]]] : [[sq[0], sq[1], sq[3]], [sq[1], sq[2], sq[3]]];
      shapes.forEach((shape, s) => {
        let pts = (i + j + s) % 2 ? shape : [...shape].reverse();
        const level = specAt(rc.frame, ((i + j * 2) % 9) / 11);
        const k = 0.07 + 0.035 * Math.sin(t * 2 + (i - j) * 0.6 + drive.orient) + level * 0.07 + kick * 0.02 + drive.deform * 0.05;
        const hot = (i + j + Math.floor(beats + drive.pulse * 2)) % 7 === 0 && s === 0;
        const depth = Math.round(16 + rc.complexity * 10);
        for (let n = 0; n < depth; n++) {
          (hot && n % 3 === 0 ? accents : lines).push(pts);
          pts = pts.map((p, v) => mix(p, pts[(v + 1) % pts.length], k));
        }
        cores.push(pts);
      });
    }
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  batched(g, lines, (p) => path(g, p), ink, u * 1.7, 8);
  batched(g, accents, (p) => path(g, p), red, u * 3.2, 8);
  g.beginPath();
  cores.forEach((p) => path(g, p));
  g.fillStyle = red;
  g.fill();
});

// ---------- 346 Stripe Ledger ----------
const ledger = style(({ g, w, h, u, t, rc, seed, snare, ink, red, bg, cache }) => {
  const drive = resolveTextureDrive(rc, 'ledger');
  const era = Math.floor(rc.beat.bar / 2);
  const blocks = cache(`${w}x${h}:${era}`, () => {
    let out = [[0, 0, w, h]];
    for (let n = 0; n < 34; n++) {
      // Always cut the largest block, across its longer side
      out.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
      const [x, y, bw, bh] = out.shift()!;
      const k = 0.3 + Math.round(hash2(n, era, seed) * 4) * 0.1;
      if (bw > bh) out.push([x, y, bw * k, bh], [x + bw * k, y, bw * (1 - k), bh]);
      else out.push([x, y, bw, bh * k], [x, y + bh * k, bw, bh * (1 - k)]);
    }
    return out;
  });
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  blocks.forEach(([x, y, bw, bh], n) => {
    const level = specAt(rc.frame, (n % 17) / 20);
    const kind = Math.floor(hash2(n, era + 3, seed) * 6);
    const flip = snare > 0.25 && hash2(n, rc.beat.bar * rc.beat.beatsPerBar + rc.beat.beatInBar, seed) > 0.8;
    const color = flip ? bg : hash2(n, 9, seed) > 0.82 ? red : ink;
    const gap = u * (12 + 14 * hash2(n, 4, seed)) * (1 - drive.detail * 0.16);
    const slide = (t * (40 + 80 * hash2(n, 5, seed)) + drive.orient * 24 + drive.pulse * 12) * u * (n % 2 ? 1 : -1);
    const rect: Pt[] = [[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]];
    g.save();
    g.beginPath();
    path(g, rect);
    g.clip();
    if (flip) {
      g.fillStyle = red;
      g.fill();
    }
    g.beginPath();
    if (kind < 3) {
      hatch(g, rect, [0, Math.PI / 2, Math.PI / 4][kind], gap, slide);
      stroke(g, color, gap * (0.18 + level * 0.6));
    } else if (kind === 3) {
      // Wavy rules
      for (let yy = y - gap; yy < y + bh + gap; yy += gap)
        for (let xx = x, first = true; xx <= x + bw + gap; xx += gap * 0.5, first = false)
          g[first ? 'moveTo' : 'lineTo'](xx, yy + Math.sin((xx + slide) / (gap * 1.4)) * gap * (0.3 + level * 0.7));
      stroke(g, color, gap * 0.28);
    } else if (kind === 4) {
      // Chevrons
      for (let yy = y - gap * 3; yy < y + bh + gap * 3; yy += gap * 1.3)
        for (let xx = x - gap, j = 0; xx <= x + bw + gap * 2; xx += gap * 1.5, j++)
          g[j ? 'lineTo' : 'moveTo'](xx, yy + (j % 2) * gap * (1 + level));
      stroke(g, color, gap * 0.3);
    } else {
      // Staggered dots
      for (let yy = y + gap / 2, row = 0; yy < y + bh; yy += gap, row++)
        for (let xx = x + ((row % 2) * gap) / 2; xx < x + bw + gap; xx += gap) {
          const d = gap * (0.14 + 0.3 * level + 0.1 * Math.sin((xx + yy) / (gap * 4) - t * 5));
          g.moveTo(xx + d, yy);
          g.arc(xx, yy, Math.max(u, d), 0, TAU);
        }
      g.fillStyle = color;
      g.fill();
    }
    g.restore();
    g.beginPath();
    path(g, rect);
    stroke(g, bg, u * 14);
    stroke(g, ink, u * 1.4);
  });
});

// ---------- 347 Fan Scales ----------

export const TEXTURE_BASE: [string, string, string, Fn][] = [
  ['tx_facets', 'Hatch Facets', 'A folded mesh ruled with hatching that turns as each kick passes.', facets],
  ['tx_spheres', 'Grain Spheres', 'Stippled globes under orbiting light, banded by the snare.', spheres],
  ['tx_dial', 'Segment Dial', 'Rings of ticked, dotted and zigzag sectors stepping with the beat.', dial],
  ['tx_pursuit', 'Pursuit Tiles', 'Nested rotating polygons that wind tighter with the spectrum.', pursuit],
  ['tx_ledger', 'Stripe Ledger', 'A patchwork of ruled, waved and dotted blocks, recut every two bars.', ledger],
];
