import { C, PixelCtx, arrow, cubicPixels, ditherEllipse, dot, ellipse, label, line, panel, poly, rect, ring } from './lifeSimulationPixelPrimitives';

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

function drawFlagellum(ctx: PixelCtx, x: number, y: number, length: number, phase: number): void {
  const points: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    points.push([x + length * t, y + Math.sin(t * 5.8 + phase) * (4 + t * 7)]);
  }
  for (let i = 1; i < points.length; i++) line(ctx, points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], C.mint, 2);
  line(ctx, x, y, x + 4, y - 2, C.cream);
}

function drawBacterium(ctx: PixelCtx, cx: number, cy: number, rx: number, ry: number, phase: number, energy: number): void {
  ring(ctx, cx, cy, rx + 4, ry + 4, 3, C.ink, C.teal0);
  ring(ctx, cx, cy, rx, ry, 3, C.mint, C.teal1);
  ditherEllipse(ctx, cx, cy, rx - 3, ry - 3, [C.teal0, C.teal2, C.mint], 0.46);
  ellipse(ctx, cx - rx * 0.18, cy - ry * 0.18, rx * 0.56, ry * 0.56, C.teal2);
  // Nucleoid is a coiled chromosome, not a nucleus.
  for (let i = 0; i < 5; i++) {
    const x = cx - rx * 0.35 + i * rx * 0.15;
    cubicPixels(ctx, [x, cy], [x - 7, cy - 12 + i], [x + 8, cy + 10 - i], [x + 4, cy - 2], C.blue0, 2);
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.399;
    const x = cx + Math.cos(a) * rx * (0.22 + (i % 3) * 0.12);
    const y = cy + Math.sin(a) * ry * (0.2 + (i % 4) * 0.1);
    dot(ctx, x, y, i % 4 === 0 ? C.orange : C.cream, i % 5 === 0 ? 3 : 2);
  }
  ring(ctx, cx + rx * 0.48, cy - ry * 0.22, rx * 0.13, ry * 0.20, 2, C.gold1, C.gold0);
  // Pili are short surface appendages; the flagellum is a single motile filament.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + phase * 0.07;
    line(ctx, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, cx + Math.cos(a) * (rx + 7), cy + Math.sin(a) * (ry + 7), C.mint);
  }
  drawFlagellum(ctx, cx + rx * 0.86, cy + ry * 0.15, rx * 0.88, phase);
  if (energy > 0.72) dot(ctx, cx - rx * 0.55, cy - ry * 0.48, C.white, 3);
}

function drawCellOrigin(ctx: PixelCtx, cx: number, cy: number, size: number, p: number, phase: number, energy: number): void {
  const split = smooth((p - 0.34) / 0.66);
  if (p < 0.34) {
    drawBacterium(ctx, cx, cy, size * 0.72, size * 0.48, phase, energy);
    label(ctx, 'PROKARYOTIC CELL', cx, cy + size * 0.72, 8, C.mint, 'center');
    return;
  }
  const separation = split * size * 0.72;
  drawBacterium(ctx, cx - separation * 0.42, cy, size * (0.68 - split * 0.12), size * (0.47 - split * 0.08), phase, energy);
  drawBacterium(ctx, cx + separation * 0.42, cy, size * (0.68 - split * 0.12), size * (0.47 - split * 0.08), phase + 0.8, energy);
  if (split < 0.82) {
    line(ctx, cx, cy - size * 0.34, cx, cy + size * 0.34, C.gold1, 3);
    line(ctx, cx - 3, cy - size * 0.24, cx - 3, cy + size * 0.24, C.cream, 1);
  }
  label(ctx, split > 0.72 ? 'DAUGHTER CELLS' : 'CHROMOSOME REPLICATION', cx, cy + size * 0.72, 8, C.mint, 'center');
}

function drawMitochondrion(ctx: PixelCtx, x: number, y: number, w: number, h: number): void {
  ring(ctx, x, y, w / 2, h / 2, 3, C.orange, C.gold0);
  ring(ctx, x, y, w / 2 - 5, h / 2 - 4, 2, C.cream, C.red);
  for (let i = 0; i < 4; i++) {
    const xx = x - w * 0.31 + i * w * 0.2;
    cubicPixels(ctx, [xx, y - h * 0.17], [xx - 4, y - h * 0.37], [xx + 5, y + h * 0.3], [xx + 1, y + h * 0.12], C.cream, 2);
  }
}

function drawEndosymbiosis(ctx: PixelCtx, cx: number, cy: number, size: number, p: number, phase: number): void {
  const hostX = cx - size * 0.08, hostY = cy;
  ring(ctx, hostX, hostY, size * 0.78, size * 0.61, 5, C.mint, C.teal0);
  ditherEllipse(ctx, hostX, hostY, size * 0.70, size * 0.53, [C.teal0, C.teal1, C.teal2], 0.40);
  ring(ctx, hostX - size * 0.14, hostY - size * 0.08, size * 0.22, size * 0.25, 3, C.blue1, C.blue0);
  label(ctx, 'HOST CELL', hostX - size * 0.1, hostY - size * 0.77, 8, C.mint, 'center');
  const enter = 1 - smooth((p - 0.12) / 0.7);
  const partnerX = cx + size * (1.0 - smooth(p) * 0.92);
  const partnerY = cy + Math.sin(phase) * 3;
  if (p < 0.68) {
    drawBacterium(ctx, partnerX, partnerY, size * 0.22, size * 0.15, phase, 0.2);
    if (p > 0.18) {
      // Host membrane wraps around the bacterial partner; the two membranes remain visible.
      cubicPixels(ctx, [hostX + size * 0.55, hostY - size * 0.2], [partnerX + 15, partnerY - 35], [partnerX - 25, partnerY - 35], [partnerX - 18, partnerY], C.mint, 4);
      cubicPixels(ctx, [hostX + size * 0.55, hostY + size * 0.2], [partnerX + 15, partnerY + 35], [partnerX - 25, partnerY + 35], [partnerX - 18, partnerY], C.mint, 4);
    }
  } else {
    drawMitochondrion(ctx, cx + size * 0.22, cy - size * 0.16, size * 0.62, size * 0.30);
    drawMitochondrion(ctx, cx - size * 0.22, cy + size * 0.28, size * 0.47, size * 0.24);
    label(ctx, 'ENDOSYMBIONT → MITOCHONDRION', cx, cy + size * 0.76, 7, C.orange, 'center');
  }
  void enter;
}

function drawMulticellularity(ctx: PixelCtx, cx: number, cy: number, size: number, p: number, phase: number): void {
  const count = Math.round(4 + smooth(p) * 16);
  const outer = size * 0.82, inner = size * 0.26;
  ellipse(ctx, cx, cy, outer, outer * 0.78, C.ink);
  ditherEllipse(ctx, cx, cy, outer * 0.92, outer * 0.70, [C.navy, C.teal0, C.teal1], 0.34);
  for (let i = 0; i < count; i++) {
    const a = i * Math.PI * 2 / count + phase * 0.035;
    const x = cx + Math.cos(a) * outer * 0.72;
    const y = cy + Math.sin(a) * outer * 0.56;
    const cellColor = i % 5 === 0 ? C.orange : i % 3 === 0 ? C.mint : C.teal1;
    ring(ctx, x, y, size * 0.14, size * 0.14, 2, C.cream, cellColor);
    dot(ctx, x - 2, y - 2, C.gold1, 3);
  }
  ellipse(ctx, cx, cy, inner, inner * 0.78, C.navy);
  ellipse(ctx, cx - inner * 0.22, cy - inner * 0.4, inner * 0.45, inner * 0.21, C.blue0);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.25;
    const x = cx + Math.cos(a) * (outer + 7);
    const y = cy + Math.sin(a) * (outer * 0.72 + 5);
    line(ctx, x, y, x + Math.cos(a) * 6, y + Math.sin(a) * 6, C.mint);
  }
  label(ctx, p > 0.65 ? 'HOLLOW MULTICELLULAR BODY' : 'CELL ADHESION + POLARITY', cx, cy + size * 0.92, 8, C.mint, 'center');
}

function drawChordate(ctx: PixelCtx, cx: number, cy: number, size: number, p: number, phase: number): void {
  const headX = cx - size * 0.58, bodyX = cx - size * 0.16, tailX = cx + size * 0.86;
  // A chordate embryo/larva in lateral view, with distinct dorsal and axial structures.
  poly(ctx, [
    [headX - 14, cy - 10], [headX - 6, cy - 23], [headX + 14, cy - 25],
    [headX + 29, cy - 12], [bodyX + 35, cy - 17], [tailX, cy + 6],
    [bodyX + 26, cy + 18], [headX + 18, cy + 14], [headX - 3, cy + 5],
  ], C.teal1, C.ink);
  ellipse(ctx, headX + 8, cy - 9, 5, 5, C.gold1);
  // Neural tube sits dorsally; notochord lies below it along the midline.
  rect(ctx, headX + 25, cy - 26, size * 1.18, 5, C.blue1);
  rect(ctx, headX + 25, cy - 15, size * 1.18, 4, C.orange);
  for (let i = 0; i < 8; i++) {
    const x = headX + 38 + i * size * 0.12;
    const yy = cy - 3 + Math.sin(phase + i * 0.3) * 1.5;
    line(ctx, x, yy - 10, x, yy + 10, C.mint, 3);
  }
  // Paired somites flank the axial structures.
  for (let i = 0; i < 7; i++) {
    const x = headX + 40 + i * size * 0.115;
    ring(ctx, x, cy + 8, 5, 6, 2, C.gold1, C.gold0);
  }
  line(ctx, headX + 20, cy + 19, tailX - 5, cy + 19, C.cream, 3);
  label(ctx, 'DORSAL NEURAL TUBE', cx, cy - size * 0.7, 8, C.blue1, 'center');
  label(ctx, 'NOTOCHORD + SOMITES', cx, cy + size * 0.67, 8, C.orange, 'center');
}

function drawBone(ctx: PixelCtx, x1: number, y1: number, x2: number, y2: number, thickness: number, color = C.cream): void {
  line(ctx, x1, y1, x2, y2, color, thickness);
  ellipse(ctx, x1, y1, thickness * 0.95, thickness * 0.95, C.pale);
  ellipse(ctx, x2, y2, thickness * 0.95, thickness * 0.95, C.pale);
}

function drawFinAndLimb(ctx: PixelCtx, cx: number, cy: number, size: number, p: number): void {
  const leftX = cx - size * 0.47, rightX = cx + size * 0.48;
  const humerus = smooth(p / 0.2);
  const paired = smooth((p - 0.18) / 0.24);
  const wrist = smooth((p - 0.42) / 0.2);
  const digits = smooth((p - 0.62) / 0.38);
  label(ctx, 'LOBE FIN', leftX, cy - size * 0.7, 8, C.mint, 'center');
  label(ctx, 'TETRAPOD LIMB', rightX, cy - size * 0.7, 8, C.gold1, 'center');
  ellipse(ctx, leftX, cy, size * 0.34, size * 0.57, C.teal0);
  ellipse(ctx, rightX, cy, size * 0.30, size * 0.54, C.teal0);
  // Lobe-fin endpoint: a robust proximal element, paired distal bones and many radials.
  drawBone(ctx, leftX - 5, cy - size * 0.12, leftX + size * 0.04, cy + size * 0.18, 7, C.orange);
  drawBone(ctx, leftX + size * 0.04, cy + size * 0.18, leftX - size * 0.13, cy + size * 0.43, 5, C.cream);
  drawBone(ctx, leftX + size * 0.08, cy + size * 0.18, leftX + size * 0.25, cy + size * 0.40, 5, C.cream);
  for (let i = 0; i < 7; i++) {
    const startX = leftX - size * 0.13 + i * size * 0.06;
    line(ctx, startX, cy + size * 0.39, leftX - size * 0.28 + i * size * 0.09, cy + size * 0.76, C.mint, 2);
  }
  // Transitional tetrapod limb: each skeletal region appears in sequence.
  ctx.save();
  ctx.globalAlpha *= 0.18 + humerus * 0.82;
  drawBone(ctx, rightX - 5, cy - size * 0.23, rightX + size * 0.02, cy + size * 0.08, 7, C.orange);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= paired;
  drawBone(ctx, rightX + size * 0.02, cy + size * 0.08, rightX - size * 0.12, cy + size * 0.38, 4, C.cream);
  drawBone(ctx, rightX + size * 0.07, cy + size * 0.08, rightX + size * 0.23, cy + size * 0.36, 4, C.cream);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= wrist;
  for (let i = 0; i < 5; i++) {
    const wx = rightX - size * 0.12 + i * size * 0.055;
    ellipse(ctx, wx, cy + size * 0.40, 3, 3, C.gold1);
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= digits;
  for (let i = 0; i < 5; i++) {
    const sx = rightX - size * 0.14 + i * size * 0.07;
    const spread = (i - 2) * 5;
    const length = size * (0.19 + (2 - Math.abs(i - 2)) * 0.025);
    drawBone(ctx, sx, cy + size * 0.43, sx + spread, cy + size * 0.43 + length, 3, C.pale);
    drawBone(ctx, sx + spread, cy + size * 0.43 + length, sx + spread * 1.5, cy + size * 0.43 + length + size * 0.08, 2, C.pale);
  }
  ctx.restore();
  arrow(ctx, cx - 5, cy + size * 0.82, cx + 5, cy + size * 0.82, C.gold1);
  const stepName = p < 0.2 ? 'PROXIMAL ELEMENT' : p < 0.42 ? 'PAIRED DISTAL BONES' : p < 0.62 ? 'WRIST / CARPALS' : 'METACARPALS + DIGITS';
  label(ctx, stepName, cx, cy + size * 0.91, 7, C.cream, 'center');
}

function drawAmniote(ctx: PixelCtx, cx: number, cy: number, size: number, p: number): void {
  const eggX = cx - size * 0.35, eggY = cy;
  const chorion = smooth(p / 0.36), allantois = smooth((p - 0.24) / 0.36);
  ring(ctx, eggX, eggY, size * 0.52, size * 0.70, 5, C.cream, C.gold0);
  ctx.save();
  ctx.globalAlpha *= 0.18 + chorion * 0.82;
  ring(ctx, eggX, eggY, size * 0.43, size * 0.61, 2, C.orange, C.navy);
  ditherEllipse(ctx, eggX, eggY, size * 0.40, size * 0.58, [C.navy, C.blue0, C.blue1], 0.30);
  ctx.restore();
  ellipse(ctx, eggX - size * 0.05, eggY + size * 0.25, size * 0.27, size * 0.19, C.gold1);
  // The amnion closes around the embryo; the chorion and allantois appear in sequence.
  ctx.save();
  ctx.globalAlpha *= smooth((p - 0.08) / 0.4);
  ring(ctx, eggX + size * 0.03, eggY - size * 0.03, size * 0.24, size * 0.30, 2, C.blue1, C.navy2);
  poly(ctx, [
    [eggX - size * 0.13, eggY - size * 0.12], [eggX - size * 0.05, eggY - size * 0.22],
    [eggX + size * 0.11, eggY - size * 0.14], [eggX + size * 0.10, eggY + size * 0.08],
    [eggX - size * 0.07, eggY + size * 0.13],
  ], C.mint, C.ink);
  ctx.restore();
  if (allantois > 0.1) {
    ctx.save();
    ctx.globalAlpha *= allantois;
    cubicPixels(ctx, [eggX - size * 0.12, eggY + size * 0.08], [eggX - size * 0.28, eggY + size * 0.24], [eggX + size * 0.28, eggY + size * 0.36], [eggX + size * 0.3, eggY + size * 0.08], C.orange, 2);
    ctx.restore();
  }
  label(ctx, 'AMNION / CHORION', eggX, cy + size * 0.86, 7, C.mint, 'center');

  const skullX = cx + size * 0.45, skullY = cy + 1;
  const skullReveal = smooth((p - 0.22) / 0.48);
  ctx.save();
  ctx.globalAlpha *= skullReveal;
  label(ctx, 'SKULL WINDOWS', skullX, cy - size * 0.72, 8, C.cream, 'center');
  for (let i = 0; i < 2; i++) {
    const x = skullX + (i - 0.5) * size * 0.58;
    ring(ctx, x, skullY, size * 0.26, size * 0.18, 2, C.pale, C.teal0);
    ellipse(ctx, x - size * 0.19, skullY + size * 0.08, size * 0.13, size * 0.05, C.ink);
    ellipse(ctx, x + size * 0.03, skullY - size * 0.01, size * 0.07, size * 0.07, C.ink);
    ellipse(ctx, x + size * 0.10, skullY + size * 0.03, size * 0.055, size * 0.055, C.ink);
    const openingReveal = smooth((p - 0.42) / 0.4);
    ctx.save();
    ctx.globalAlpha *= openingReveal;
    if (i === 0) ellipse(ctx, x + size * 0.08, skullY + size * 0.02, size * 0.07, size * 0.07, C.orange);
    else {
      ellipse(ctx, x + size * 0.08, skullY - size * 0.13, size * 0.06, size * 0.06, C.orange);
      ellipse(ctx, x + size * 0.18, skullY + size * 0.04, size * 0.05, size * 0.05, C.orange);
    }
    ctx.restore();
    label(ctx, i === 0 ? 'SYNAPSID' : 'DIAPSID', x, skullY + size * 0.26, 7, i === 0 ? C.orange : C.blue1, 'center');
  }
  ctx.restore();
  label(ctx, p > 0.62 ? 'SAUROPSID / SYNAPSID DIVERGENCE' : 'EXTRAEMBRYONIC MEMBRANES', cx, cy + size * 1.02, 7, C.gold1, 'center');
}

function drawMammalSkull(ctx: PixelCtx, x: number, y: number, s: number): void {
  ring(ctx, x, y, s * 0.52, s * 0.35, 3, C.cream, C.teal1);
  ellipse(ctx, x + s * 0.28, y + s * 0.18, s * 0.21, s * 0.09, C.gold0);
  ellipse(ctx, x - s * 0.08, y - s * 0.08, s * 0.13, s * 0.13, C.blue0);
  for (let i = 0; i < 5; i++) poly(ctx, [
    [x + s * 0.10 + i * 4, y + s * 0.10], [x + s * 0.13 + i * 4, y + s * 0.02],
    [x + s * 0.16 + i * 4, y + s * 0.12],
  ], C.white);
  line(ctx, x - s * 0.2, y + s * 0.29, x + s * 0.36, y + s * 0.29, C.orange, 3);
}

function drawPrimateHand(ctx: PixelCtx, x: number, y: number, s: number, phase: number): void {
  poly(ctx, [[x - 13, y + 16], [x - 16, y - 8], [x - 8, y - 16], [x + 7, y - 16], [x + 15, y - 4], [x + 12, y + 17]], C.gold0, C.cream);
  for (let i = 0; i < 4; i++) {
    const xx = x - 10 + i * 6;
    const reach = 23 + Math.round(Math.sin(phase + i) * 2);
    line(ctx, xx, y - 12, xx - 2, y - reach, C.mint, 4);
    line(ctx, xx - 2, y - reach, xx + 1, y - reach - 5, C.cream, 2);
  }
  // Opposable thumb crosses the palm instead of extending parallel to the fingers.
  line(ctx, x + 10, y + 4, x + 24, y + 13, C.orange, 5);
  line(ctx, x + 24, y + 13, x + 18, y + 20, C.cream, 3);
  ellipse(ctx, x, y, 3, 3, C.white);
}

function drawPelvisAndFoot(ctx: PixelCtx, x: number, y: number, s: number): void {
  poly(ctx, [
    [x - s * 0.33, y - s * 0.22], [x - s * 0.48, y - s * 0.02], [x - s * 0.38, y + s * 0.22],
    [x - s * 0.12, y + s * 0.27], [x, y + s * 0.12], [x + s * 0.12, y + s * 0.27],
    [x + s * 0.38, y + s * 0.22], [x + s * 0.48, y - s * 0.02], [x + s * 0.33, y - s * 0.22],
  ], C.gold0, C.cream);
  line(ctx, x, y + s * 0.12, x, y + s * 0.48, C.orange, 4);
  for (const side of [-1, 1]) {
    const hipX = x + side * s * 0.26;
    drawBone(ctx, hipX, y + s * 0.18, x + side * s * 0.17, y + s * 0.72, 6, C.cream);
    ellipse(ctx, x + side * s * 0.17, y + s * 0.72, 5, 5, C.orange);
  }
  // Foot arch and forward-pointing toes.
  line(ctx, x + s * 0.17, y + s * 0.72, x + s * 0.34, y + s * 0.82, C.cream, 4);
  cubicPixels(ctx, [x + s * 0.16, y + s * 0.82], [x + s * 0.24, y + s * 0.72], [x + s * 0.36, y + s * 0.73], [x + s * 0.42, y + s * 0.83], C.orange, 2);
}

function drawMammalPrimateHominin(ctx: PixelCtx, cx: number, cy: number, size: number, p: number, phase: number): void {
  const cards = [
    { x: cx - size * 0.72, name: 'EARLY MAMMAL' },
    { x: cx, name: 'PRIMATE' },
    { x: cx + size * 0.72, name: 'HOMININ' },
  ];
  const active = p < 0.34 ? 0 : p < 0.68 ? 1 : 2;
  const alphaScale = size / 90;
  for (let i = 0; i < cards.length; i++) {
    const x = cards[i].x, isActive = i === active;
    panel(ctx, x - size * 0.31, cy - size * 0.57, size * 0.62, size * 1.35);
    if (isActive) rect(ctx, x - size * 0.28, cy - size * 0.54, size * 0.56, 3, C.orange);
    if (i === 0) drawMammalSkull(ctx, x, cy, size * 0.45);
    else if (i === 1) drawPrimateHand(ctx, x, cy, size * 0.65, phase);
    else drawPelvisAndFoot(ctx, x, cy - 3, size * 0.57);
    label(ctx, cards[i].name, x, cy + size * 0.64, 6, isActive ? C.orange : C.mint, 'center');
    if (i < 2) arrow(ctx, x + size * 0.34, cy - size * 0.03, x + size * 0.39, cy - size * 0.03, C.gold1);
  }
  const note = active === 0 ? 'JAW + DIFFERENTIATED TEETH' : active === 1 ? 'GRASPING HAND + MOBILE SHOULDER' : 'BROAD PELVIS + BIPEDAL FOOT';
  label(ctx, note, cx, cy + size * 0.88, 7, C.cream, 'center');
  void alphaScale;
}

function drawHuman(ctx: PixelCtx, cx: number, cy: number, size: number, p: number, energy: number): void {
  const pulse = 1 + Math.sin(p * 4 + energy) * 0.012;
  const headY = cy - size * 0.74;
  // Silhouette first, then the internal landmarks in a contrasting bone palette.
  ellipse(ctx, cx, headY, size * 0.16 * pulse, size * 0.18 * pulse, C.mint);
  ellipse(ctx, cx + 2, headY - 3, size * 0.12, size * 0.13, C.gold1);
  ditherEllipse(ctx, cx + 2, headY - 3, size * 0.105, size * 0.115, [C.gold0, C.gold1, C.cream], 0.42);
  poly(ctx, [
    [cx - size * 0.12, cy - size * 0.48], [cx - size * 0.27, cy - size * 0.34],
    [cx - size * 0.22, cy + size * 0.10], [cx - size * 0.12, cy + size * 0.25],
    [cx + size * 0.12, cy + size * 0.25], [cx + size * 0.22, cy + size * 0.10],
    [cx + size * 0.27, cy - size * 0.34], [cx + size * 0.12, cy - size * 0.48],
  ], C.teal1, C.ink);
  // Shoulder girdle, arms and hands.
  line(ctx, cx - size * 0.21, cy - size * 0.37, cx + size * 0.21, cy - size * 0.37, C.cream, 5);
  for (const side of [-1, 1]) {
    drawBone(ctx, cx + side * size * 0.18, cy - size * 0.35, cx + side * size * 0.35, cy + size * 0.02, 5, C.pale);
    drawBone(ctx, cx + side * size * 0.35, cy + size * 0.02, cx + side * size * 0.31, cy + size * 0.30, 4, C.cream);
    line(ctx, cx + side * size * 0.31, cy + size * 0.30, cx + side * size * 0.28, cy + size * 0.40, C.gold1, 3);
    drawBone(ctx, cx + side * size * 0.11, cy + size * 0.20, cx + side * size * 0.15, cy + size * 0.66, 6, C.cream);
    ellipse(ctx, cx + side * size * 0.15, cy + size * 0.66, 5, 6, C.orange);
    drawBone(ctx, cx + side * size * 0.15, cy + size * 0.66, cx + side * size * 0.18, cy + size * 1.08, 5, C.pale);
    poly(ctx, [
      [cx + side * size * 0.18 - 9, cy + size * 1.08], [cx + side * size * 0.18 + 13, cy + size * 1.08],
      [cx + side * size * 0.18 + 19, cy + size * 1.14], [cx + side * size * 0.18 - 13, cy + size * 1.14],
    ], C.cream, C.ink);
  }
  // Rib cage, vertebral column and broad pelvis.
  for (let i = 0; i < 6; i++) {
    const y = cy - size * 0.31 + i * size * 0.075;
    cubicPixels(ctx, [cx, y], [cx - size * 0.25, y - 3], [cx - size * 0.25, y + 7], [cx, y + 8], C.mint, 2);
    cubicPixels(ctx, [cx, y], [cx + size * 0.25, y - 3], [cx + size * 0.25, y + 7], [cx, y + 8], C.mint, 2);
  }
  line(ctx, cx, cy - size * 0.56, cx, cy + size * 0.34, C.gold1, 3);
  poly(ctx, [
    [cx - size * 0.20, cy + size * 0.18], [cx - size * 0.31, cy + size * 0.34],
    [cx - size * 0.19, cy + size * 0.47], [cx, cy + size * 0.38],
    [cx + size * 0.19, cy + size * 0.47], [cx + size * 0.31, cy + size * 0.34],
    [cx + size * 0.20, cy + size * 0.18],
  ], C.gold0, C.cream);
  label(ctx, p < 0.42 ? 'BIPEDAL BODY PLAN' : 'HOMO SAPIENS', cx, cy + size * 1.23, 8, C.orange, 'center');
  void energy;
}

export function drawLifeSpecimen(ctx: PixelCtx, stage: number, cx: number, cy: number, size: number, progress: number, phase: number, energy: number): void {
  switch (stage) {
    case 0: drawCellOrigin(ctx, cx, cy, size, progress, phase, energy); break;
    case 1: drawEndosymbiosis(ctx, cx, cy, size, progress, phase); break;
    case 2: drawMulticellularity(ctx, cx, cy, size, progress, phase); break;
    case 3: drawChordate(ctx, cx, cy, size, progress, phase); break;
    case 4: drawFinAndLimb(ctx, cx, cy, size, progress); break;
    case 5: drawAmniote(ctx, cx, cy, size, progress); break;
    case 6: drawMammalPrimateHominin(ctx, cx, cy, size, progress, phase); break;
    default: drawHuman(ctx, cx, cy, size, progress, energy); break;
  }
}

export function drawEvidencePanel(ctx: PixelCtx, x: number, y: number, w: number, h: number, stage: number, progress: number): void {
  panel(ctx, x, y, w, h, 'STRUCTURE / EVIDENCE');
  const cx = x + w * 0.52, cy = y + h * 0.55, usable = Math.min(w, h);
  if (stage === 0) {
    ring(ctx, cx - usable * 0.15, cy, usable * 0.19, usable * 0.16, 3, C.mint, C.teal1);
    cubicPixels(ctx, [cx - usable * 0.25, cy], [cx - usable * 0.15, cy - 16], [cx + usable * 0.08, cy + 16], [cx + usable * 0.22, cy - 2], C.gold1, 2);
    for (let i = 0; i < 8; i++) dot(ctx, cx + usable * 0.04 + (i % 4) * 4, cy - 10 + Math.floor(i / 4) * 14, C.cream, 2);
    label(ctx, 'MEMBRANE / DNA / RIBOSOMES', cx, y + h - 15, 6, C.mint, 'center');
  } else if (stage === 1) {
    ring(ctx, cx, cy - 5, usable * 0.25, usable * 0.14, 3, C.orange, C.gold0);
    for (let i = 0; i < 4; i++) line(ctx, cx - 12 + i * 8, cy - 8, cx - 10 + i * 7, cy + 1, C.cream, 2);
    label(ctx, 'DOUBLE MEMBRANE + CRISTAE', cx, y + h - 15, 6, C.orange, 'center');
  } else if (stage === 2) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ellipse(ctx, cx + Math.cos(a) * usable * 0.20, cy + Math.sin(a) * usable * 0.14, 5, 5, i % 3 ? C.teal2 : C.orange);
    }
    ellipse(ctx, cx, cy, usable * 0.11, usable * 0.08, C.navy);
    label(ctx, 'ADHESION / POLARITY / LUMEN', cx, y + h - 15, 6, C.mint, 'center');
  } else if (stage === 3) {
    rect(ctx, x + 16, cy - 18, w - 32, 5, C.blue1);
    rect(ctx, x + 16, cy - 7, w - 32, 4, C.orange);
    for (let i = 0; i < 6; i++) rect(ctx, x + 24 + i * Math.max(8, (w - 56) / 6), cy + 4, 5, 10, C.gold1);
    label(ctx, 'NEURAL TUBE / NOTOCHORD / SOMITES', cx, y + h - 15, 6, C.cream, 'center');
  } else if (stage === 4) {
    const left = x + w * 0.3, right = x + w * 0.68;
    drawBone(ctx, left - 10, cy - 16, left + 4, cy + 2, 4, C.orange);
    drawBone(ctx, left + 4, cy + 2, left - 4, cy + 18, 3);
    drawBone(ctx, right - 6, cy - 16, right + 2, cy + 2, 4, C.orange);
    drawBone(ctx, right + 2, cy + 2, right - 5, cy + 16, 3);
    for (let i = 0; i < 4; i++) line(ctx, right - 8 + i * 5, cy + 15, right - 12 + i * 9, cy + 28, C.cream, 2);
    label(ctx, 'HUMERUS → RADIUS / ULNA → DIGITS', cx, y + h - 15, 6, C.orange, 'center');
  } else if (stage === 5) {
    ring(ctx, cx - 22, cy, 17, 23, 3, C.cream, C.gold0);
    ellipse(ctx, cx - 22, cy + 9, 9, 6, C.orange);
    for (let i = 0; i < 2; i++) {
      const sx = cx + 16 + i * 26;
      ellipse(ctx, sx, cy - 2, 10, 7, C.teal1);
      ellipse(ctx, sx + 2, cy, 3, 3, C.orange);
    }
    label(ctx, 'AMNION / CHORION / SKULL FENESTRAE', cx, y + h - 15, 6, C.cream, 'center');
  } else if (stage === 6) {
    drawMammalSkull(ctx, cx - 24, cy - 2, usable * 0.20);
    drawPrimateHand(ctx, cx + 22, cy + 9, usable * 0.32, progress * 6);
    label(ctx, 'JAW / GRASP / PELVIS / FOOT', cx, y + h - 15, 6, C.mint, 'center');
  } else {
    ellipse(ctx, cx, cy - 11, 13, 15, C.mint);
    rect(ctx, cx - 5, cy + 4, 10, 25, C.teal1);
    line(ctx, cx - 14, cy + 8, cx + 14, cy + 8, C.cream, 3);
    line(ctx, cx - 5, cy + 28, cx - 10, cy + 38, C.orange, 3);
    line(ctx, cx + 5, cy + 28, cx + 10, cy + 38, C.orange, 3);
    label(ctx, 'BRAINCASE / PELVIS / ARCHED FOOT', cx, y + h - 15, 6, C.orange, 'center');
  }
  if (progress > 0.8) dot(ctx, x + w - 11, y + 11, C.orange, 3);
}
