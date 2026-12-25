import type { StyleRenderCtx } from './types';
import { specAt, waveAt } from './types';

/** 279 — Zoetrope Drum: spinning slit-shutter wheel animating dancing step frames */
export function drawZoetropeSlotWheel(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const outerR = Math.min(w, h) * 0.38 * vectorScale * (0.94 + frame.subPulse * 0.12);
  const innerR = outerR * 0.72;
  const slots = 16;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(phase * 0.65 + frame.clickPulse * 0.18);

  // Outer drum ring + slits
  ctx.strokeStyle = pal.fgHigh;
  ctx.lineWidth = Math.max(2, 3.2 * s);
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, innerR, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < slots; i++) {
    const a = (i / slots) * Math.PI * 2;
    const sp = specAt(frame, i / slots);
    ctx.save();
    ctx.rotate(a);
    // Shutter slit
    ctx.fillStyle = pal.bg;
    ctx.fillRect(innerR + 4 * s, -5 * s, outerR - innerR - 8 * s, 10 * s);
    ctx.fillStyle = sp > 0.5 ? pal.accent : pal.fgHigh;
    // Animated dancing glyph inside each slot cell
    const danceAng = (i / slots) * Math.PI * 2;
    const gx = innerR * 0.78;
    const gy = Math.sin(danceAng) * 14 * s;
    const gh = (16 + Math.cos(danceAng) * 8 + sp * 16) * s;
    ctx.fillRect(gx - gh * 0.5, gy - 4 * s, gh, 8 * s);
    ctx.fillRect(gx - 4 * s, gy - gh * 0.5, 8 * s, gh);
    ctx.restore();
  }
  ctx.restore();

  // Stationary red viewing aperture slit on right side
  ctx.fillStyle = pal.accent;
  ctx.fillRect(cx + innerR * 0.92, cy - 28 * s, outerR - innerR * 0.85, 4 * s);
  ctx.fillRect(cx + innerR * 0.92, cy + 24 * s, outerR - innerR * 0.85, 4 * s);
}

/** 282 — Jacquard Shuttle: vertical loom threads crossed by horizontal FFT shuttles */
export function drawWavePendulumLoom(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const z = Math.max(0.65, vectorScale);
  const warpN = Math.round((28 + complexity * 22) / z);
  const weftN = Math.round((14 + complexity * 10) / z);

  // Warp vertical threads
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.beginPath();
  for (let i = 0; i < warpN; i++) {
    const x = mx + ((i + 0.5) / warpN) * w;
    ctx.moveTo(x, my);
    ctx.lineTo(x, my + h);
  }
  ctx.stroke();

  // Horizontal stepped weft shuttles weaving over/under warp
  for (let r = 0; r < weftN; r++) {
    const y = my + ((r + 0.5) / weftN) * h;
    const sp = specAt(frame, r / weftN);
    const shuttleX = mx + (((phase * (0.45 + r * 0.03) + r * 0.19 + frame.bytePulse * 0.24) % 1)) * w;
    const weftH = Math.max(3, (h / weftN) * (0.24 + sp * 0.42 + frame.subPulse * 0.14));

    for (let i = 0; i < warpN; i++) {
      if ((i + r) % 2 === 0) continue;
      const x = mx + (i / warpN) * w;
      ctx.fillStyle = Math.abs(x - shuttleX) < w * 0.06 || sp > 0.58 ? pal.accent : pal.fgHigh;
      ctx.fillRect(x, y - weftH * 0.5, w / warpN, weftH);
    }

    // Bright red shuttle carriage head
    ctx.fillStyle = pal.accent;
    ctx.fillRect(shuttleX - 10 * s, y - weftH * 0.8, 20 * s, weftH * 1.6);
  }
}

/** 284 — Epitrochoid Web: chained planetary vectors firing chord envelopes along cusps */
export function drawOrbitsEpitrochoid(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const R = Math.min(w, h) * 0.26 * vectorScale;
  const pts = Math.round(90 + complexity * 60);
  const k = 3 + Math.floor((phase * 0.25 + frame.bytePulse * 2 + (frame.subPulse > 0.6 ? 1 : 0)) % 5);
  const r2 = R * (0.34 + frame.subEnergy * 0.18 + frame.subPulse * 0.12);

  const trace: Array<[number, number]> = [];
  for (let i = 0; i < pts; i++) {
    const t = (i / pts) * Math.PI * 2;
    const x = cx + Math.cos(t + phase * 0.2) * R + Math.cos(t * k - phase * 0.8) * r2;
    const y = cy + Math.sin(t + phase * 0.2) * R + Math.sin(t * k - phase * 0.8) * r2;
    trace.push([x, y]);
  }

  // Chord envelope connecting offset phases
  const whiteP = new Path2D();
  const redP = new Path2D();
  const stride = Math.round(pts * 0.34);
  for (let i = 0; i < pts; i++) {
    const [x1, y1] = trace[i];
    const [x2, y2] = trace[(i + stride) % pts];
    if (i % 5 === 0) {
      redP.moveTo(x1, y1);
      redP.lineTo(x2, y2);
    } else {
      whiteP.moveTo(x1, y1);
      whiteP.lineTo(x2, y2);
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke(whiteP);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.stroke(redP);
}

/** 285 — Penta-Prism Fold: 5-band spectral waves folded diagonally through slabs */
export function drawSplitMirrorPrism(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, vectorScale } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const slabs = 5;
  const sw = w / slabs;

  for (let k = 0; k < slabs; k++) {
    const x0 = mx + k * sw;
    const sp = specAt(frame, k / slabs);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0, my);
    ctx.lineTo(x0 + sw + 2, my);
    ctx.lineTo(x0 + sw + 2, my + h);
    ctx.lineTo(x0, my + h);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = (k % 2 === 1 && sp > 0.48) || (k === 2 && frame.subPulse > 0.58) ? pal.accent : pal.bg;
    ctx.fillRect(x0, my, sw, h);

    // Folded spectral wave slab rotated alternately
    ctx.translate(x0 + sw * 0.5, my + h * 0.5);
    ctx.rotate((k % 2 === 0 ? 1 : -1) * (0.4 + Math.sin(phase * 0.7 + k) * 0.28 + frame.phaseCorrelation * 0.22));
    const lines = 12;
    for (let i = 0; i < lines; i++) {
      const ly = ((i - lines * 0.5) / lines) * h * 0.8 * vectorScale;
      ctx.strokeStyle = i === Math.floor(lines / 2) ? pal.accent : pal.fgHigh;
      ctx.lineWidth = Math.max(1.5, (2.2 + sp * 4 + frame.clickPulse * 1.4) * s);
      ctx.beginPath();
      for (let j = 0; j <= 20; j++) {
        const u = j / 20;
        const px = (u - 0.5) * h * 1.2;
        const py = ly + waveAt(frame.leftTime, (k / slabs + u * 0.2) % 1) * (54 + frame.subPulse * 24) * s;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = pal.fgHigh;
    ctx.lineWidth = Math.max(1.2, 2 * s);
    ctx.beginPath();
    ctx.moveTo(x0, my);
    ctx.lineTo(x0, my + h);
    ctx.stroke();
  }
}

/** 286 — Chronophoto Dance: Marey multi-exposure articulated vector dancer */
export function drawChronophotoRunner(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase: basePhase, pal, s, complexity, vectorScale, energyFlux } = rc;
  const phase = basePhase + (rc.geometry?.splitting ?? 0) * 0.38 + (rc.geometry?.deformation ?? 0) * 0.22 + (rc.geometry?.reconfiguration ?? 0) * 0.16;
  const exposures = Math.round(7 + complexity * 6);
  const groundY = my + h * 0.82;
  const figH = h * 0.36 * vectorScale;

  // Strobe calibration rail
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.beginPath();
  ctx.moveTo(mx, groundY);
  ctx.lineTo(mx + w, groundY);
  ctx.stroke();

  for (let i = 0; i < exposures; i++) {
    const u = i / Math.max(1, exposures - 1);
    const fx = mx + w * (0.08 + u * 0.84);
    const t = phase * (3.4 + energyFlux * 1.2) + u * Math.PI * 2;
    const isLatest = i === exposures - 1 || i === Math.floor((phase * 4 + frame.clickPulse * 3) % exposures);
    const col = isLatest ? pal.accent : pal.fgHigh;
    const lw = Math.max(1.6, (isLatest ? 4.4 : 2.1) * s);

    const bounce = Math.abs(Math.sin(t)) * 22 * s + frame.subPulse * 24 * s;
    const hipY = groundY - figH * 0.48 - bounce;
    const shY = hipY - figH * 0.34;
    const lean = Math.sin(t) * (14 + frame.midEnergy * 10) * s + 8 * s;

    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    // Spine
    ctx.moveTo(fx, hipY);
    ctx.lineTo(fx + lean, shY);
    // Legs
    for (const sgn of [-1, 1]) {
      const la = Math.sin(t + (sgn === 1 ? 0 : Math.PI)) * 0.72;
      const kx = fx + Math.sin(la) * figH * 0.28;
      const ky = hipY + Math.cos(la) * figH * 0.24;
      const footX = kx + Math.sin(la - 0.5 * Math.max(0, Math.cos(t))) * figH * 0.26;
      const footY = Math.min(groundY, ky + figH * 0.24);
      ctx.moveTo(fx, hipY);
      ctx.lineTo(kx, ky);
      ctx.lineTo(footX, footY);
    }
    // Arms
    for (const sgn of [-1, 1]) {
      const aa = Math.sin(t + (sgn === 1 ? Math.PI : 0)) * 0.9;
      const ex = fx + lean + Math.sin(aa) * figH * 0.2;
      const ey = shY + Math.cos(aa) * figH * 0.16;
      ctx.moveTo(fx + lean, shY);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex + 12 * s, ey - 16 * s * Math.cos(aa));
    }
    ctx.stroke();

    // Head disc
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(fx + lean * 1.25, shY - figH * 0.12, (isLatest ? 11 : 7) * s, 0, Math.PI * 2);
    ctx.fill();

    // Strobe floor tick
    ctx.fillRect(fx - 1.5 * s, groundY, 3 * s, (isLatest ? 18 : 9) * s);
  }
}
