import type { StyleRenderCtx } from './types';
import { specAt, waveAt } from './types';

/** 257 — L-System Dance: self-rewriting branching grammar swaying with red axioms */
export function drawLsystemSyntaxTree(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.branching ?? 0) * 0.38 + (rc.geometry?.growth ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const baseY = my + h * 0.92;
  const maxDepth = Math.min(8, Math.round(5 + complexity * 3));
  const angleSpread = 0.28 + frame.midEnergy * 0.44 + frame.tonePulse * 0.18 + Math.sin(phase * 0.9) * 0.16;
  const len0 = h * (0.175 + frame.subPulse * 0.055) * vectorScale;

  const whiteP = new Path2D();
  const redP = new Path2D();

  const branch = (x: number, y: number, ang: number, len: number, depth: number) => {
    const sp = specAt(frame, (maxDepth - depth) / maxDepth);
    const sway = Math.sin(phase * 1.6 + depth * 0.8 + frame.phaseCorrelation * 0.5) * (0.04 + sp * 0.18 + frame.clickPulse * 0.1);
    const x2 = x + Math.cos(ang + sway) * len;
    const y2 = y + Math.sin(ang + sway) * len;
    if (depth <= 1) {
      redP.moveTo(x, y);
      redP.lineTo(x2, y2);
      return;
    }
    whiteP.moveTo(x, y);
    whiteP.lineTo(x2, y2);
    const nextLen = len * (0.7 + sp * 0.06);
    branch(x2, y2, ang - angleSpread, nextLen, depth - 1);
    branch(x2, y2, ang + angleSpread, nextLen, depth - 1);
  };

  branch(cx, baseY, -Math.PI * 0.5, len0, maxDepth);
  // Symmetric mirror root grammar
  branch(cx, my + h * 0.08, Math.PI * 0.5, len0 * 0.55, Math.max(4, maxDepth - 1));

  ctx.strokeStyle = pal.fgHigh;
  ctx.lineWidth = Math.max(1.2, 2.0 * s);
  ctx.stroke(whiteP);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.5, 2.6 * s);
  ctx.stroke(redP);
}

/** 258 — AST Choreography: dancing syntax tree firing red signal packets along edges */
export function drawParseAstChoreography(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, currentStep, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.branching ?? 0) * 0.38 + (rc.geometry?.growth ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const levels = Math.round(4 + complexity * 1.5);
  const edgeP = new Path2D();
  const activeStep = Math.max(0, currentStep);
  const nodes: Array<{ x: number; y: number; lvl: number; idx: number }> = [];

  for (let l = 0; l < levels; l++) {
    const count = 1 << l;
    const y = my + h * (0.5 + ((l / Math.max(1, levels - 1)) - 0.5) * 0.72 * vectorScale);
    for (let i = 0; i < count; i++) {
      const sp = specAt(frame, (i / Math.max(1, count)) * 0.85);
      const bob = Math.sin(phase * 2.2 + l * 1.1 + i * 0.8) * (10 + sp * 28 + frame.subPulse * 14) * s;
      const x = mx + w * (0.5 + (((i + 0.5) / count) - 0.5) * vectorScale);
      nodes.push({ x, y: y + bob, lvl: l, idx: i });
    }
  }

  // Edges + traveling red syntax tokens
  for (let n = 0; n < nodes.length; n++) {
    const parent = nodes[n];
    if (parent.lvl >= levels - 1) continue;
    const childStart = (1 << (parent.lvl + 1)) - 1 + parent.idx * 2;
    for (const cIdx of [childStart, childStart + 1]) {
      const ch = nodes[cIdx];
      if (!ch) continue;
      edgeP.moveTo(parent.x, parent.y);
      edgeP.lineTo(ch.x, ch.y);
      const t = (phase * 1.9 + parent.lvl * 0.35 + parent.idx * 0.2) % 1;
      const px = parent.x + (ch.x - parent.x) * t;
      const py = parent.y + (ch.y - parent.y) * t;
      if ((parent.idx + cIdx + activeStep) % 3 === 0) {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(px - 4 * s, py - 4 * s, 8 * s, 8 * s);
      }
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.stroke(edgeP);

  // Node glyphs (diamond / square / circle)
  for (let n = 0; n < nodes.length; n++) {
    const nd = nodes[n];
    const sp = specAt(frame, n / Math.max(1, nodes.length));
    const hot = sp > 0.5 || n % 8 === activeStep % 8;
    const r = (6 + sp * 8 + (nd.lvl === 0 ? 8 : 0)) * s;
    ctx.fillStyle = hot ? pal.accent : pal.bg;
    ctx.strokeStyle = hot ? pal.accent : pal.fgHigh;
    ctx.lineWidth = Math.max(1.4, 2.2 * s);
    ctx.fillRect(nd.x - r, nd.y - r, r * 2, r * 2);
    ctx.strokeRect(nd.x - r, nd.y - r, r * 2, r * 2);
    ctx.fillStyle = hot ? pal.fgHigh : pal.fgHigh;
    ctx.fillRect(nd.x - 2 * s, nd.y - 2 * s, 4 * s, 4 * s);
  }
}

/** 263 — BNF Railroad Syntax tracks switching live token marbles through red gates */
export function drawBnfRailroadSyntax(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.branching ?? 0) * 0.38 + (rc.geometry?.growth ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const lanes = Math.max(4, Math.round((5 + complexity * 4) / Math.max(0.65, vectorScale)));
  const gap = h / (lanes + 1);

  for (let i = 0; i < lanes; i++) {
    const y = my + (i + 1) * gap;
    const sp = specAt(frame, i / lanes);
    const loopW = w * (0.18 + sp * 0.34 + frame.subPulse * 0.1);
    const lx = mx + w * (0.14 + (((i * 0.17) + frame.bytePulse * 0.08) % 0.48));
    const hot = sp > 0.44 || (frame.clickPulse > 0.48 && i % 2 === 0);

    ctx.strokeStyle = pal.fgHigh;
    ctx.lineWidth = Math.max(1.6, 2.4 * s);
    ctx.beginPath();
    ctx.moveTo(mx, y);
    ctx.lineTo(mx + w, y);
    // Branch bypass loop
    ctx.moveTo(lx, y);
    ctx.lineTo(lx + 18 * s, y - gap * 0.44);
    ctx.lineTo(lx + loopW - 18 * s, y - gap * 0.44);
    ctx.lineTo(lx + loopW, y);
    ctx.stroke();

    // Terminal rule box on main rail
    ctx.fillStyle = hot ? pal.accent : pal.bg;
    ctx.strokeStyle = hot ? pal.accent : pal.fgHigh;
    ctx.fillRect(lx + loopW * 0.3, y - 12 * s, loopW * 0.4, 24 * s);
    ctx.strokeRect(lx + loopW * 0.3, y - 12 * s, loopW * 0.4, 24 * s);

    // Moving marble token along rail
    const u = ((phase * (0.32 + i * 0.06)) % 1);
    const mxP = mx + u * w;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(mxP, y - (u > (lx - mx) / w && u < (lx + loopW - mx) / w && hot ? gap * 0.44 : 0), 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** 265 — Artin 6-Braid: mathematical 6-strand over/under crossings weaving on beats */
export function drawBraidGroupDance(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.branching ?? 0) * 0.38 + (rc.geometry?.growth ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const strands = 6;
  const segs = Math.round(7 + complexity * 5);
  const segW = w / segs;
  const ys = (idx: number) => my + h * (0.5 + (((idx + 1) / (strands + 1)) - 0.5) * Math.min(1, vectorScale * 0.96));
  const order = [0, 1, 2, 3, 4, 5];

  for (let seg = 0; seg < segs; seg++) {
    const x0 = mx + seg * segW;
    const x1 = x0 + segW;
    const swapA = (seg + Math.floor(phase * 1.6 + frame.bytePulse * 2)) % (strands - 1);
    const swapB = swapA + 1;
    const sp = specAt(frame, seg / segs);
    const wv = waveAt(frame.leftTime, seg / segs) * (18 + frame.subPulse * 22) * s;

    for (let i = 0; i < strands; i++) {
      const cur = order[i];
      const next = i === swapA ? order[swapB] : i === swapB ? order[swapA] : cur;
      const y0 = ys(i) + wv;
      const y1 = ys(i === swapA ? swapB : i === swapB ? swapA : i) + wv;
      const isOver = i === swapA;
      const hot = isOver && (sp > 0.45 || frame.clickPulse > 0.45);

      if (isOver) {
        ctx.strokeStyle = pal.bg;
        ctx.lineWidth = Math.max(8, 16 * s);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(x0 + segW * 0.5, y0, x0 + segW * 0.5, y1, x1, y1);
        ctx.stroke();
      }
      ctx.strokeStyle = hot || next === 0 ? pal.accent : pal.fgHigh;
      ctx.lineWidth = Math.max(3, (isOver ? 7.5 : 4.5) * s);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + segW * 0.5, y0, x0 + segW * 0.5, y1, x1, y1);
      ctx.stroke();
    }
    const tmp = order[swapA];
    order[swapA] = order[swapB];
    order[swapB] = tmp;

    // Generator marker tick at swap midpoint
    ctx.fillStyle = pal.accent;
    ctx.fillRect(x0 + segW * 0.5 - 2 * s, my + 8 * s, 4 * s, 12 * s);
  }
}
