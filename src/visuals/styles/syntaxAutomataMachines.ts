import type { StyleRenderCtx } from './types';
import { hash2, specAt } from './types';
import { resolveSyntaxPhase } from './syntaxAudio';

/** 259 — Turing Tape Loop: infinite binary tape around a Lissajous figure-8 */
export function drawTuringTapeHelix(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, complexity, vectorScale, motion, dtScale } = rc;
  const phase = resolveSyntaxPhase(rc, 'turing');
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const rx = w * 0.34 * vectorScale * (0.94 + frame.subPulse * 0.12);
  const ry = h * 0.3 * vectorScale * (0.94 + frame.midEnergy * 0.16);
  const cells = Math.round(44 + complexity * 28);
  const state = rc.memory(() => {
    const tape = new Uint8Array(cells);
    for (let i = 0; i < cells; i++) tape[i] = hash2(i, 19, rc.seedOffset) > 0.78 ? 1 : 0;
    tape[Math.floor(cells * 0.5)] = 1;
    return { tape, head: Math.floor(cells * 0.5), machine: 0 as 0 | 1 | 2, accumulator: 0 };
  });
  state.accumulator += Math.max(0, dtScale) * (0.48 + motion.flux * 0.9
    + motion.low * 0.28 + frame.bytePulse * 0.42);
  let ticks = 0;
  while (state.accumulator >= 1 && ticks < 8) {
    const symbol = state.tape[state.head] === 1 ? 1 : 0;
    // A deterministic three-state machine: read, write, move, change state.
    const transitions = [
      [{ write: 1, move: 1, next: 1 }, { write: 0, move: -1, next: 2 }],
      [{ write: 1, move: -1, next: 0 }, { write: 1, move: 1, next: 2 }],
      [{ write: 0, move: 1, next: 0 }, { write: 0, move: -1, next: 1 }],
    ] as const;
    const transition = transitions[state.machine][symbol];
    state.tape[state.head] = transition.write;
    state.head = (state.head + transition.move + cells) % cells;
    state.machine = transition.next;
    state.accumulator -= 1;
    ticks++;
  }

  // Figure-eight tape transport; the tape is a persistent machine, not a decorative bit loop.
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.2, 2.0 * s);
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const x = cx + Math.sin(t) * rx;
    const y = cy + Math.sin(t * 2) * ry * 0.58;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  for (let i = 0; i < cells; i++) {
    const t = (i / cells) * Math.PI * 2 + phase * 0.32;
    const x = cx + Math.sin(t) * rx;
    const y = cy + Math.sin(t * 2) * ry * 0.58;
    const tx = Math.cos(t) * rx;
    const ty = Math.cos(t * 2) * ry * 1.16;
    const ang = Math.atan2(ty, tx);
    const isHead = i === state.head;
    const bit = state.tape[i] === 1;
    const cw = (isHead ? 22 : 14) * s;
    const ch = (isHead ? 32 : 18 + (bit ? frame.midEnergy : frame.highEnergy) * 12) * s;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = isHead ? pal.accent : bit ? pal.fgHigh : pal.bg;
    ctx.strokeStyle = isHead ? pal.fgHigh : pal.fgHigh;
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
    ctx.strokeRect(-cw * 0.5, -ch * 0.5, cw, ch);
    if (isHead) {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(0, -ch * 0.9);
      ctx.lineTo(-9 * s, -ch * 0.58);
      ctx.lineTo(9 * s, -ch * 0.58);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Machine state indicator: three discrete states, with write activity encoded in the accent.
  ctx.fillStyle = pal.accent;
  ctx.fillRect(cx - 24 * s + state.machine * 18 * s, my + h * 0.08, 12 * s, 5 * s);
}

/** 260 — Markov Automaton: directed state machine ring firing red transition arcs */
export function drawMarkovStateOrbit(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, complexity, vectorScale, motion, dtScale, seedOffset } = rc;
  const phase = resolveSyntaxPhase(rc, 'markov');
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const R = Math.min(w, h) * 0.33 * vectorScale * (0.92 + frame.subPulse * 0.14);
  const count = Math.round(10 + complexity * 6);
  const state = rc.memory(() => ({ current: 0, previous: 0, step: 0, accumulator: 0 }));
  state.accumulator += Math.max(0, dtScale) * (0.38 + motion.mid * 0.62
    + motion.flux * 0.48 + frame.tonePulse * 0.28);
  let ticks = Math.min(6, Math.floor(state.accumulator));
  state.accumulator -= ticks;
  while (ticks-- > 0) {
    const candidates = [(state.current + 1) % count, (state.current + 3) % count, (state.current + 5) % count];
    const weights = candidates.map((index) => 0.18 + specAt(frame, index / count) * 0.62
      + (index === (state.current + 1) % count ? motion.mid * 0.24 : motion.high * 0.16));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let pick = hash2(state.step, state.current, seedOffset) * total;
    let selected = candidates[0];
    for (let i = 0; i < candidates.length; i++) {
      pick -= weights[i];
      if (pick <= 0) { selected = candidates[i]; break; }
    }
    state.previous = state.current;
    state.current = selected;
    state.step++;
  }
  const active = state.current;

  const pts = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 - Math.PI * 0.5 + resolveSyntaxPhase(rc, 'markov') * 0.12 + frame.phaseCorrelation * 0.2;
    const rr = R * (1 + specAt(frame, i / count) * 0.22);
    return { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, a };
  });

  // All weighted Markov transition chords
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const j = (i + 3 + (i % 2)) % count;
    const p1 = pts[i], p2 = pts[j];
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
  }
  ctx.stroke();

  // Active blazing transition arc
  const next = state.previous;
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(2.4, 4.2 * s);
  ctx.beginPath();
  ctx.moveTo(pts[active].x, pts[active].y);
  ctx.quadraticCurveTo(cx, cy, pts[next].x, pts[next].y);
  ctx.stroke();

  // State nodes
  for (let i = 0; i < count; i++) {
    const p = pts[i];
    const isAct = i === active || i === next;
    const r = (isAct ? 14 : 8) * s + specAt(frame, i / count) * 6 * s;
    ctx.fillStyle = isAct ? pal.accent : pal.bg;
    ctx.strokeStyle = isAct ? pal.fgHigh : pal.fgHigh;
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/** 261 — Langton Swarm: emergent trail walkers laying pure B/W/R symmetry highways */
export function drawLangtonAntSwarm(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, pal, s, complexity, vectorScale, motion, dtScale } = rc;
  const phase = resolveSyntaxPhase(rc, 'langton');
  const cols = Math.max(24, Math.round((44 + complexity * 24) / Math.max(0.65, vectorScale)));
  const rows = Math.max(18, Math.round(cols * (h / Math.max(1, w))));
  const state = rc.memory(() => ({
    cols, rows, cells: new Uint8Array(cols * rows), recent: new Uint8Array(cols * rows),
    ants: [
      { x: Math.floor(cols * 0.25), y: Math.floor(rows * 0.25), dir: 0 },
      { x: Math.floor(cols * 0.75), y: Math.floor(rows * 0.25), dir: 1 },
      { x: Math.floor(cols * 0.25), y: Math.floor(rows * 0.75), dir: 2 },
      { x: Math.floor(cols * 0.75), y: Math.floor(rows * 0.75), dir: 3 },
    ],
    accumulator: 0, steps: 0,
  }));
  if (state.cols !== cols || state.rows !== rows) {
    state.cols = cols; state.rows = rows;
    state.cells = new Uint8Array(cols * rows);
    state.recent = new Uint8Array(cols * rows);
    state.ants = [
      { x: Math.floor(cols * 0.25), y: Math.floor(rows * 0.25), dir: 0 },
      { x: Math.floor(cols * 0.75), y: Math.floor(rows * 0.25), dir: 1 },
      { x: Math.floor(cols * 0.25), y: Math.floor(rows * 0.75), dir: 2 },
      { x: Math.floor(cols * 0.75), y: Math.floor(rows * 0.75), dir: 3 },
    ];
    state.accumulator = 0; state.steps = 0;
  }
  state.accumulator += Math.max(0, dtScale) * (1.4 + motion.flux * 4.2
    + motion.low * 1.2 + rc.frame.subPulse * 1.4);
  const ticks = Math.min(48, Math.floor(state.accumulator));
  state.accumulator -= ticks;
  for (let i = 0; i < state.recent.length; i++) if (state.recent[i] > 0) state.recent[i]--;
  for (let tick = 0; tick < ticks; tick++) {
    for (const ant of state.ants) {
      const index = ant.y * cols + ant.x;
      const black = state.cells[index] === 1;
      ant.dir = (ant.dir + (black ? 3 : 1)) & 3;
      state.cells[index] = black ? 0 : 1;
      state.recent[index] = 18;
      if (ant.dir === 0) ant.x = (ant.x + 1) % cols;
      else if (ant.dir === 1) ant.y = (ant.y + 1) % rows;
      else if (ant.dir === 2) ant.x = (ant.x + cols - 1) % cols;
      else ant.y = (ant.y + rows - 1) % rows;
      state.steps++;
    }
  }

  const cw = w / cols, ch = h / rows;
  const whiteP = new Path2D(), redP = new Path2D();
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const index = y * cols + x;
    if (state.cells[index] === 0) continue;
    const path = state.recent[index] > 0 && state.steps % 2 === 0 ? redP : whiteP;
    path.rect(mx + x * cw, my + y * ch, cw * 0.92, ch * 0.92);
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
  for (const ant of state.ants) {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(mx + ant.x * cw - 2 * s, my + ant.y * ch - 2 * s, cw + 4 * s, ch + 4 * s);
  }
  // The continuous audio phase modulates the border pulse, not the ant rules.
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, (1 + motion.transient * 1.5 + Math.sin(phase) * 0.18) * s);
  ctx.strokeRect(mx + 2 * s, my + 2 * s, w - 4 * s, h - 4 * s);
}

/** 262 — Petri Token Dance: bipartite concurrency net firing red tokens across bars */
export function drawPetriTokenNet(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, complexity, vectorScale, dtScale, motion } = rc;
  const phase = resolveSyntaxPhase(rc, 'petri');
  const places = Math.round(5 + complexity * 2);
  const transitions = places - 1;
  const marking = rc.memory(() => {
    const tokens = new Uint8Array(places * 2);
    tokens[0] = 1; tokens[places] = 1;
    tokens[Math.floor(places * 0.5)] = 1;
    tokens[places + Math.floor(places * 0.5)] = 1;
    return { tokens, cursor: 0, lastFired: -1, accumulator: 0 };
  });
  marking.accumulator += Math.max(0, dtScale) * (0.3 + motion.transient * 0.9
    + motion.bass * 0.4 + frame.clickPulse * 0.5);
  let firings = Math.min(4, Math.floor(marking.accumulator));
  marking.accumulator -= firings;
  while (firings-- > 0) {
    let fired = false;
    for (let offset = 0; offset < transitions; offset++) {
      const i = (marking.cursor + offset) % transitions;
      const next = (i + 1) % places;
      if (marking.tokens[i] === 0 || marking.tokens[places + i] === 0) continue;
      marking.tokens[i]--;
      marking.tokens[places + i]--;
      marking.tokens[next] = Math.min(7, marking.tokens[next] + 1);
      marking.tokens[places + next] = Math.min(7, marking.tokens[places + next] + 1);
      marking.cursor = next;
      marking.lastFired = i;
      fired = true;
      break;
    }
    if (!fired) break;
  }
  const px = (i: number) => mx + ((i + 0.5) / places) * w;

  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.4, 2.0 * s);

  for (let i = 0; i < places; i++) {
    const x = px(i);
    const sp = specAt(frame, i / places);
    for (let row = 0; row < 2; row++) {
      const y = my + h * (row === 0 ? 0.3 : 0.7);
      const r = Math.min(w / places * 0.26, 32 * s) * vectorScale * (0.88 + sp * 0.26 + frame.subPulse * 0.14);

      // Connect to transition bars
      if (i < transitions) {
        const tx = (px(i) + px(i + 1)) * 0.5;
        const ty = my + h * 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.lineTo(px(i + 1), my + h * (row === 0 ? 0.7 : 0.3));
        ctx.stroke();

        // Moving token dot
        const u = (phase * 1.4 + i * 0.28 + row * 0.5) % 1;
        const mxP = u < 0.5 ? x + (tx - x) * (u * 2) : tx + (px(i + 1) - tx) * ((u - 0.5) * 2);
        const myP = u < 0.5 ? y + (ty - y) * (u * 2) : ty + (my + h * (row === 0 ? 0.7 : 0.3) - ty) * ((u - 0.5) * 2);
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(mxP, myP, 6 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Place circle
      ctx.fillStyle = pal.bg;
      ctx.strokeStyle = sp > 0.48 ? pal.accent : pal.fgHigh;
      ctx.lineWidth = Math.max(2, 3 * s);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Token count pips inside place
      const pips = marking.tokens[row * places + i];
      ctx.fillStyle = sp > 0.48 ? pal.accent : pal.fgHigh;
      for (let k = 0; k < pips; k++) {
        const pa = (k / pips) * Math.PI * 2 + phase;
        ctx.beginPath();
        ctx.arc(x + Math.cos(pa) * r * 0.42, y + Math.sin(pa) * r * 0.42, 4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Central transition firing bars
  for (let i = 0; i < transitions; i++) {
    const tx = (px(i) + px(i + 1)) * 0.5;
    const hot = marking.lastFired === i || (frame.clickPulse > 0.45 && (i + Math.floor(phase * 2)) % 2 === 0);
    ctx.fillStyle = hot ? pal.accent : pal.fgHigh;
    ctx.fillRect(tx - 5 * s, my + h * 0.5 - 32 * s, 10 * s, 64 * s);
  }
}

/** 264 — CA Drum Cylinder: 3D wrapped elementary cellular automaton spinning on beat */
export function drawElementaryRuleCylinder(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, patch, vectorScale } = rc;
  const phase = resolveSyntaxPhase(rc, 'cellular');
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const radX = Math.min(w * 0.33, 300 * s) * vectorScale * (0.94 + frame.subPulse * 0.12);
  const cylH = h * 0.66 * vectorScale;
  const cols = 32;
  const rows = 20;
  const rule = (patch.visual.automataRule || 110) ^ (frame.bytePulse > 0.55 ? 18 : 0);

  let state = new Uint8Array(cols);
  state[Math.floor(cols * 0.5)] = 1;
  state[Math.floor(cols * 0.25)] = 1;

  for (let r = 0; r < rows; r++) {
    const y = cy - cylH * 0.5 + (r / rows) * cylH;
    const ch = (cylH / rows) * 0.86;
    for (let c = 0; c < cols; c++) {
      const ang = (c / cols) * Math.PI * 2 + phase * 0.55 + frame.phaseCorrelation * 0.35;
      const z = Math.sin(ang);
      if (z < -0.15) continue;
      if (state[c] === 1) {
        const x = cx + Math.cos(ang) * radX;
        const cw = Math.max(2, (radX * 2 * Math.PI) / cols * (0.45 + z * 0.5));
        ctx.fillStyle = r === Math.floor(phase * 6) % rows || (frame.bytePulse > 0.35 && c % 4 === 0) || frame.subPulse > 0.62 ? pal.accent : pal.fgHigh;
        ctx.fillRect(x - cw * 0.5, y, cw, ch);
      }
    }
    const next = new Uint8Array(cols);
    for (let c = 0; c < cols; c++) {
      const pat = (state[(c + cols - 1) % cols] << 2) | (state[c] << 1) | state[(c + 1) % cols];
      next[c] = (rule >> pat) & 1;
    }
    state = next;
  }
}

/** 266 — Sorting Network: live comparator dance swapping FFT bars across red gates */
export function drawSortingNetworkBars(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, vectorScale, energyFlux } = rc;
  const phase = resolveSyntaxPhase(rc, 'sorting');
  const wires = 16;
  const stages = 14;
  const wireY = (i: number) => my + h * (0.5 + (((i + 0.7) / (wires + 0.4)) - 0.5) * Math.min(1, vectorScale * 0.96));
  const vals = Array.from({ length: wires }, (_, i) => specAt(frame, (i / wires) * 0.85));

  // Horizontal wire rails
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.beginPath();
  for (let i = 0; i < wires; i++) {
    ctx.moveTo(mx, wireY(i));
    ctx.lineTo(mx + w, wireY(i));
  }
  ctx.stroke();

  // Odd-even comparator stages with live red swap gates
  const activeStage = Math.floor((phase * 4.5 + frame.subPulse * 3 + energyFlux * 2) % stages);
  for (let st = 0; st < stages; st++) {
    const x = mx + ((st + 0.5) / stages) * w;
    const start = st % 2;
    for (let i = start; i < wires - 1; i += 2) {
      const swap = vals[i] < vals[i + 1];
      if (swap) {
        const tmp = vals[i]; vals[i] = vals[i + 1]; vals[i + 1] = tmp;
      }
      const hot = st === activeStage || (swap && (st < activeStage || frame.clickPulse > 0.45));
      ctx.strokeStyle = hot ? pal.accent : pal.fgHigh;
      ctx.lineWidth = Math.max(1.4, (hot ? 3.2 : 1.6) * s);
      ctx.beginPath();
      ctx.moveTo(x, wireY(i));
      ctx.lineTo(x, wireY(i + 1));
      ctx.stroke();
      ctx.fillStyle = hot ? pal.accent : pal.fgHigh;
      const r = (hot ? 5 : 3.2) * s;
      ctx.fillRect(x - r, wireY(i) - r, r * 2, r * 2);
      ctx.fillRect(x - r, wireY(i + 1) - r, r * 2, r * 2);
    }
  }

  // Output sorted bars on right gutter
  for (let i = 0; i < wires; i++) {
    const bw = Math.max(8, vals[i] * w * 0.08);
    ctx.fillStyle = i < 3 ? pal.accent : pal.fgHigh;
    ctx.fillRect(mx + w - bw, wireY(i) - 5 * s, bw, 10 * s);
  }
}
