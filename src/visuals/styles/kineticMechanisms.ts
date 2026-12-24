import type { StyleRenderCtx } from './types';
import { specAt, waveAt } from './types';

/** 277 — Strandbeest Walk: multi-legged articulated mechanical linkage walker */
export function drawTheodolitePrismDance(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale, energyFlux } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const cy = my + h * (0.44 - frame.subPulse * 0.04);
  const legs = Math.round(4 + complexity * 4);
  const scale = Math.min(w, h) * 0.22 * vectorScale;
  const groundY = my + h * 0.8;

  // Ground rail with beat tick marks
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  ctx.beginPath();
  ctx.moveTo(mx, groundY);
  ctx.lineTo(mx + w, groundY);
  for (let i = 0; i < 20; i++) {
    const tx = mx + (((i / 20) - (phase * 0.2) % 1 + 1) % 1) * w;
    ctx.moveTo(tx, groundY);
    ctx.lineTo(tx, groundY + 12 * s);
  }
  ctx.stroke();

  for (let i = 0; i < legs; i++) {
    const crankA = phase * (3.2 + energyFlux * 1.4) + (i / legs) * Math.PI * 2;
    const xBase = cx + (i - (legs - 1) * 0.5) * (scale * 0.44);
    const crankX = xBase + Math.cos(crankA) * scale * 0.28;
    const crankY = cy + Math.sin(crankA) * scale * 0.28;
    const hipX = xBase;
    const hipY = cy + scale * 0.1;
    const kneeX = crankX + (crankX - hipX) * 0.42;
    const kneeY = hipY + scale * 0.56 + Math.sin(crankA) * scale * 0.18;
    const footX = hipX + Math.cos(crankA) * scale * 0.48;
    const footY = Math.min(groundY, kneeY + scale * 0.65);

    const isDown = footY >= groundY - 2 * s;
    ctx.strokeStyle = isDown ? pal.accent : pal.fgHigh;
    ctx.lineWidth = Math.max(2, (isDown ? 3.8 : 2.2) * s);
    ctx.beginPath();
    ctx.moveTo(xBase, cy);
    ctx.lineTo(crankX, crankY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.lineTo(hipX, hipY);
    ctx.lineTo(xBase, cy);
    ctx.stroke();

    ctx.fillStyle = isDown ? pal.accent : pal.fgHigh;
    for (const [px, py] of [[crankX, crankY], [kneeX, kneeY], [footX, footY]]) {
      ctx.beginPath();
      ctx.arc(px, py, 4.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Spine beam
  ctx.fillStyle = frame.subPulse > 0.4 ? pal.accent : pal.fgHigh;
  ctx.fillRect(cx - scale * 1.1, cy - 8 * s, scale * 2.2, 16 * s);
}

/** 278 — Elliptic Gears: interlocking non-circular harmonic gears along red pitch curves */
export function drawMoebiusGearTrain(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const R = Math.min(w, h) * 0.21 * vectorScale * (0.94 + frame.subPulse * 0.1);
  const gears = [
    { x: cx - R * 1.02, y: cy, lobes: 2, dir: 1, teeth: 24 },
    { x: cx + R * 1.02, y: cy, lobes: 2, dir: -1, teeth: 24 },
    { x: cx, y: cy - R * 1.25, lobes: 3, dir: -1, teeth: 18 },
    { x: cx, y: cy + R * 1.25, lobes: 3, dir: 1, teeth: 18 },
  ];

  for (let g = 0; g < gears.length; g++) {
    const gr = gears[g];
    const sp = specAt(frame, g * 0.22);
    const rot = (phase * 0.9 + frame.tonePulse * 0.45) * gr.dir + (g % 2 === 1 ? Math.PI / gr.teeth : 0);
    const e = 0.18 + sp * 0.22 + frame.subPulse * 0.08;
    ctx.strokeStyle = g < 2 ? pal.fgHigh : pal.accent;
    ctx.lineWidth = Math.max(1.8, 2.6 * s);
    ctx.beginPath();
    const steps = gr.teeth * 4;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const pitchR = R * 0.78 * (1 + e * Math.cos(a * gr.lobes));
      const tooth = (i % 4 < 2 ? 10 : -4) * s;
      const rr = pitchR + tooth;
      const x = gr.x + Math.cos(a + rot) * rr;
      const y = gr.y + Math.sin(a + rot) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // Red pitch curve inner trace
    ctx.strokeStyle = g < 2 ? pal.accent : pal.fgHigh;
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.beginPath();
    ctx.arc(gr.x, gr.y, R * 0.24, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** 280 — Pantograph Arm: dual-linked drafting arms drawing live stereo Lissajous ink */
export function drawPantographTraceArm(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const rx = Math.min(w, h) * 0.26 * vectorScale * (0.92 + frame.subPulse * 0.16);

  // Live Lissajous target tip driven by phase & stereo audio
  const tx = cx + Math.sin(phase * 2.1 + frame.phaseCorrelation * 1.4) * rx;
  const ty = cy + Math.cos(phase * (3.0 + frame.tonePulse * 0.6)) * rx * 0.85;

  // Blueprint plate trace
  ctx.strokeStyle = pal.fgHigh;
  ctx.lineWidth = Math.max(1.4, 2.2 * s);
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) {
    const u = i / 140;
    const t = phase * 2.1 - u * 4.5;
    const t2 = phase * 3.0 - u * 4.5 * (3 / 2.1);
    const px = cx + Math.sin(t + waveAt(frame.leftTime, u) * 0.6) * rx;
    const py = cy + Math.cos(t2 + waveAt(frame.rightTime, u) * 0.6) * rx * 0.85;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Dual shoulder anchor arms
  const anchors = [[mx + w * 0.14, my + h * 0.84], [mx + w * 0.86, my + h * 0.84]];
  for (const [ax, ay] of anchors) {
    const midX = (ax + tx) * 0.5 + (ax < cx ? -42 : 42) * s;
    const midY = (ay + ty) * 0.5 - 56 * s;
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(3, 5 * s);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(midX, midY);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(ax, ay, 8 * s, 0, Math.PI * 2);
    ctx.arc(midX, midY, 6 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Red stylus nib
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(tx, ty, (7 + frame.subPulse * 7) * s, 0, Math.PI * 2);
  ctx.fill();
}

/** 281 — Aperture Blades: 12 curved camera iris blades twisting open/shut on sub bass */
export function drawCaliperIrisShutter(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const outerR = Math.min(w, h) * 0.38 * vectorScale;
  const blades = 12;
  const aperture = 0.18 + (0.5 + 0.5 * Math.sin(phase * 1.4)) * 0.2 + frame.subPulse * 0.3 + frame.clickPulse * 0.12;

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.translate(cx, cy);

  // Outer lens barrel
  ctx.strokeStyle = pal.fgHigh;
  ctx.lineWidth = Math.max(2, 4 * s);
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.stroke();

  // Inner red optical sensor core
  ctx.fillStyle = frame.subPulse > 0.3 ? pal.accent : pal.fgHigh;
  ctx.beginPath();
  ctx.arc(0, 0, outerR * Math.max(0.08, aperture * 0.45), 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + phase * 0.22;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? pal.fgHigh : pal.bg;
    ctx.strokeStyle = i % 3 === 0 ? pal.accent : pal.fgHigh;
    ctx.lineWidth = Math.max(1.4, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(outerR * aperture, -outerR * 0.08);
    ctx.lineTo(outerR * 1.08, -outerR * 0.56);
    ctx.lineTo(outerR * 1.08, outerR * 0.38);
    ctx.lineTo(outerR * aperture, outerR * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** 283 — Acoustic Levitation: ultrasonic emitter arcs trapping droplets at wave nodes */
export function drawAcousticLevitator(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const emitters = Math.max(4, Math.round((5 + complexity * 4) / Math.max(0.65, vectorScale)));
  const nodes = 7;

  // Top & bottom ultrasonic emitter transducer arrays
  for (let e = 0; e < emitters; e++) {
    const x = mx + ((e + 0.5) / emitters) * w;
    const sp = specAt(frame, e / emitters);
    ctx.fillStyle = sp > 0.44 || frame.subPulse > 0.55 ? pal.accent : pal.fgHigh;
    ctx.fillRect(x - 16 * s, my + 8 * s, 32 * s, 14 * s);
    ctx.fillRect(x - 16 * s, my + h - 22 * s, 32 * s, 14 * s);

    // Standing pressure arcs
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (let k = 1; k <= nodes; k++) {
      const y = my + (k / (nodes + 1)) * h;
      const wobble = Math.sin(phase * 4.5 + k + e * 0.6) * (6 + sp * 20 + frame.tonePulse * 12) * s;
      ctx.beginPath();
      ctx.moveTo(x - 24 * s, y + wobble * 0.3);
      ctx.quadraticCurveTo(x, y - wobble, x + 24 * s, y + wobble * 0.3);
      ctx.stroke();

      // Levitated acoustic droplet at every pressure node
      const dr = (4 + sp * 11 + (k % 2 === 0 ? frame.subPulse * 7 : frame.clickPulse * 5)) * s;
      ctx.fillStyle = k === Math.ceil(nodes / 2) || sp > 0.5 || frame.subPulse > 0.58 ? pal.accent : pal.fgHigh;
      ctx.beginPath();
      ctx.ellipse(x, y, dr * 1.45, dr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
