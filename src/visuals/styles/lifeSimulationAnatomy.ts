type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const easeOut = (v: number) => 1 - Math.pow(1 - clamp(v), 3);

function stroke(ctx: G, color: string, width: number, alpha = 1) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha *= alpha;
}
function segment(ctx: G, x1: number, y1: number, x2: number, y2: number, color: string, width: number, alpha = 1) {
  ctx.save(); stroke(ctx, color, width, alpha); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
}
function curve(ctx: G, x1: number, y1: number, c1x: number, c1y: number, c2x: number, c2y: number, x2: number, y2: number, color: string, width: number, alpha = 1) {
  ctx.save(); stroke(ctx, color, width, alpha); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x2, y2); ctx.stroke(); ctx.restore();
}
function point(ctx: G, x: number, y: number, radius: number, color: string, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0.001, radius), 0, TAU); ctx.fill(); ctx.restore();
}
function caption(ctx: G, value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.font = '600 ' + Math.max(7, size) + 'px "Courier New", monospace';
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y); ctx.restore();
}
function organicPath(ctx: G, x: number, y: number, rx: number, ry: number, color: string, width: number, phase = 0, alpha = 1, irregularity = 0.035) {
  ctx.save(); stroke(ctx, color, width, alpha); ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * TAU;
    const ripple = 1 + Math.sin(a * 3 + phase) * irregularity + Math.sin(a * 7 - phase * 0.7) * irregularity * 0.34;
    const px = x + Math.cos(a) * rx * ripple;
    const py = y + Math.sin(a) * ry * (1 + Math.sin(a * 4 + phase) * irregularity * 0.7);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke(); ctx.restore();
}
function organicFill(ctx: G, x: number, y: number, rx: number, ry: number, color: string, phase = 0) {
  ctx.save(); ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * TAU, ripple = 1 + Math.sin(a * 3 + phase) * 0.035 + Math.sin(a * 7 - phase) * 0.014;
    const px = x + Math.cos(a) * rx * ripple, py = y + Math.sin(a) * ry * (1 + Math.sin(a * 4 + phase) * 0.025);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function contourGrowth(ctx: G, x: number, y: number, radius: number, w: string, r: string, phase: number, energy: number, alpha = 1) {
  for (let i = 0; i < 4; i++) organicPath(ctx, x, y, radius * (1 + i * 0.17 + energy * 0.025), radius * (0.62 + i * 0.11), i === 0 ? r : w, 0.0045, phase + i * 0.35, alpha * (0.38 - i * 0.065), 0.018);
}
function drawFlagellum(ctx: G, x: number, y: number, length: number, w: string, phase: number, alpha = 1) {
  curve(ctx, x, y, x + length * 0.3, y - length * 0.35, x + length * 0.62, y + length * 0.42, x + length, y + Math.sin(phase) * length * 0.13, w, 0.006, alpha);
  curve(ctx, x + length * 0.48, y, x + length * 0.58, y - length * 0.1, x + length * 0.72, y - length * 0.02, x + length * 0.9, y + Math.sin(phase + 1) * length * 0.08, w, 0.003, alpha * 0.5);
}


function drawCell(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number, energy: number, phase: number) {
  const rx = size * 0.46, ry = size * 0.29;
  organicFill(ctx, x, y, rx * 0.96, ry * 0.94, 'rgba(255,255,255,0.035)', phase);
  organicPath(ctx, x, y, rx, ry, w, 0.011, phase, 1, 0.05);
  organicPath(ctx, x, y, rx * 0.9, ry * 0.82, r, 0.004, phase + 0.4, 0.72, 0.03);
  curve(ctx, x - rx * 0.38, y, x - rx * 0.28, y - ry * 0.72, x + rx * 0.02, y + ry * 0.64, x + rx * 0.25, y - ry * 0.1, r, 0.006, 0.9);
  curve(ctx, x + rx * 0.25, y - ry * 0.1, x + rx * 0.4, y - ry * 0.55, x + rx * 0.02, y - ry * 0.8, x - rx * 0.12, y - ry * 0.14, r, 0.004, 0.7);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.399, rad = 0.1 + (i % 5) * 0.11;
    point(ctx, x + Math.cos(a) * rx * rad, y + Math.sin(a) * ry * rad, 0.006, i % 6 === 0 ? r : w, 0.65);
  }
  drawFlagellum(ctx, x + rx * 0.78, y + ry * 0.1, size * 0.48, w, phase);
  if (p > 0.12) {
    const split = smooth((p - 0.12) / 0.76);
    curve(ctx, x + rx * 0.04, y - ry * 0.96, x - rx * 0.2, y - ry * 0.34, x - rx * 0.18, y + ry * 0.34, x + rx * 0.04, y + ry * 0.96, r, 0.012, split);
    if (split > 0.3) {
      const separation = smooth((split - 0.3) / 0.7) * rx * 1.18;
      organicPath(ctx, x + rx * 1.05 + separation, y, rx * 0.31, ry * 0.39, w, 0.009, phase + 1, split * 0.9);
      organicPath(ctx, x + rx * 1.05 + separation, y, rx * 0.26, ry * 0.31, r, 0.004, phase + 1.2, split * 0.6);
    }
  }
  if (energy > 0.18) contourGrowth(ctx, x, y, size * 0.52, w, r, phase, energy, 0.65);
}

function drawMitochondrion(ctx: G, x: number, y: number, size: number, w: string, r: string, alpha: number, phase: number) {
  organicPath(ctx, x, y, size * 0.5, size * 0.22, r, 0.012, phase, alpha, 0.04);
  organicPath(ctx, x, y, size * 0.42, size * 0.15, w, 0.0045, phase + 0.3, alpha * 0.8, 0.025);
  for (let i = 0; i < 3; i++) {
    const yy = y + (i - 1) * size * 0.065;
    curve(ctx, x - size * 0.34, yy, x - size * 0.17, yy - size * 0.06, x + size * 0.15, yy + size * 0.06, x + size * 0.35, yy, w, 0.004, alpha * 0.8);
  }
}
function drawSymbiosis(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number, phase: number, energy: number) {
  const hostRx = size * 0.42, hostRy = size * 0.32, entering = smooth(p / 0.72);
  const bx = mix(x + size * 0.78, x + size * 0.12, entering), by = mix(y - size * 0.2, y + size * 0.02, entering);
  organicFill(ctx, x, y, hostRx * 0.95, hostRy * 0.95, 'rgba(255,255,255,0.035)', phase);
  organicPath(ctx, x, y, hostRx, hostRy, w, 0.012, phase, 1, 0.045);
  organicPath(ctx, x, y, hostRx * 0.92, hostRy * 0.83, r, 0.004, phase + 0.3, 0.7, 0.03);
  // An open, bending membrane makes engulfment a continuous event.
  curve(ctx, x + hostRx * 0.75, y - hostRy * 0.12, x + hostRx * 1.25, y - hostRy * 0.56, bx - size * 0.12, by - size * 0.23, bx - size * 0.08, by, r, 0.012, 1 - entering * 0.3);
  curve(ctx, x + hostRx * 0.75, y + hostRy * 0.12, x + hostRx * 1.22, y + hostRy * 0.56, bx - size * 0.11, by + size * 0.2, bx - size * 0.08, by, w, 0.008, 1 - entering * 0.3);
  organicPath(ctx, bx, by, size * 0.14, size * 0.075, r, 0.011, phase + 1, 1 - entering * 0.3, 0.05);
  curve(ctx, bx - size * 0.08, by, bx - size * 0.02, by - size * 0.07, bx + size * 0.04, by + size * 0.06, bx + size * 0.1, by, w, 0.005, 0.8);
  const settled = smooth((p - 0.44) / 0.48);
  drawMitochondrion(ctx, x - size * 0.1, y - size * 0.12, size * 0.24, w, r, settled, phase);
  drawMitochondrion(ctx, x + size * 0.2, y + size * 0.13, size * 0.19, w, r, settled * 0.8, phase + 0.8);
  if (energy > 0.12) contourGrowth(ctx, x, y, size * 0.5, w, r, phase, energy, 0.4);
  caption(ctx, 'HOST CYTOPLASM', x - size * 0.08, y + size * 0.39, size * 0.035, w, 'center', 0.68);
  caption(ctx, 'BACTERIAL ENDOSYMBIONT', bx + size * 0.22, by - size * 0.18, size * 0.033, r, 'center', 1 - entering * 0.35);
  caption(ctx, 'MITOCHONDRIA', x + size * 0.08, y + size * 0.26, size * 0.034, r, 'center', settled);
}

function drawColony(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number, phase: number) {
  const cells: Array<[number, number, number]> = [
    [-0.58,-0.1,0.16],[-0.42,-0.34,0.17],[-0.18,-0.45,0.17],[0.08,-0.45,0.17],[0.34,-0.34,0.17],[0.55,-0.1,0.16],
    [-0.58,0.14,0.16],[-0.35,0.16,0.17],[-0.12,0.17,0.17],[0.12,0.17,0.17],[0.36,0.16,0.17],[0.57,0.14,0.16],
    [-0.43,0.39,0.15],[-0.2,0.45,0.15],[0.04,0.46,0.15],[0.28,0.42,0.15],[0.47,0.36,0.15],
  ];
  const count = Math.max(2, Math.round(mix(2, cells.length, easeOut(p))));
  const membrane = size * 0.48;
  // A continuous outer boundary encloses a hollow, polarised body.
  organicPath(ctx, x, y, size * 0.43, size * 0.34, w, 0.009, phase, smooth(p * 1.2) * 0.8, 0.05);
  for (let i = 0; i < count; i++) {
    const [dx, dy, rr] = cells[i], cx = x + dx * membrane, cy = y + dy * membrane * 0.78;
    organicFill(ctx, cx, cy, size * rr, size * rr * 0.78, 'rgba(255,255,255,0.025)', phase + i);
    organicPath(ctx, cx, cy, size * rr, size * rr * 0.78, i % 5 === 0 ? r : w, 0.0065, phase + i * 0.4, 0.92, 0.04);
    point(ctx, cx, cy, size * 0.012, i % 4 === 0 ? r : w, 0.7);
  }
  const lumen = smooth((p - 0.42) / 0.45);
  organicPath(ctx, x, y - size * 0.02, size * 0.17, size * 0.11, r, 0.008, phase, lumen * 0.8, 0.07);
  for (let i = 0; i < 8; i++) {
    const a = i / 7 * Math.PI, px = x - Math.cos(a) * size * 0.28, py = y - Math.sin(a) * size * 0.2 - size * 0.07;
    curve(ctx, px, py, px - size * 0.025, py - size * 0.08, px + size * 0.02, py - size * 0.1, px, py - size * 0.16, w, 0.009, lumen);
  }
  caption(ctx, 'CELL ADHESION → POLARITY → TISSUE', x, y + size * 0.49, size * 0.035, w, 'center', lumen * 0.9);
}

function drawChordate(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number, phase: number) {
  const left = x - size * 0.62, right = x + size * 0.62, bodyH = size * (0.14 + smooth(p) * 0.055);
  ctx.save(); stroke(ctx, w, 0.012); ctx.beginPath(); ctx.moveTo(left, y);
  ctx.bezierCurveTo(left + size * 0.06, y - bodyH * 1.3, x - size * 0.35, y - bodyH, x, y - bodyH * 0.72);
  ctx.bezierCurveTo(x + size * 0.35, y - bodyH, right - size * 0.05, y - bodyH * 0.55, right, y);
  ctx.bezierCurveTo(right - size * 0.05, y + bodyH * 0.55, x + size * 0.35, y + bodyH, x, y + bodyH * 0.72);
  ctx.bezierCurveTo(x - size * 0.35, y + bodyH, left + size * 0.06, y + bodyH * 1.3, left, y); ctx.stroke(); ctx.restore();
  organicPath(ctx, left + size * 0.08, y, size * 0.07, size * 0.085, r, 0.009, phase, 0.9, 0.025);
  point(ctx, left + size * 0.07, y - size * 0.025, size * 0.014, r);
  // Notochord and dorsal neural tube are separate, continuous anatomical structures.
  curve(ctx, left + size * 0.15, y - bodyH * 0.52, x - size * 0.2, y - bodyH * 0.67, x + size * 0.19, y - bodyH * 0.55, right - size * 0.08, y - bodyH * 0.26, r, 0.014, 0.95);
  curve(ctx, left + size * 0.15, y + bodyH * 0.34, x - size * 0.1, y + bodyH * 0.48, x + size * 0.2, y + bodyH * 0.34, right - size * 0.08, y + bodyH * 0.2, w, 0.008, 0.65);
  for (let i = 0; i < 13; i++) {
    const q = i / 12, sx = mix(left + size * 0.23, right - size * 0.16, q), sy = Math.sin(q * Math.PI) * bodyH * 0.16;
    curve(ctx, sx, y - bodyH * 0.16 + sy, sx - size * 0.035, y, sx - size * 0.02, y + bodyH * 0.08, sx + size * 0.005, y + bodyH * 0.17, w, 0.005, 0.5);
  }
  for (let i = 0; i < 5; i++) {
    const sx = left + size * (0.28 + i * 0.065);
    curve(ctx, sx, y - bodyH * 0.4, sx + size * 0.03, y - bodyH * 0.22, sx + size * 0.03, y + bodyH * 0.1, sx + size * 0.01, y + bodyH * 0.36, r, 0.006, 0.45);
  }
  caption(ctx, 'DORSAL NERVE CORD', x + size * 0.08, y - bodyH - size * 0.14, size * 0.032, r, 'center', 0.9);
  caption(ctx, 'SOMITES', x + size * 0.06, y + bodyH + size * 0.11, size * 0.03, w, 'center', 0.68);
}

function drawFish(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number, phase: number) {
  const land = smooth((p - 0.2) / 0.76);
  const bodyL = size * mix(0.56, 0.43, land), bodyH = size * mix(0.25, 0.2, land), tailX = x + bodyL;
  // The fish body remains visible while the paired fin skeleton is progressively
  // lengthened and re-articulated into weight-bearing limbs.
  ctx.save(); stroke(ctx, w, 0.014); ctx.beginPath(); ctx.moveTo(x - bodyL, y);
  ctx.bezierCurveTo(x - bodyL * 0.62, y - bodyH * 1.2, x + bodyL * 0.45, y - bodyH, x + bodyL * 0.72, y - bodyH * 0.12);
  ctx.lineTo(tailX + size * (0.22 - land * 0.08), y - size * (0.26 - land * 0.06));
  ctx.lineTo(tailX + size * (0.17 - land * 0.06), y);
  ctx.lineTo(tailX + size * (0.22 - land * 0.08), y + size * (0.26 - land * 0.06));
  ctx.bezierCurveTo(x + bodyL * 0.45, y + bodyH, x - bodyL * 0.62, y + bodyH * 1.2, x - bodyL, y); ctx.stroke(); ctx.restore();
  organicPath(ctx, x - bodyL * 0.73, y, size * 0.055, size * 0.055, r, 0.008, phase, 0.9, 0.02);
  point(ctx, x - bodyL * 0.75, y - size * 0.014, size * 0.014, r);
  for (let i = 0; i < 4; i++) {
    const gx = x - bodyL * 0.5 + i * size * 0.055;
    curve(ctx, gx, y - bodyH * 0.6, gx - size * 0.07, y - bodyH * 0.1, gx - size * 0.07, y + bodyH * 0.3, gx, y + bodyH * 0.62, w, 0.006, 0.65 * (1 - land * 0.45));
  }
  curve(ctx, x - bodyL * 0.55, y, x - size * 0.08, y - size * 0.04, x + size * 0.2, y + size * 0.04, tailX, y, r, 0.012, 0.9);
  for (let i = 0; i < 15; i++) point(ctx, x - bodyL * 0.35 + i * size * 0.05, y + Math.sin(i * 0.55) * size * 0.018, 0.0055, w, 0.68);

  // Two paired lobe fins: proximal bone, radius/ulna-like distal elements,
  // wrist region and digits. The second pair is set farther back on the trunk.
  const pairs = [
    { fx: x + size * 0.02, fy: y + bodyH * 0.28, dir: 1 },
    { fx: x - size * 0.28, fy: y + bodyH * 0.3, dir: 1 },
  ];
  pairs.forEach(({ fx, fy }, pair) => {
    const growth = land * (pair === 0 ? 1 : 0.88);
    const base = size * 0.09;
    const shoulder = [fx, fy];
    const elbow = [fx + size * (0.12 + growth * 0.08), fy + size * (0.11 + growth * 0.1)];
    const wrist = [elbow[0] + size * (0.08 + growth * 0.06), elbow[1] + size * (0.045 + growth * 0.13)];
    const endX = wrist[0] + size * (0.07 + growth * 0.11), endY = wrist[1] + size * (0.03 + growth * 0.11);
    ctx.save(); stroke(ctx, w, 0.009, 0.42 + land * 0.58);
    ctx.beginPath();
    ctx.moveTo(shoulder[0] - base * 0.45, shoulder[1]);
    ctx.quadraticCurveTo(shoulder[0] + base * 0.2, shoulder[1] + base * 1.7, elbow[0], elbow[1] + base * 0.75);
    ctx.quadraticCurveTo(wrist[0] + base * 0.5, wrist[1] + base * 0.8, endX, endY);
    ctx.quadraticCurveTo(wrist[0], wrist[1] - base * 0.55, elbow[0] - base * 0.8, elbow[1] - base * 0.1);
    ctx.closePath(); ctx.stroke(); ctx.restore();
    // Internal endoskeletal axis stays connected as the fin web recedes.
    curve(ctx, shoulder[0], shoulder[1], shoulder[0] + size * 0.05, shoulder[1] + size * 0.04, elbow[0] - size * 0.02, elbow[1] + size * 0.02, elbow[0], elbow[1], r, 0.013, 0.52 + land * 0.48);
    curve(ctx, elbow[0], elbow[1], elbow[0] + size * 0.04, elbow[1] + size * 0.025, wrist[0] - size * 0.015, wrist[1] - size * 0.015, wrist[0], wrist[1], w, 0.01, 0.5 + land * 0.5);
    curve(ctx, elbow[0] + size * 0.025, elbow[1] + size * 0.01, elbow[0] + size * 0.055, elbow[1] + size * 0.08, wrist[0] + size * 0.02, wrist[1] + size * 0.035, wrist[0] + size * 0.03, wrist[1] + size * 0.02, r, 0.006, land);
    for (let d = 0; d < 5; d++) {
      const spread = (d - 2) * size * (0.025 + land * 0.018);
      curve(ctx, wrist[0], wrist[1], wrist[0] + size * 0.035, wrist[1] + spread * 0.5, endX + spread * 0.45, endY + spread, endX + spread, endY + spread * 1.2, d === 0 ? r : w, 0.0055, land);
    }
    // Fin rays are gradually lost as the distal skeleton becomes more distinct.
    for (let d = 0; d < 7; d++) {
      const f = d / 6;
      curve(ctx, fx + size * 0.015, fy + size * 0.045, fx + size * (0.04 + f * 0.02), fy + size * 0.12, fx + size * (0.13 + f * 0.035), fy + size * (0.17 + f * 0.035), fx + size * (0.19 + f * 0.04), fy + size * (0.19 + f * 0.035), w, 0.0035, 0.5 * (1 - land));
    }
  });
  caption(ctx, 'PAIRED LOBE-FIN ENDOSKELETON', x, y + size * 0.44, size * 0.029, w, 'center', 1 - land * 0.55);
  caption(ctx, 'PROXIMAL / DISTAL LIMB BONES + DIGITS', x, y + size * 0.5, size * 0.026, r, 'center', land);
  caption(ctx, 'TETRAPOD LIMB HOMOLOGIES', x + size * 0.2, y - size * 0.4, size * 0.027, r, 'center', land);
}
function drawAmniote(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number) {
  const split = smooth((p - 0.36) / 0.56);
  organicPath(ctx, x, y, size * 0.43, size * 0.64, w, 0.012, 0, 1, 0.018);
  organicPath(ctx, x, y, size * 0.39, size * 0.57, r, 0.004, 0, 0.65, 0.015);
  // Amnion and yolk sac are nested around the developing embryo.
  organicPath(ctx, x - size * 0.03, y + size * 0.02, size * 0.22, size * 0.17, w, 0.006, 0, 0.72, 0.02);
  organicPath(ctx, x - size * 0.07, y + size * 0.08, size * 0.12, size * 0.1, r, 0.007, 0, 0.85, 0.025);
  curve(ctx, x - size * 0.1, y - size * 0.03, x - size * 0.12, y - size * 0.2, x + size * 0.06, y - size * 0.16, x + size * 0.11, y + size * 0.02, w, 0.012, 0.9);
  organicPath(ctx, x + size * 0.08, y + size * 0.04, size * 0.045, size * 0.038, r, 0.006, 0, 0.9, 0.02);
  caption(ctx, 'AMNION', x - size * 0.3, y - size * 0.34, size * 0.034, r);
  caption(ctx, 'YOLK SAC', x - size * 0.18, y + size * 0.25, size * 0.031, w);

  // A shared amniote ancestor resolves into two skull architectures:
  // sauropsid (diapsid openings) and synapsid (one temporal opening).
  const skull = (sx: number, sy: number, kind: 'sauropsid' | 'synapsid', alpha: number) => {
    ctx.save(); ctx.globalAlpha *= alpha;
    curve(ctx, sx - size * 0.18, sy, sx - size * 0.1, sy - size * 0.1, sx + size * 0.1, sy - size * 0.11, sx + size * 0.19, sy - size * 0.02, w, 0.009);
    curve(ctx, sx - size * 0.18, sy, sx - size * 0.12, sy + size * 0.12, sx + size * 0.08, sy + size * 0.12, sx + size * 0.19, sy - size * 0.02, w, 0.009);
    organicPath(ctx, sx - size * 0.02, sy - size * 0.01, size * 0.055, size * 0.05, r, 0.007, 0, 0.95, 0.02);
    curve(ctx, sx + size * 0.08, sy + size * 0.05, sx + size * 0.14, sy + size * 0.09, sx + size * 0.2, sy + size * 0.075, sx + size * 0.23, sy + size * 0.025, w, 0.006);
    if (kind === 'sauropsid') {
      organicPath(ctx, sx + size * 0.075, sy - size * 0.075, size * 0.034, size * 0.032, r, 0.006, 0, 0.9, 0.015);
      organicPath(ctx, sx + size * 0.11, sy + size * 0.075, size * 0.034, size * 0.03, r, 0.006, 0, 0.9, 0.015);
    } else {
      organicPath(ctx, sx + size * 0.095, sy + size * 0.075, size * 0.055, size * 0.045, r, 0.007, 0, 0.95, 0.02);
    }
    ctx.restore();
  };
  curve(ctx, x - size * 0.12, y + size * 0.3, x - size * 0.4, y + size * 0.18, x - size * 0.4, y + size * 0.18, x - size * 0.48, y + size * 0.2, w, 0.005, 1 - split * 0.2);
  curve(ctx, x + size * 0.12, y + size * 0.3, x + size * 0.39, y + size * 0.18, x + size * 0.4, y + size * 0.18, x + size * 0.48, y + size * 0.2, r, 0.005, split);
  skull(x - size * 0.34, y + size * 0.29, 'sauropsid', 1 - split * 0.28);
  skull(x + size * 0.34, y + size * 0.29, 'synapsid', 0.45 + split * 0.55);
  caption(ctx, 'SAUROPSID / DIAPSID', x - size * 0.34, y + size * 0.48, size * 0.026, w, 'center', 0.8);
  caption(ctx, 'SYNAPSID / TEMPORAL FENESTRA', x + size * 0.34, y + size * 0.48, size * 0.025, r, 'center', 0.8);
  caption(ctx, 'SHARED AMNIOTE ANCESTOR', x, y - size * 0.48, size * 0.03, w, 'center', 0.75);
}
function drawMammalAndPrimate(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number) {
  const mammalAlpha = 0.55 + 0.35 * smooth(p / 0.25);
  const primateAlpha = smooth((p - 0.18) / 0.32);
  const homininAlpha = smooth((p - 0.55) / 0.38);
  const s = size * 0.48;

  // Three readable anatomical steps are shown together as a comparative plate.
  // They represent successive grades and branching populations, not a ladder
  // of single direct ancestors.
  const mammalX = x - size * 0.88, primateX = x, homininX = x + size * 0.88;

  // Early mammaliaform: low quadrupedal body, differentiated jaw and tail.
  ctx.save(); ctx.globalAlpha *= mammalAlpha;
  curve(ctx,mammalX-s*0.42,y-s*0.02,mammalX-s*0.25,y-s*0.25,mammalX+s*0.2,y-s*0.23,mammalX+s*0.34,y-s*0.02,w,0.017);
  organicPath(ctx,mammalX+s*0.36,y-s*0.12,s*0.075,s*0.075,w,0.008,0,0.9,0.02);
  curve(ctx,mammalX+s*0.39,y-s*0.05,mammalX+s*0.48,y-s*0.01,mammalX+s*0.53,y-s*0.02,mammalX+s*0.58,y-s*0.06,r,0.006);
  curve(ctx,mammalX-s*0.4,y,mammalX-s*0.55,y+s*0.05,mammalX-s*0.58,y+s*0.12,mammalX-s*0.7,y+s*0.1,r,0.006);
  for(const side of [-1,1]) {
    const hip=mammalX+side*s*0.2, shoulder=mammalX-side*s*0.22;
    curve(ctx,shoulder,y+s*0.02,shoulder-side*s*0.05,y+s*0.12,shoulder-side*s*0.04,y+s*0.19,shoulder-side*s*0.1,y+s*0.23,w,0.011);
    curve(ctx,hip,y+s*0.02,hip+side*s*0.05,y+s*0.12,hip+side*s*0.07,y+s*0.19,hip+side*s*0.12,y+s*0.23,w,0.011);
  }
  for(let i=0;i<5;i++) segment(ctx,mammalX+s*(0.17+i*0.035),y-s*0.08,mammalX+s*(0.18+i*0.035),y-s*0.02,r,0.0035,0.7);
  ctx.restore();

  // Early primate: forward-facing orbit, mobile shoulder and grasping digits.
  ctx.save(); ctx.globalAlpha *= primateAlpha;
  curve(ctx,primateX-s*0.28,y-s*0.02,primateX-s*0.13,y-s*0.28,primateX+s*0.12,y-s*0.2,primateX+s*0.2,y-s*0.02,w,0.017);
  organicPath(ctx,primateX+s*0.23,y-s*0.13,s*0.074,s*0.078,w,0.008,0,0.95,0.02);
  organicPath(ctx,primateX+s*0.27,y-s*0.14,s*0.028,s*0.029,r,0.006,0,0.9,0.02);
  curve(ctx,primateX-s*0.25,y,primateX-s*0.35,y+s*0.05,primateX-s*0.42,y+s*0.08,primateX-s*0.46,y+s*0.02,r,0.006);
  // Long forelimb reaches to a branch; five digits close around it.
  curve(ctx,primateX-s*0.14,y-s*0.02,primateX-s*0.34,y-s*0.2,primateX-s*0.42,y-s*0.34,primateX-s*0.58,y-s*0.28,w,0.012);
  curve(ctx,primateX-s*0.58,y-s*0.28,primateX-s*0.62,y-s*0.33,primateX-s*0.66,y-s*0.35,primateX-s*0.68,y-s*0.3,r,0.005);
  for(let d=0;d<4;d++) curve(ctx,primateX-s*0.58,y-s*0.28,primateX-s*0.64,y-s*(0.2+d*0.02),primateX-s*(0.68+d*0.02),y-s*(0.2+d*0.03),primateX-s*(0.69+d*0.02),y-s*(0.27+d*0.02),w,0.004);
  curve(ctx,primateX+s*0.02,y+s*0.03,primateX+s*0.15,y+s*0.18,primateX+s*0.24,y+s*0.25,primateX+s*0.4,y+s*0.2,w,0.012);
  for(let d=0;d<4;d++) curve(ctx,primateX+s*0.4,y+s*0.2,primateX+s*(0.45+d*0.015),y+s*(0.16+d*0.02),primateX+s*(0.5+d*0.02),y+s*(0.14+d*0.025),primateX+s*(0.52+d*0.02),y+s*(0.2+d*0.025),r,0.004);
  ctx.restore();

  // Hominin: reoriented trunk, broad pelvis and long lower limb with a foot.
  ctx.save(); ctx.globalAlpha *= homininAlpha;
  organicPath(ctx,homininX,y-s*0.46,s*0.085,s*0.095,w,0.009,0,1,0.02);
  curve(ctx,homininX-s*0.025,y-s*0.36,homininX-s*0.09,y-s*0.2,homininX-s*0.1,y-s*0.04,homininX-s*0.075,y+s*0.1,w,0.016);
  curve(ctx,homininX+s*0.025,y-s*0.36,homininX+s*0.09,y-s*0.2,homininX+s*0.1,y-s*0.04,homininX+s*0.075,y+s*0.1,w,0.016);
  curve(ctx,homininX-s*0.075,y+s*0.1,homininX-s*0.14,y+s*0.16,homininX-s*0.13,y+s*0.23,homininX,y+s*0.23,w,0.013);
  curve(ctx,homininX,y+s*0.23,homininX+s*0.13,y+s*0.23,homininX+s*0.14,y+s*0.16,homininX+s*0.075,y+s*0.1,w,0.013);
  // Arms are shorter relative to the lower limbs.
  curve(ctx,homininX-s*0.09,y-s*0.28,homininX-s*0.2,y-s*0.1,homininX-s*0.2,y+s*0.02,homininX-s*0.19,y+s*0.12,w,0.01);
  curve(ctx,homininX+s*0.09,y-s*0.28,homininX+s*0.2,y-s*0.1,homininX+s*0.2,y+s*0.02,homininX+s*0.19,y+s*0.12,w,0.01);
  curve(ctx,homininX-s*0.05,y+s*0.21,homininX-s*0.1,y+s*0.39,homininX-s*0.09,y+s*0.59,homininX-s*0.14,y+s*0.8,w,0.017);
  curve(ctx,homininX+s*0.05,y+s*0.21,homininX+s*0.1,y+s*0.39,homininX+s*0.09,y+s*0.59,homininX+s*0.14,y+s*0.8,w,0.017);
  curve(ctx,homininX-s*0.14,y+s*0.8,homininX-s*0.06,y+s*0.79,homininX+s*0.02,y+s*0.82,homininX+s*0.1,y+s*0.81,r,0.008);
  curve(ctx,homininX+s*0.14,y+s*0.8,homininX+s*0.2,y+s*0.79,homininX+s*0.24,y+s*0.82,homininX+s*0.29,y+s*0.81,r,0.008);
  ctx.restore();

  // Measured progression connectors and annotations.
  curve(ctx,mammalX+s*0.58,y+s*0.34, x-size*0.48,y+s*0.4, x-size*0.34,y+s*0.4, primateX-s*0.68,y+s*0.34,w,0.005,primateAlpha*0.7);
  curve(ctx,primateX+s*0.52,y+s*0.34, x+size*0.42,y+s*0.4, x+size*0.52,y+s*0.4, homininX-s*0.3,y+s*0.34,w,0.005,homininAlpha*0.7);
  caption(ctx,'EARLY MAMMAL',mammalX,y+size*0.38,size*0.023,w,'center',mammalAlpha);
  caption(ctx,'PRIMATE',primateX,y+size*0.38,size*0.023,r,'center',primateAlpha);
  caption(ctx,'HOMININ',homininX,y+size*0.38,size*0.023,r,'center',homininAlpha);
  caption(ctx,'GRASPING DIGITS',primateX,y-size*0.34,size*0.022,w,'center',primateAlpha);
  caption(ctx,'PELVIS + BIPEDAL GAIT',homininX,y+size*0.46,size*0.021,w,'center',homininAlpha);
}
function drawHuman(ctx: G, x: number, y: number, size: number, w: string, r: string, p: number) {
  const resolve = smooth(p);
  const headY = y - size * 0.46;
  organicPath(ctx, x, headY, size * 0.095, size * 0.105, w, 0.012, 0, 1, 0.02);
  curve(ctx, x + size * 0.055, headY + size * 0.015, x + size * 0.105, headY + size * 0.035, x + size * 0.09, headY + size * 0.09, x + size * 0.035, headY + size * 0.1, r, 0.006, 0.9);
  // Neck, rib cage and pelvis remain separately readable in the final anatomical plate.
  curve(ctx, x - size * 0.025, y - size * 0.35, x - size * 0.09, y - size * 0.22, x - size * 0.12, y - size * 0.05, x - size * 0.075, y + size * 0.08, w, 0.019);
  curve(ctx, x + size * 0.025, y - size * 0.35, x + size * 0.09, y - size * 0.22, x + size * 0.12, y - size * 0.05, x + size * 0.075, y + size * 0.08, w, 0.019);
  organicPath(ctx, x, y - size * 0.13, size * 0.13, size * 0.18, r, 0.006, 0, 0.7, 0.02);
  curve(ctx, x - size * 0.075, y + size * 0.08, x - size * 0.14, y + size * 0.12, x - size * 0.12, y + size * 0.2, x, y + size * 0.2, w, 0.014);
  curve(ctx, x, y + size * 0.2, x + size * 0.12, y + size * 0.2, x + size * 0.14, y + size * 0.12, x + size * 0.075, y + size * 0.08, w, 0.014);
  // Arms and legs show a stable upright posture; hips and knees articulate on the beat.
  curve(ctx, x - size * 0.1, y - size * 0.27, x - size * 0.23, y - size * 0.1, x - size * 0.24, y + size * 0.04, x - size * 0.22, y + size * 0.17, w, 0.015);
  curve(ctx, x + size * 0.1, y - size * 0.27, x + size * 0.23, y - size * 0.1, x + size * 0.24, y + size * 0.04, x + size * 0.22, y + size * 0.17, w, 0.015);
  curve(ctx, x - size * 0.05, y + size * 0.18, x - size * 0.13, y + size * 0.38, x - size * 0.12, y + size * 0.56, x - size * 0.17, y + size * 0.77, w, 0.02);
  curve(ctx, x + size * 0.05, y + size * 0.18, x + size * 0.13, y + size * 0.38, x + size * 0.12, y + size * 0.56, x + size * 0.17, y + size * 0.77, w, 0.02);
  segment(ctx, x - size * 0.17, y + size * 0.77, x - size * 0.03, y + size * 0.79, r, 0.009);
  segment(ctx, x + size * 0.17, y + size * 0.77, x + size * 0.03, y + size * 0.79, r, 0.009);
  for (let i = 0; i < 5; i++) segment(ctx, x - size * 0.08 + i * size * 0.04, y - size * 0.18, x - size * 0.06 + i * size * 0.035, y + size * 0.03, r, 0.0035, 0.42);
  if (resolve > 0.5) contourGrowth(ctx, x, y, size * 0.48, w, r, p * 4, resolve * 0.2, 0.22);
}


export function drawLifeSpecimen(ctx: G, stage: number, x: number, y: number, w: string, r: string, p: number, energy: number, phase: number) {
  const s = [0.88,0.92,0.9,1.02,1.16,0.96,1.14,0.95][stage];
  switch (stage) {
    case 0: drawCell(ctx,x,y,s,w,r,p,energy,phase); break;
    case 1: drawSymbiosis(ctx,x,y,s,w,r,p,phase,energy); break;
    case 2: drawColony(ctx,x,y,s,w,r,p,phase); break;
    case 3: drawChordate(ctx,x,y,s,w,r,p,phase); break;
    case 4: drawFish(ctx,x,y,s,w,r,p,phase); break;
    case 5: drawAmniote(ctx,x,y,s,w,r,p); break;
    case 6: drawMammalAndPrimate(ctx,x,y,s,w,r,p); break;
    default: drawHuman(ctx,x,y,s,w,r,p); break;
  }
}
