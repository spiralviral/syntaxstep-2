import { StyleRenderCtx, hash2 } from './types';
import { gpuAudioInputs } from './gpuAudio';
import { drawWaveCollapseRoutes, getWaveCollapseState } from './waveCollapse';
import { layer } from './material2';
import { drawMarkovMaze } from './markovMaze';
import { resolveArcProcessDrive, type ArcProcessDrive, type ArcProcessRole } from './arcAudio';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;
type Render = (rc: StyleRenderCtx) => void;
/** Returns a function that advances the piece by one unit */
type Sim = (w: number, h: number, g: G, rnd: () => number, c: string[], drive: () => ArcProcessDrive) => () => void;

/** Persistent growth whose branching rate follows spectral structure, not the beat grid. */
const arc = (make: Sim, role: ArcProcessRole, perBeat: number, start: number): Render => (rc) => {
  const m = rc.memory(() => ({ c: undefined as HTMLCanvasElement | undefined, step: null as null | (() => void), n: 0, due: 0, acc: 0, wasDrop: false, eventSeed: 0, drive: resolveArcProcessDrive(rc, role) }));
  const { g, fresh } = layer(m, rc.w, rc.h);
  if (fresh || !m.step) {
    g.fillStyle = rc.pal.bg;
    g.fillRect(0, 0, rc.w, rc.h);
    const seed = rc.seedOffset;
    const drive = () => m.drive;
    m.step = make(rc.w, rc.h, g, () => hash2(m.n++, seed, 17), [rc.pal.bg, rc.pal.fgHigh, rc.pal.accent], drive);
    for (let i = 0; i < start; i++) m.step();
  }
  m.drive = resolveArcProcessDrive(rc, role);
  if (rc.isPlaying && !rc.reducedMotion) {
    const force = m.drive;
    m.due += rc.dtScale * perBeat * (0.018 + force.advance * 0.052 + force.branch * 0.026 + force.event * 0.012);
    const release = m.due * (1 - Math.pow(0.94, rc.dtScale));
    m.due -= release;
    for (m.acc += release; m.acc >= 1; m.acc--) m.step();
  }
  rc.ctx.drawImage(m.c!, rc.mx, rc.my, rc.w, rc.h);
};

const dot = (g: G, x: number, y: number, r: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
const seg = (g: G, c: string, width: number, x: number, y: number, x2: number, y2: number) => {
  g.strokeStyle = c;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x2, y2);
  g.stroke();
};
const grid = (w: number, h: number, cells: number) => {
  const s = Math.sqrt((w * h) / cells);
  return { s, cols: Math.ceil(w / s), rows: Math.ceil(h / s) };
};

/** The loop never stops: when it gets too dense it is coarsened and the view pulls back */
const growth = arc((w, h, g, rnd, c, drive) => {
  let R = 10, coarsen = 1, t = 0, zoom = 3;
  let p = Array.from({ length: 50 }, (_, i) => [Math.cos((i / 50) * TAU) * 20, Math.sin((i / 50) * TAU) * 20]);
  let history: number[][][] = [];
  return () => {
    const force = drive();
    R = Math.max(6, (10 - force.morphology * 2.2) * coarsen);
    const bins = new Map<number, number[][]>();
    const key = (x: number, y: number) => Math.floor(x / R) * 65536 + Math.floor(y / R);
    for (const q of p) {
      const k = key(q[0], q[1]);
      (bins.get(k) ?? bins.set(k, []).get(k)!).push(q);
    }
    const next: number[][] = [];
    p.forEach((q, i) => {
      const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
      let x = q[0] + ((a[0] + b[0]) / 2 - q[0]) * 0.4, y = q[1] + ((a[1] + b[1]) / 2 - q[1]) * 0.4;
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const o of bins.get(key(q[0] + dx * R, q[1] + dy * R)) ?? []) {
            const d = Math.hypot(q[0] - o[0], q[1] - o[1]);
            if (d > 0 && d < R) {
              x += ((q[0] - o[0]) / d) * (R - d) * 0.09;
              y += ((q[1] - o[1]) / d) * (R - d) * 0.09;
            }
          }
      next.push([x, y]);
      if (Math.hypot(b[0] - q[0], b[1] - q[1]) > R * (0.34 + force.branch * 0.28) || rnd() < 0.002 + force.branch * 0.012) next.push([(x + b[0]) / 2, (y + b[1]) / 2]);
    });
    p = next;
    if (p.length > 2000) {
      p = p.filter((_, i) => i % 2 === 0);
      coarsen *= 1.45;
    }
    if (t++ % 12 === 0) history = [...history.slice(-13), p];
    let ex = 1, ey = 1;
    for (const [x, y] of p) { ex = Math.max(ex, Math.abs(x)); ey = Math.max(ey, Math.abs(y)); }
    zoom += (Math.min((w * 0.46) / ex, (h * 0.46) / ey, 4) - zoom) * 0.06;
    g.fillStyle = c[0];
    g.fillRect(0, 0, w, h);
    [...history, p].forEach((loop, j) => {
      g.strokeStyle = c[j === history.length ? 2 : 1];
      g.lineWidth = Math.min(w, h) * (j === history.length ? 0.004 : 0.0016);
      g.beginPath();
      for (const [x, y] of loop) g.lineTo(w / 2 + x * zoom, h / 2 + y * zoom);
      g.closePath();
      g.stroke();
    });
  };
}, 'growth', 9, 150);

/** Oldest veins wither, opening room for new ones */
const venation = arc((w, h, g, rnd, c, drive) => {
  const u = Math.min(w, h), d = u * 0.014;
  const spot = () => [rnd() * w, rnd() * h];
  let food = Array.from({ length: 450 }, spot);
  type Node = { x: number; y: number; px: number; py: number; age: number; width: number };
  const nodes: Node[] = [{ x: w / 2, y: h - 2, px: w / 2, py: h, age: 0, width: u * 0.016 }];
  return () => {
    const force = drive();
    const pull = new Map<number, number[]>();
    food = food.filter(([x, y]) => {
      let best = 0, bd = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const q = (nodes[i].x - x) ** 2 + (nodes[i].y - y) ** 2;
        if (q < bd) { bd = q; best = i; }
      }
      const len = Math.sqrt(bd);
      if (len < d * (1.15 + force.branch * 1.2)) return false;
      const v = pull.get(best) ?? [0, 0];
      pull.set(best, [v[0] + (x - nodes[best].x) / len, v[1] + (y - nodes[best].y) / len]);
      return true;
    });
    pull.forEach(([vx, vy], i) => {
      const n = nodes[i], a = Math.atan2(vy, vx) + (rnd() - 0.5) * 0.6;
      const width = Math.max(u * 0.0025, n.width * (0.975 - force.morphology * 0.018));
      const next = { x: n.x + Math.cos(a) * d, y: n.y + Math.sin(a) * d, px: n.x, py: n.y, age: n.age + 1, width };
      nodes.push(next);
      seg(g, c[1], width, n.x, n.y, next.x, next.y);
      seg(g, c[2], width * 0.4, n.x, n.y, next.x, next.y);
    });
    while (nodes.length > 1100) {
      const o = nodes.shift()!;
      seg(g, c[0], o.width + 2, o.px, o.py, o.x, o.y);
    }
    while (food.length < 350 + Math.round(force.advance * 300)) food.push(spot());
  };
}, 'venation', 3, 40);

const coral = arc((w, h, g, rnd, c, drive) => {
  const { s, cols, rows } = grid(w, h, 14000);
  const on = new Uint8Array(cols * rows), live: number[] = [];
  let count = 0;
  const put = (i: number) => {
    on[i] = 1;
    live.push(i);
    dot(g, ((i % cols) + 0.5) * s, (Math.floor(i / cols) + 0.5) * s, s * 0.75, c[Math.floor(count++ / 250) % 4 === 3 ? 2 : 1]);
  };
  for (let k = 0; k < 6; k++) put(Math.floor(rnd() * on.length));
  return () => {
    const force = drive();
    const attempts = 35 + Math.round(force.advance * 100);
    for (let k = 0; k < attempts; k++) {
      let x = Math.floor(rnd() * cols), y = Math.floor(rnd() * rows);
      for (let j = 0; j < 60; j++) {
        const i = y * cols + x;
        if (!on[i] && (on[i - 1] || on[i + 1] || on[i - cols] || on[i + cols])) { put(i); break; }
        const r = rnd();
        x = (x + (r < 0.25 ? 1 : r < 0.5 ? cols - 1 : 0)) % cols;
        y = (y + (r >= 0.75 ? 1 : r >= 0.5 ? rows - 1 : 0)) % rows;
      }
    }
    while (live.length > on.length * 0.15) {
      const i = live.shift()!;
      on[i] = 0;
      dot(g, ((i % cols) + 0.5) * s, (Math.floor(i / cols) + 0.5) * s, s * 0.95, c[0]);
    }
    if (rnd() < 0.004 + force.event * 0.055) put(Math.floor(rnd() * on.length));
  };
}, 'frost', 6, 120);

/** The tail of the labyrinth dies away as the head keeps carving */
const maze: Render = (rc) => drawMarkovMaze(rc);

const circuit: Render = (rc) => {
  const state = getWaveCollapseState(rc, { cells: 522, durationSeconds: 300 });
  drawWaveCollapseRoutes(rc, state, 1.2);
  const progress = state.solved / state.tiles.length;
  rc.ctx.fillStyle = rc.pal.accent;
  rc.ctx.fillRect(rc.mx, rc.my + rc.h - Math.max(2, 2 * rc.s), rc.w * progress, Math.max(2, 2 * rc.s));
};
/** Reaction-diffusion kept alive: each cycle wipes one patch and seeds another */
const reactionCanvas = arc((w, h, g, rnd, c, drive) => {
  const { s, cols, rows } = grid(w, h, 6000);
  const n = cols * rows;
  let A = new Float32Array(n).fill(1), B = new Float32Array(n), A2 = A.slice(), B2 = B.slice();
  const patch = (radius: number, a: number, b: number) => {
    const px = rnd() * cols, py = rnd() * rows;
    for (let i = 0; i < n; i++)
      if (Math.hypot((i % cols) - px, Math.floor(i / cols) - py) < radius) { A[i] = a; B[i] = b; }
  };
  for (let k = 0; k < 14; k++) patch(2.5, 0.5, 1);
  let t = 0;
  return () => {
    const force = drive();
    if (t % Math.max(24, 100 - Math.round(force.event * 55)) === 0) patch(rows * (0.09 + force.morphology * 0.12), 1, 0);
    if (t % Math.max(18, 52 - Math.round(force.branch * 24)) === 0) patch(2.5 + force.event * 2.5, 0.5, 1);
    for (let it = 0; it < 8; it++) {
      for (let y = 1; y < rows - 1; y++)
        for (let i = y * cols + 1; i < y * cols + cols - 1; i++) {
          const a = A[i], b = B[i], r = a * b * b;
          A2[i] = a + (A[i - 1] + A[i + 1] + A[i - cols] + A[i + cols] - 4 * a) * (0.17 + force.field * 0.08) - r + (0.032 + force.morphology * 0.009) * (1 - a);
          B2[i] = b + (B[i - 1] + B[i + 1] + B[i - cols] + B[i + cols] - 4 * b) * (0.08 + force.field * 0.05) + r - (0.094 + force.morphology * 0.012) * b;
        }
      [A, A2, B, B2] = [A2, A, B2, B];
    }
    if (t++ % 2 === 0) {
      g.fillStyle = c[0];
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < n; i++) if (B[i] > 0.15) dot(g, ((i % cols) + 0.5) * s, (Math.floor(i / cols) + 0.5) * s, s * Math.min(0.75, B[i] * 2.4), c[B[i] > 0.31 ? 2 : 1]);
    }
  };
}, 'reaction', 12, 220);
const reaction: Render = (rc) => {
  reactionCanvas(rc);
  const state = rc.memory(() => ({ c: undefined as HTMLCanvasElement | undefined, step: null as null | (() => void), n: 0, due: 0, acc: 0, wasDrop: false, eventSeed: 0 }));
  const dropEdge = rc.beat.isDrop && !state.wasDrop;
  state.wasDrop = rc.beat.isDrop;
  if (dropEdge) state.eventSeed += 1;
  rc.gpu?.({
    shader: 'reaction-diffusion',
    x: rc.mx, y: rc.my, width: rc.w, height: rc.h,
    time: rc.phase, ...gpuAudioInputs(rc), seed: rc.seedOffset,
    dtScale: rc.dtScale, eventSeed: state.eventSeed,
    kick: rc.beat.kick ? 1 : 0, snare: rc.beat.snare ? 1 : 0,
    drop: dropEdge ? 1 : 0, hat: rc.beat.hat ? 1 : 0,
    palette: { background: rc.pal.bg, foreground: rc.pal.fg, accent: rc.pal.accent },
  });
};


const substrate = arc((w, h, g, rnd, c, drive) => {
  const { s, cols, rows } = grid(w, h, 50000);
  const used = new Int16Array(cols * rows).fill(-999);
  const trail: number[][] = [];
  const cracks: number[][] = [];
  const spawn = () => {
    const o = trail[Math.floor(rnd() * trail.length)];
    if (o && rnd() < 0.9) cracks.push([o[0], o[1], o[2] + (rnd() < 0.5 ? 1 : -1) * (Math.PI / 2)]);
    else cracks.push([rnd() * cols, rnd() * rows, rnd() * TAU]);
  };
  for (let i = 0; i < 5; i++) spawn();
  return () => {
    const force = drive();
    for (let spawnCount = 0; spawnCount < Math.floor(force.branch * 3); spawnCount++) if (cracks.length < 40) spawn();
    for (let i = cracks.length - 1; i >= 0; i--) {
      const k = cracks[i];
      k[0] += Math.cos(k[2]);
      k[1] += Math.sin(k[2]);
      const x = Math.round(k[0]), y = Math.round(k[1]), j = y * cols + x;
      k[2] += (rnd() - 0.5) * force.field * 0.18;
      const deg = Math.round((k[2] * 180) / Math.PI);
      if (x < 0 || y < 0 || x >= cols || y >= rows || (used[j] > -999 && Math.abs(used[j] - deg) > 3)) {
        cracks.splice(i, 1);
        spawn();
        if (cracks.length < 40) spawn();
        continue;
      }
      used[j] = deg;
      const shade = rnd() * s * (4 + force.morphology * 10);
      trail.push([k[0], k[1], k[2], shade]);
      g.globalAlpha = 0.14;
      seg(g, c[2], s, x * s, y * s, x * s - Math.sin(k[2]) * shade, y * s + Math.cos(k[2]) * shade);
      g.globalAlpha = 1;
      dot(g, x * s, y * s, s * 0.6, c[1]);
    }
    while (trail.length > cols * rows * 0.14) {
      const [fx, fy, a, shade] = trail.shift()!;
      const x = Math.round(fx), y = Math.round(fy);
      used[y * cols + x] = -999;
      seg(g, c[0], s * 1.8, x * s, y * s, x * s - Math.sin(a) * shade, y * s + Math.cos(a) * shade);
    }
  };
}, 'fracture', 14, 250);

const ringPacking = arc((w, h, g, rnd, c, drive) => {
  const u = Math.min(w, h), circles: number[][] = [];
  let made = 0;
  return () => {
    const force = drive();
    for (let k = 0; k < 35 + Math.round(force.advance * 90); k++) {
      const x = rnd() * w, y = rnd() * h;
      let r = Math.min(u * (0.1 + force.morphology * 0.1), x, y, w - x, h - y);
      for (const [cx, cy, cr] of circles) r = Math.min(r, Math.hypot(x - cx, y - cy) - cr);
      if (r < u * 0.012) continue;
      circles.push([x, y, r]);
      made++;
      for (let q = r - 1, i = 0; q > 1; q -= u * 0.012, i++) dot(g, x, y, q, c[i % 2 ? 0 : made % 7 === 0 ? 2 : 1]);
      break;
    }
    while (circles.length > 170) {
      const [x, y, r] = circles.shift()!;
      dot(g, x, y, r, c[0]);
    }
  };
}, 'packing', 3, 120);

const flowRibbons = arc((w, h, g, rnd, c, drive) => {
  const { s, cols, rows } = grid(w, h, 9000);
  const used = new Uint8Array(cols * rows), u = Math.min(w, h), turn = rnd() * TAU;
  const ribbons: { cells: number[]; pts: number[][] }[] = [];
  let made = 0;
  const draw = (pts: number[][], colour: string, width: number) => {
    for (let i = 1; i < pts.length; i++) seg(g, colour, width, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  };
  return () => {
    const force = drive();
    let x = rnd() * w, y = rnd() * h;
    const cells: number[] = [], pts: number[][] = [];
    // The field itself drifts, so later ribbons run differently
    const drift = made * 0.004 + force.field * 0.9;
    for (let i = 0; i < 90 && x >= 0 && y >= 0 && x < w && y < h; i++) {
      const j = Math.floor(y / s) * cols + Math.floor(x / s);
      if (used[j] && !cells.includes(j)) break;
      cells.push(j);
      pts.push([x, y]);
      const a = turn + drift + Math.sin((x / u) * (2.2 + force.morphology * 2.2) + drift) * (0.7 + force.field * 1.2) + Math.cos((y / u) * 2.7) * (0.7 + force.branch * 1.2);
      x += Math.cos(a) * s * 0.8;
      y += Math.sin(a) * s * 0.8;
    }
    if (pts.length > 5) {
      cells.forEach((j) => (used[j] = 1));
      ribbons.push({ cells, pts });
      draw(pts, c[made++ % 6 === 0 ? 2 : 1], s * 0.75);
    }
    while (ribbons.length > 200 || (ribbons.length > 60 && used.reduce((a, b) => a + b, 0) > used.length * 0.55)) {
      const o = ribbons.shift()!;
      o.cells.forEach((j) => (used[j] = 0));
      draw(o.pts, c[0], s * 0.95);
    }
  };
}, 'ribbons', 4, 140);

/** A 3D attractor (Aizawa) turning in space; beats swell it and drive a red comet */
const attractor: Render = (rc) => {
  const { ctx, w, h, beat, frame, isPlaying, reducedMotion } = rc;
  const m = rc.memory(() => {
    const pts: number[][] = [];
    let x = 0.1, y = 0, z = 0;
    for (let i = 0; i < 9000; i++) {
      const dx = (z - 0.7) * x - 3.5 * y, dy = 3.5 * x + (z - 0.7) * y;
      const dz = 0.6 + 0.95 * z - z ** 3 / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x ** 3;
      x += dx * 0.012; y += dy * 0.012; z += dz * 0.012;
      pts.push([x, z - 0.6, y]);
    }
    return { pts, angle: 0, kick: 0, head: 0 };
  });
  if (isPlaying && !reducedMotion) {
    m.angle += (0.004 + rc.motion.stereo * 0.012 + rc.motion.high * 0.006 + m.kick * 0.025) * rc.dtScale;
    m.head = (m.head + (8 + frame.rmsLevel * 18 + rc.motion.bass * 18 + rc.motion.high * 12) * rc.dtScale) % m.pts.length;
    m.kick = beat.kick || beat.newBeat ? 1 : m.kick * Math.pow(0.9, rc.dtScale);
  }
  const size = Math.min(w, h) * (h > w ? 0.45 : 0.3) * (1 + m.kick * 0.07);
  const ca = Math.cos(m.angle), sa = Math.sin(m.angle), tilt = 0.5 + Math.sin(m.angle * 0.37) * 0.45;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const flat = m.pts.map(([x, y, z]) => {
    const rx = x * ca - z * sa, rz = x * sa + z * ca;
    const ry = y * ct - rz * st, depth = y * st + rz * ct;
    const k = size * (3.5 / (3.5 + depth));
    return [rc.mx + w / 2 + rx * k, rc.my + h / 2 - ry * k, depth];
  });
  const path = [new Path2D(), new Path2D(), new Path2D()];
  for (let i = 1; i < flat.length; i++) {
    const near = flat[i][2] < -0.35 ? 2 : flat[i][2] < 0.35 ? 1 : 0;
    path[near].moveTo(flat[i - 1][0], flat[i - 1][1]);
    path[near].lineTo(flat[i][0], flat[i][1]);
  }
  ctx.save();
  ctx.strokeStyle = rc.pal.fgHigh;
  path.forEach((p, near) => {
    ctx.lineWidth = Math.max(0.5, rc.s * (0.4 + near * 0.55));
    ctx.stroke(p);
  });
  for (let i = 0; i < 260; i++) {
    const q = flat[(Math.floor(m.head) + i) % flat.length];
    dot(ctx, q[0], q[1], rc.s * (0.5 + (i / 260) * 3), rc.pal.accent);
  }
  ctx.restore();
  rc.gpu?.({
    shader: 'particle-body',
    x: rc.mx, y: rc.my, width: rc.w, height: rc.h,
    time: m.angle, ...gpuAudioInputs(rc), seed: rc.seedOffset,
    dtScale: rc.dtScale, eventSeed: beat.bar,
    kick: m.kick, snare: beat.snare ? 1 : 0, drop: beat.isDrop ? 1 : 0,
    palette: { background: rc.pal.bg, foreground: rc.pal.fg, accent: rc.pal.accent },
  });
};

export const ARCS: [string, string, string, Render][] = [
  ['differential_growth', 'Differential Growth', 'An endlessly buckling loop as the view pulls back.', growth],
  ['leaf_venation', 'Leaf Venation', 'Veins grow on the beat while the oldest wither.', venation],
  ['frost_bloom', 'Frost Bloom', 'Branching frost that melts behind itself.', coral],
  ['maze_carver', 'Maze Carver', 'A labyrinth carving ahead and dying from its tail.', maze],
  ['circuit_collapse', 'Circuit Collapse', 'A rolling front of self-wiring tiles.', circuit],
  ['turing_skin', 'Turing Skin', 'Living spots that are wiped and reseeded.', reaction],
  ['strange_attractor', 'Strange Attractor', 'A 3D orbit spinning with a red comet.', attractor],
  ['crystal_city', 'Crystal City', 'Right-angled cracks that renew the city.', substrate],
  ['ring_packing', 'Ring Packing', 'Discs replace the oldest, forever refilling.', ringPacking],
  ['flow_ribbons', 'Flow Ribbons', 'Ribbons on a drifting field, never crossing.', flowRibbons],
];
