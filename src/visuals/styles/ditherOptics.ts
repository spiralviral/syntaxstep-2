import { StyleRenderCtx, hash2, specAt, waveAt } from './types';
import { diffuseGrid, getDitherConfig, orderedThreshold } from './ditherPrint';
import { getCachedStreamlineLayers } from './streamlineField';

let torusZBuf = new Float32Array(128 * 72);
function ensureDitherBuf(len: number): Float32Array {
  if (ditherBuf.length < len) ditherBuf = new Float32Array(len);
  return ditherBuf;
}
function ensureZBuf(len: number): Float32Array {
  if (torusZBuf.length < len) torusZBuf = new Float32Array(len);
  torusZBuf.fill(0, 0, len);
  return torusZBuf;
}

/** 247 — Atkinson/Floyd error diffusion over a live stereo interference field */
export function drawAtkinsonWaveField(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, energyFlux } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const config = getDitherConfig(rc, 9.2 - complexity * 1.4, 3);
  const cols = Math.max(24, Math.round(w / config.step));
  const rows = Math.max(18, Math.round(h / config.step));
  const cw = w / cols, ch = h / rows;
  const values = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    const ny = ((y / rows) * 2 - 1) / Math.max(0.55, rc.vectorScale);
    for (let x = 0; x < cols; x++) {
      const nx = ((x / cols) * 2 - 1) / Math.max(0.55, rc.vectorScale);
      const d1 = Math.hypot(nx - Math.sin(phase * 0.7 + frame.phaseCorrelation) * 0.48, ny - Math.cos(phase * 0.5) * 0.28);
      const d2 = Math.hypot(nx + Math.cos(phase * 0.6) * 0.48, ny + Math.sin(phase * 0.8 + frame.subEnergy) * 0.28);
      const wave = waveAt(frame.leftTime, x / cols);
      const value = 0.5 + 0.3 * Math.sin(d1 * (15 + frame.subEnergy * 14) - phase * 3.5)
        + 0.26 * Math.sin(d2 * (13 + frame.midEnergy * 12) - phase * 2.8)
        + wave * (0.28 + frame.clickPulse * 0.18);
      values[y * cols + x] = Math.max(0, Math.min(1, value - (0.52 - frame.subPulse * 0.14 + frame.highEnergy * 0.08) + 0.5));
    }
  }
  const quantized = diffuseGrid(values, cols, rows, config.pattern === 0 ? 'atkinson' : 'floyd');
  const white = new Path2D(), red = new Path2D();
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const index = y * cols + x;
    if (!quantized[index]) continue;
    const radius = Math.min(cw, ch) * 0.44 * config.dotScale;
    const target = values[index] > 0.76 && (frame.subPulse > 0.16 || energyFlux > 0.22) ? red : white;
    const px = mx + (x + 0.5) * cw, py = my + (y + 0.5) * ch;
    target.moveTo(px + radius, py); target.arc(px, py, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = pal.fg; ctx.fill(white);
  ctx.fillStyle = pal.accent; ctx.fill(red);
}

/** 248 — Rotating 3D shaded torus rendered exclusively through Floyd-Steinberg B/W/R dithering */
export function drawFloydSteinbergTorus(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cols = Math.round(76 + complexity * 42);
  const rows = Math.max(40, Math.round(cols * (h / Math.max(1, w))));
  const buf = ensureDitherBuf(cols * rows);
  const cw = w / cols;
  const ch = h / rows;

  const A = phase * 0.65 + frame.tonePulse * 0.35;
  const B = phase * 0.42 + frame.phaseCorrelation * 0.45;
  const cosA = Math.cos(A), sinA = Math.sin(A);
  const cosB = Math.cos(B), sinB = Math.sin(B);
  const R1 = 0.48 + frame.subPulse * 0.18;
  const R2 = 1.2 + energyFlux * 0.14;
  const aspect = (cols / rows) * (ch / cw);
  const scale = Math.min(cols, rows) * (0.37 + frame.subEnergy * 0.1) * vectorScale;

  buf.fill(0, 0, cols * rows);

  // Fast z-buffer-like surface illumination splat into dithering luminance grid
  const zBuf = ensureZBuf(cols * rows);
  const tSteps = 72;
  const pSteps = 34;
  for (let i = 0; i < tSteps; i++) {
    const theta = (i / tSteps) * Math.PI * 2;
    const ct = Math.cos(theta), st = Math.sin(theta);
    const sp = specAt(frame, Math.abs(Math.sin(theta * 2)));
    for (let j = 0; j < pSteps; j++) {
      const phi = (j / pSteps) * Math.PI * 2;
      const cp = Math.cos(phi), sphi = Math.sin(phi);
      const circleX = R2 + (R1 + sp * 0.14) * ct;
      const circleY = (R1 + sp * 0.14) * st;
      const x = circleX * (cosB * cp + sinA * sinB * sphi) - circleY * cosA * sinB;
      const y = circleX * (sinB * cp - sinA * cosB * sphi) + circleY * cosA * cosB;
      const z = 4.2 + cosA * circleX * sphi + circleY * sinA;
      const ooz = 1 / z;
      const px = Math.floor(cols * 0.5 + x * scale * ooz * 2.1 * aspect);
      const py = Math.floor(rows * 0.5 - y * scale * ooz * 2.1);
      if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
      const idx = py * cols + px;
      if (ooz > zBuf[idx]) {
        zBuf[idx] = ooz;
        const lum = Math.max(0.1, cp * ct * sinB - cosA * ct * sphi - sinA * st + cosB * (cosA * st - ct * sinA * sphi));
        buf[idx] = Math.min(1, lum * 0.72 + 0.25);
      }
    }
  }

  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const old = buf[idx];
      const q = old > 0.48 ? 1 : 0;
      const e = old - q;
      if (x + 1 < cols) buf[idx + 1] += e * 0.4375;
      if (y + 1 < rows) {
        if (x > 0) buf[idx + cols - 1] += e * 0.1875;
        buf[idx + cols] += e * 0.3125;
        if (x + 1 < cols) buf[idx + cols + 1] += e * 0.0625;
      }
      if (q === 1) {
        if (old > 0.82 - frame.subPulse * 0.14) redP.rect(mx + x * cw, my + y * ch, cw + 0.5, ch + 0.5);
        else whiteP.rect(mx + x * cw, my + y * ch, cw + 0.5, ch + 0.5);
      }
    }
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
}

/** 249 — Bayer ordered threshold screen carving live FFT mountain ridges */
export function drawBayerOrderedRelief(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const config = getDitherConfig(rc, 9.5 - complexity * 1.3, 3);
  const cols = Math.ceil(w / config.step), rows = Math.ceil(h / config.step);
  const cw = w / cols, ch = h / rows;
  const white = new Path2D(), red = new Path2D();
  for (let y = 0; y < rows; y++) {
    const ny = (y + 0.5) / rows;
    for (let x = 0; x < cols; x++) {
      const nx = (x + 0.5) / cols;
      const spectrum = specAt(frame, Math.abs(nx - 0.5) * 1.8);
      const ridge = 0.46 + 0.26 * Math.sin(nx * 14 / Math.max(0.55, rc.vectorScale) + phase * 1.4 + ny * 4 + frame.subPulse * 0.6)
        + 0.22 * Math.cos(ny * 10 / Math.max(0.55, rc.vectorScale) - phase * 1.1 + frame.phaseCorrelation * 0.5)
        + spectrum * 0.54 - ny * 0.34;
      if (ridge <= orderedThreshold(x, y, config.pattern, 249)) continue;
      const radius = Math.min(cw, ch) * 0.46 * config.dotScale;
      const target = ridge > 0.78 - frame.subPulse * 0.14 && (x + y) % 2 === 0 ? red : white;
      const px = mx + (x + 0.5) * cw, py = my + (y + 0.5) * ch;
      target.moveTo(px + radius, py); target.arc(px, py, radius, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = pal.fg; ctx.fill(white);
  ctx.fillStyle = pal.accent; ctx.fill(red);
}

/** 250 — Blue-noise void-and-cluster inspired stipple condensing into caustic arcs */
export function drawBlueNoiseCaustics(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, s, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const count = Math.round(900 + complexity * 900);
  const whiteP = new Path2D();
  const redP = new Path2D();
  const dot = Math.max(1.5, (2.2 + frame.subPulse * 1.4) * s);
  const freq = 1 / Math.max(0.55, vectorScale);

  for (let i = 0; i < count; i++) {
    const u = hash2(i, 1.3, seedOffset);
    const v = hash2(i, 7.9, seedOffset);
    const px = mx + u * w;
    const py = my + v * h;
    const d1 = Math.sin(u * 12 * freq + phase * 1.5 + frame.phaseCorrelation) * Math.cos(v * 9 * freq - phase * 1.2);
    const d2 = Math.sin((u + v) * 14 * freq - phase * 2.1 + frame.subEnergy * 6);
    const caustic = Math.abs(d1 + d2);
    if (caustic < 0.22 + frame.subPulse * 0.28 + frame.clickPulse * 0.14) {
      redP.rect(px, py, dot * 1.45, dot * 1.45);
    } else if (caustic < 0.56 + frame.midEnergy * 0.3 + energyFlux * 0.14) {
      whiteP.rect(px, py, dot, dot);
    }
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
}

/** 251 — Hilbert stipple with bar-stable ordered thresholds and bass-sized grains */
export function drawRiemersmaHilbertDither(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, vectorScale, s } = rc;
  const config = getDitherConfig(rc, 10.5, 3);
  const order = config.pattern === 1 || config.build > 0.72 ? 6 : 5;
  const N = 1 << order, total = N * N;
  const pad = 24 * s;
  const size = (Math.min(w, h) - pad * 2) * 0.88 * vectorScale;
  const ox = mx + (w - size) * 0.5, oy = my + (h - size) * 0.5;
  const cell = size / N;
  const d2xy = (d: number): [number, number] => {
    let x = 0, y = 0, t = d;
    for (let scale = 1; scale < N; scale <<= 1) {
      const rx = 1 & (t >> 1), ry = 1 & (t ^ rx);
      if (ry === 0) {
        if (rx === 1) { x = scale - 1 - x; y = scale - 1 - y; }
        const temp = x; x = y; y = temp;
      }
      x += scale * rx; y += scale * ry; t >>= 2;
    }
    return [x, y];
  };
  let error = 0;
  const white = new Path2D(), red = new Path2D();
  for (let index = 0; index < total; index++) {
    const [gx, gy] = d2xy(index);
    const spectrum = specAt(frame, (index / total) * 0.85);
    const cx = N * 0.5 + Math.sin(phase * 0.7) * N * 0.16 * frame.phaseCorrelation;
    const cy = N * 0.5 + Math.cos(phase * 0.5) * N * 0.16;
    const target = 0.3 + 0.46 * Math.sin(Math.hypot(gx - cx, gy - cy) * (0.4 + frame.subPulse * 0.18) - phase * 2.4) + spectrum * 0.55;
    const value = Math.max(0, Math.min(1, target + error));
    const threshold = 0.62 - frame.bytePulse * 0.15 + orderedThreshold(gx, gy, config.pattern, 251) * 0.18;
    const quantized = value > threshold ? 1 : 0;
    error = (value - quantized) * 0.68;
    if (!quantized) continue;
    const px = ox + (gx + 0.5) * cell, py = oy + (gy + 0.5) * cell;
    const radius = Math.max(0.55 * s, cell * 0.43 * config.dotScale);
    const path = spectrum > 0.72 ? red : white;
    path.moveTo(px + radius, py); path.arc(px, py, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = pal.fg; ctx.fill(white);
  ctx.fillStyle = pal.accent; ctx.fill(red);
}

/** 252 — Stochastic FM halftone vortex compressing inside beat shockwaves */
export function drawStochasticFmVortex(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity, vectorScale } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const maxR = Math.hypot(w, h) * 0.42 * vectorScale;
  const count = Math.round(700 + complexity * 800);
  const golden = 2.399963229728653;

  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let i = 1; i < count; i++) {
    const u = i / count;
    const shock = Math.sin(u * (20 + frame.subPulse * 10) - phase * 4.2 + frame.subEnergy * 6);
    const rr = maxR * Math.pow(u, 0.72 + shock * 0.1);
    const a = i * golden + phase * 0.28 + shock * (0.14 + frame.highEnergy * 0.18) + frame.phaseCorrelation * 0.4;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (x < mx || x > mx + w || y < my || y > my + h) continue;
    const sp = specAt(frame, u * 0.85);
    const rDot = Math.max(1.2, (1.6 + sp * 8 + (shock > 0.55 ? 3 : 0) + frame.subPulse * 2) * s);
    if (shock > 0.58 - frame.subPulse * 0.16 || sp > 0.56) {
      redP.moveTo(x + rDot, y);
      redP.arc(x, y, rDot, 0, Math.PI * 2);
    } else {
      whiteP.moveTo(x + rDot, y);
      whiteP.arc(x, y, rDot, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
}

/** 253 — Offset-print BWR angled rosette halftone screens */
export function drawClusteredRosettePress(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const step = Math.max(14 * s, (28 - complexity * 10) * s * Math.max(0.6, vectorScale));
  const layers: Array<{ angle: number; col: string; off: number }> = [
    { angle: 0.26 + phase * 0.04 + frame.tonePulse * 0.16, col: pal.fgHigh, off: 0 },
    { angle: -0.26 - phase * 0.03 + frame.phaseCorrelation * 0.22, col: pal.accent, off: 0.5 },
  ];

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();

  const span = Math.hypot(w, h) * 0.58;
  for (const lay of layers) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(lay.angle);
    const p = new Path2D();
    for (let y = -span; y <= span; y += step) {
      for (let x = -span; x <= span; x += step) {
        const d = Math.hypot(x, y) / span;
        const wave = 0.5 + 0.5 * Math.sin(d * (10 + energyFlux * 8) - phase * 2.2 + lay.off * Math.PI);
        const rDot = step * 0.44 * (0.2 + wave * 0.58 + frame.subPulse * 0.28 + frame.highEnergy * 0.14);
        p.moveTo(x + rDot, y);
        p.arc(x, y, rDot, 0, Math.PI * 2);
      }
    }
    ctx.fillStyle = lay.col;
    ctx.fill(p);
    ctx.restore();
  }
  ctx.restore();
}

export function drawWoodcutBurinDither(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, pal, s } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const layers = getCachedStreamlineLayers(rc, {
    count: Math.round(90 + complexity * 38), maxSteps: 138, stepSize: 0.0034, aspect: w / Math.max(1, h),
  }, (x, y, epoch, family) => {
    const phase = epoch * 0.31;
    const radialX = x - 0.5, radialY = y - 0.5;
    const wave = Math.sin((x + y) * Math.PI * 9 + phase);
    if (family === 0) return [0.78 + Math.cos(y * Math.PI * 8 + phase) * 0.22, 0.24 * Math.sin(x * Math.PI * 5 + phase) + wave * 0.16];
    return [-0.18 * Math.sin(y * Math.PI * 6 - phase) + wave * 0.1, 0.72 + Math.sin(x * Math.PI * 7 - phase) * 0.24 + radialX * radialY * 0.18];
  });
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.lineCap = 'round';
  for (const layer of layers) {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(1, (0.95 + rc.motion.bass * 2.7) * s);
    ctx.stroke(layer.white);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = Math.max(1.2, (1.2 + rc.motion.bass * 3) * s);
    ctx.stroke(layer.red);
  }
  ctx.restore();

}

/** 255 — Mezzotint cross-rocked burrs carved open along acoustic shock fronts */
export function drawMezzotintRockerField(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, s, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const count = Math.round(800 + complexity * 700);
  const len = (9 + frame.midEnergy * 16 + frame.noisePulse * 12) * s * Math.max(0.65, vectorScale);
  const shockR = (((phase * 0.38) + frame.subPulse * 0.28) % 1.15) * Math.hypot(w, h) * 0.55;
  const bandW = (38 + energyFlux * 48) * s;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;

  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let i = 0; i < count; i++) {
    const u = hash2(i, 3.1, seedOffset);
    const v = hash2(i, 9.7, seedOffset);
    const x = mx + u * w;
    const y = my + v * h;
    const dist = Math.hypot(x - cx, y - cy);
    const inRing = Math.abs(dist - shockR) < bandW;
    const a = (i % 2 === 0 ? 0.6 : -0.6) + Math.sin(phase + u * 4 + frame.spectralCentroid * 2) * 0.35;
    const dx = Math.cos(a) * len * (inRing ? 1.9 : 0.68);
    const dy = Math.sin(a) * len * (inRing ? 1.9 : 0.68);
    if (inRing) {
      redP.moveTo(x - dx, y - dy);
      redP.lineTo(x + dx, y + dy);
    } else {
      whiteP.moveTo(x - dx, y - dy);
      whiteP.lineTo(x + dx, y + dy);
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.stroke(whiteP);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.8, (2.6 + frame.subPulse * 1.4) * s);
  ctx.stroke(redP);
}

/** 256 — Dual counter-rotating line screens creating kinetic moiré silhouettes */
export function drawHalftoneMorphMask(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity, vectorScale } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const span = Math.hypot(w, h) * 0.6;
  const pitch = Math.max(7 * s, (15 - complexity * 5) * s * Math.max(0.6, vectorScale));

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();

  const drawScreen = (ang: number, color: string, duty: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    const p = new Path2D();
    for (let y = -span; y <= span; y += pitch) {
      p.rect(-span, y, span * 2, pitch * duty);
    }
    ctx.fill(p);
    ctx.restore();
  };

  drawScreen(phase * 0.12 + frame.tonePulse * 0.18, pal.fgHigh, 0.3 + frame.subEnergy * 0.16 + frame.subPulse * 0.08);
  drawScreen(-phase * 0.16 + frame.phaseCorrelation * 0.42, pal.accent, 0.24 + frame.highEnergy * 0.18 + frame.clickPulse * 0.1);
  drawScreen(Math.PI * 0.5 + Math.sin(phase * 0.4) * 0.24 + frame.bytePulse * 0.18, pal.bg, 0.22 + frame.midEnergy * 0.12);
  ctx.restore();
}function ensureZBuf(len: number): Float32Array {
  if (torusZBuf.length < len) torusZBuf = new Float32Array(len);
  torusZBuf.fill(0, 0, len);
  return torusZBuf;
}

/** 247 — Atkinson/Floyd error diffusion over a live stereo interference field */
export function drawAtkinsonWaveField(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, energyFlux } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const config = getDitherConfig(rc, 9.2 - complexity * 1.4, 3);
  const cols = Math.max(24, Math.round(w / config.step));
  const rows = Math.max(18, Math.round(h / config.step));
  const cw = w / cols, ch = h / rows;
  const values = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    const ny = ((y / rows) * 2 - 1) / Math.max(0.55, rc.vectorScale);
    for (let x = 0; x < cols; x++) {
      const nx = ((x / cols) * 2 - 1) / Math.max(0.55, rc.vectorScale);
      const d1 = Math.hypot(nx - Math.sin(phase * 0.7 + frame.phaseCorrelation) * 0.48, ny - Math.cos(phase * 0.5) * 0.28);
      const d2 = Math.hypot(nx + Math.cos(phase * 0.6) * 0.48, ny + Math.sin(phase * 0.8 + frame.subEnergy) * 0.28);
      const wave = waveAt(frame.leftTime, x / cols);
      const value = 0.5 + 0.3 * Math.sin(d1 * (15 + frame.subEnergy * 14) - phase * 3.5)
        + 0.26 * Math.sin(d2 * (13 + frame.midEnergy * 12) - phase * 2.8)
        + wave * (0.28 + frame.clickPulse * 0.18);
      values[y * cols + x] = Math.max(0, Math.min(1, value - (0.52 - frame.subPulse * 0.14 + frame.highEnergy * 0.08) + 0.5));
    }
  }
  const quantized = diffuseGrid(values, cols, rows, config.pattern === 0 ? 'atkinson' : 'floyd');
  const white = new Path2D(), red = new Path2D();
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const index = y * cols + x;
    if (!quantized[index]) continue;
    const radius = Math.min(cw, ch) * 0.44 * config.dotScale;
    const target = values[index] > 0.76 && (frame.subPulse > 0.16 || energyFlux > 0.22) ? red : white;
    const px = mx + (x + 0.5) * cw, py = my + (y + 0.5) * ch;
    target.moveTo(px + radius, py); target.arc(px, py, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = pal.fg; ctx.fill(white);
  ctx.fillStyle = pal.accent; ctx.fill(red);
}

/** 248 — Rotating 3D shaded torus rendered exclusively through Floyd-Steinberg B/W/R dithering */
export function drawFloydSteinbergTorus(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cols = Math.round(76 + complexity * 42);
  const rows = Math.max(40, Math.round(cols * (h / Math.max(1, w))));
  const buf = ensureDitherBuf(cols * rows);
  const cw = w / cols;
  const ch = h / rows;

  const A = phase * 0.65 + frame.tonePulse * 0.35;
  const B = phase * 0.42 + frame.phaseCorrelation * 0.45;
  const cosA = Math.cos(A), sinA = Math.sin(A);
  const cosB = Math.cos(B), sinB = Math.sin(B);
  const R1 = 0.48 + frame.subPulse * 0.18;
  const R2 = 1.2 + energyFlux * 0.14;
  const aspect = (cols / rows) * (ch / cw);
  const scale = Math.min(cols, rows) * (0.37 + frame.subEnergy * 0.1) * vectorScale;

  buf.fill(0, 0, cols * rows);

  // Fast z-buffer-like surface illumination splat into dithering luminance grid
  const zBuf = ensureZBuf(cols * rows);
  const tSteps = 72;
  const pSteps = 34;
  for (let i = 0; i < tSteps; i++) {
    const theta = (i / tSteps) * Math.PI * 2;
    const ct = Math.cos(theta), st = Math.sin(theta);
    const sp = specAt(frame, Math.abs(Math.sin(theta * 2)));
    for (let j = 0; j < pSteps; j++) {
      const phi = (j / pSteps) * Math.PI * 2;
      const cp = Math.cos(phi), sphi = Math.sin(phi);
      const circleX = R2 + (R1 + sp * 0.14) * ct;
      const circleY = (R1 + sp * 0.14) * st;
      const x = circleX * (cosB * cp + sinA * sinB * sphi) - circleY * cosA * sinB;
      const y = circleX * (sinB * cp - sinA * cosB * sphi) + circleY * cosA * cosB;
      const z = 4.2 + cosA * circleX * sphi + circleY * sinA;
      const ooz = 1 / z;
      const px = Math.floor(cols * 0.5 + x * scale * ooz * 2.1 * aspect);
      const py = Math.floor(rows * 0.5 - y * scale * ooz * 2.1);
      if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
      const idx = py * cols + px;
      if (ooz > zBuf[idx]) {
        zBuf[idx] = ooz;
        const lum = Math.max(0.1, cp * ct * sinB - cosA * ct * sphi - sinA * st + cosB * (cosA * st - ct * sinA * sphi));
        buf[idx] = Math.min(1, lum * 0.72 + 0.25);
      }
    }
  }

  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const old = buf[idx];
      const q = old > 0.48 ? 1 : 0;
      const e = old - q;
      if (x + 1 < cols) buf[idx + 1] += e * 0.4375;
      if (y + 1 < rows) {
        if (x > 0) buf[idx + cols - 1] += e * 0.1875;
        buf[idx + cols] += e * 0.3125;
        if (x + 1 < cols) buf[idx + cols + 1] += e * 0.0625;
      }
      if (q === 1) {
        if (old > 0.82 - frame.subPulse * 0.14) redP.rect(mx + x * cw, my + y * ch, cw + 0.5, ch + 0.5);
        else whiteP.rect(mx + x * cw, my + y * ch, cw + 0.5, ch + 0.5);
      }
    }
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
}

/** 249 — Bayer ordered threshold screen carving live FFT mountain ridges */
export function drawBayerOrderedRelief(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const config = getDitherConfig(rc, 9.5 - complexity * 1.3, 3);
  const cols = Math.ceil(w / config.step), rows = Math.ceil(h / config.step);
  const cw = w / cols, ch = h / rows;
  const white = new Path2D(), red = new Path2D();
  for (let y = 0; y < rows; y++) {
    const ny = (y + 0.5) / rows;
    for (let x = 0; x < cols; x++) {
      const nx = (x + 0.5) / cols;
      const spectrum = specAt(frame, Math.abs(nx - 0.5) * 1.8);
      const ridge = 0.46 + 0.26 * Math.sin(nx * 14 / Math.max(0.55, rc.vectorScale) + phase * 1.4 + ny * 4 + frame.subPulse * 0.6)
        + 0.22 * Math.cos(ny * 10 / Math.max(0.55, rc.vectorScale) - phase * 1.1 + frame.phaseCorrelation * 0.5)
        + spectrum * 0.54 - ny * 0.34;
      if (ridge <= orderedThreshold(x, y, config.pattern, 249)) continue;
      const radius = Math.min(cw, ch) * 0.46 * config.dotScale;
      const target = ridge > 0.78 - frame.subPulse * 0.14 && (x + y) % 2 === 0 ? red : white;
      const px = mx + (x + 0.5) * cw, py = my + (y + 0.5) * ch;
      target.moveTo(px + radius, py); target.arc(px, py, radius, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = pal.fg; ctx.fill(white);
  ctx.fillStyle = pal.accent; ctx.fill(red);
}

/** 250 — Blue-noise void-and-cluster inspired stipple condensing into caustic arcs */
export function drawBlueNoiseCaustics(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, s, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const count = Math.round(900 + complexity * 900);
  const whiteP = new Path2D();
  const redP = new Path2D();
  const dot = Math.max(1.5, (2.2 + frame.subPulse * 1.4) * s);
  const freq = 1 / Math.max(0.55, vectorScale);

  for (let i = 0; i < count; i++) {
    const u = hash2(i, 1.3, seedOffset);
    const v = hash2(i, 7.9, seedOffset);
    const px = mx + u * w;
    const py = my + v * h;
    const d1 = Math.sin(u * 12 * freq + phase * 1.5 + frame.phaseCorrelation) * Math.cos(v * 9 * freq - phase * 1.2);
    const d2 = Math.sin((u + v) * 14 * freq - phase * 2.1 + frame.subEnergy * 6);
    const caustic = Math.abs(d1 + d2);
    if (caustic < 0.22 + frame.subPulse * 0.28 + frame.clickPulse * 0.14) {
      redP.rect(px, py, dot * 1.45, dot * 1.45);
    } else if (caustic < 0.56 + frame.midEnergy * 0.3 + energyFlux * 0.14) {
      whiteP.rect(px, py, dot, dot);
    }
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
}

/** 251 — Riemersma 1D Hilbert space-filling curve with error-diffusion pulses */
export function drawRiemersmaHilbertDither(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, vectorScale } = rc;
  const order = 5; // 32x32 = 1024 points
  const N = 1 << order;
  const total = N * N;
  const pad = 24 * s;
  const size = (Math.min(w, h) - pad * 2) * 0.88 * vectorScale;
  const ox = mx + (w - size) * 0.5;
  const oy = my + (h - size) * 0.5;
  const cell = size / N;

  const d2xy = (d: number): [number, number] => {
    let x = 0, y = 0, t = d;
    for (let st = 1; st < N; st <<= 1) {
      const rx = 1 & (t >> 1);
      const ry = 1 & (t ^ rx);
      if (ry === 0) {
        if (rx === 1) { x = st - 1 - x; y = st - 1 - y; }
        const tmp = x; x = y; y = tmp;
      }
      x += st * rx;
      y += st * ry;
      t >>= 2;
    }
    return [x, y];
  };

  let err = 0;
  let px0 = 0, py0 = 0;
  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let i = 0; i < total; i++) {
    const [gx, gy] = d2xy(i);
    const px = ox + (gx + 0.5) * cell;
    const py = oy + (gy + 0.5) * cell;
    const sp = specAt(frame, (i / total) * 0.85);
    const cxH = N * 0.5 + Math.sin(phase * 0.7) * N * 0.16 * frame.phaseCorrelation;
    const cyH = N * 0.5 + Math.cos(phase * 0.5) * N * 0.16;
    const target = 0.3 + 0.46 * Math.sin(Math.hypot(gx - cxH, gy - cyH) * (0.4 + frame.subPulse * 0.18) - phase * 2.4) + sp * 0.55;
    const val = target + err;
    const q = val > 0.62 - frame.bytePulse * 0.15 ? 1 : 0;
    err = (val - q) * 0.68;

    if (i > 0) {
      if (q === 1) {
        redP.moveTo(px0, py0);
        redP.lineTo(px, py);
      } else {
        whiteP.moveTo(px0, py0);
        whiteP.lineTo(px, py);
      }
    }
    px0 = px;
    py0 = py;
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.stroke(whiteP);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(2, 3.6 * s);
  ctx.stroke(redP);
}

/** 252 — Stochastic FM halftone vortex compressing inside beat shockwaves */
export function drawStochasticFmVortex(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity, vectorScale } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const maxR = Math.hypot(w, h) * 0.42 * vectorScale;
  const count = Math.round(700 + complexity * 800);
  const golden = 2.399963229728653;

  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let i = 1; i < count; i++) {
    const u = i / count;
    const shock = Math.sin(u * (20 + frame.subPulse * 10) - phase * 4.2 + frame.subEnergy * 6);
    const rr = maxR * Math.pow(u, 0.72 + shock * 0.1);
    const a = i * golden + phase * 0.28 + shock * (0.14 + frame.highEnergy * 0.18) + frame.phaseCorrelation * 0.4;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (x < mx || x > mx + w || y < my || y > my + h) continue;
    const sp = specAt(frame, u * 0.85);
    const rDot = Math.max(1.2, (1.6 + sp * 8 + (shock > 0.55 ? 3 : 0) + frame.subPulse * 2) * s);
    if (shock > 0.58 - frame.subPulse * 0.16 || sp > 0.56) {
      redP.moveTo(x + rDot, y);
      redP.arc(x, y, rDot, 0, Math.PI * 2);
    } else {
      whiteP.moveTo(x + rDot, y);
      whiteP.arc(x, y, rDot, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = pal.fgHigh;
  ctx.fill(whiteP);
  ctx.fillStyle = pal.accent;
  ctx.fill(redP);
}

/** 253 — Offset-print BWR angled rosette halftone screens */
export function drawClusteredRosettePress(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const step = Math.max(14 * s, (28 - complexity * 10) * s * Math.max(0.6, vectorScale));
  const layers: Array<{ angle: number; col: string; off: number }> = [
    { angle: 0.26 + phase * 0.04 + frame.tonePulse * 0.16, col: pal.fgHigh, off: 0 },
    { angle: -0.26 - phase * 0.03 + frame.phaseCorrelation * 0.22, col: pal.accent, off: 0.5 },
  ];

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();

  const span = Math.hypot(w, h) * 0.58;
  for (const lay of layers) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(lay.angle);
    const p = new Path2D();
    for (let y = -span; y <= span; y += step) {
      for (let x = -span; x <= span; x += step) {
        const d = Math.hypot(x, y) / span;
        const wave = 0.5 + 0.5 * Math.sin(d * (10 + energyFlux * 8) - phase * 2.2 + lay.off * Math.PI);
        const rDot = step * 0.44 * (0.2 + wave * 0.58 + frame.subPulse * 0.28 + frame.highEnergy * 0.14);
        p.moveTo(x + rDot, y);
        p.arc(x, y, rDot, 0, Math.PI * 2);
      }
    }
    ctx.fillStyle = lay.col;
    ctx.fill(p);
    ctx.restore();
  }
  ctx.restore();
}

export function drawWoodcutBurinDither(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, pal, s } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const layers = getCachedStreamlineLayers(rc, {
    count: Math.round(90 + complexity * 38), maxSteps: 138, stepSize: 0.0034, aspect: w / Math.max(1, h),
  }, (x, y, epoch, family) => {
    const phase = epoch * 0.31;
    const radialX = x - 0.5, radialY = y - 0.5;
    const wave = Math.sin((x + y) * Math.PI * 9 + phase);
    if (family === 0) return [0.78 + Math.cos(y * Math.PI * 8 + phase) * 0.22, 0.24 * Math.sin(x * Math.PI * 5 + phase) + wave * 0.16];
    return [-0.18 * Math.sin(y * Math.PI * 6 - phase) + wave * 0.1, 0.72 + Math.sin(x * Math.PI * 7 - phase) * 0.24 + radialX * radialY * 0.18];
  });
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.lineCap = 'round';
  for (const layer of layers) {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(1, (0.95 + rc.motion.bass * 2.7) * s);
    ctx.stroke(layer.white);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = Math.max(1.2, (1.2 + rc.motion.bass * 3) * s);
    ctx.stroke(layer.red);
  }
  ctx.restore();

}

/** 255 — Mezzotint cross-rocked burrs carved open along acoustic shock fronts */
export function drawMezzotintRockerField(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, s, complexity: baseComplexity, vectorScale, energyFlux } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const count = Math.round(800 + complexity * 700);
  const len = (9 + frame.midEnergy * 16 + frame.noisePulse * 12) * s * Math.max(0.65, vectorScale);
  const shockR = (((phase * 0.38) + frame.subPulse * 0.28) % 1.15) * Math.hypot(w, h) * 0.55;
  const bandW = (38 + energyFlux * 48) * s;
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;

  const whiteP = new Path2D();
  const redP = new Path2D();
  for (let i = 0; i < count; i++) {
    const u = hash2(i, 3.1, seedOffset);
    const v = hash2(i, 9.7, seedOffset);
    const x = mx + u * w;
    const y = my + v * h;
    const dist = Math.hypot(x - cx, y - cy);
    const inRing = Math.abs(dist - shockR) < bandW;
    const a = (i % 2 === 0 ? 0.6 : -0.6) + Math.sin(phase + u * 4 + frame.spectralCentroid * 2) * 0.35;
    const dx = Math.cos(a) * len * (inRing ? 1.9 : 0.68);
    const dy = Math.sin(a) * len * (inRing ? 1.9 : 0.68);
    if (inRing) {
      redP.moveTo(x - dx, y - dy);
      redP.lineTo(x + dx, y + dy);
    } else {
      whiteP.moveTo(x - dx, y - dy);
      whiteP.lineTo(x + dx, y + dy);
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.stroke(whiteP);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.8, (2.6 + frame.subPulse * 1.4) * s);
  ctx.stroke(redP);
}

/** 256 — Dual counter-rotating line screens creating kinetic moiré silhouettes */
export function drawHalftoneMorphMask(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity, vectorScale } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.erosion ?? 0) * 0.24 + (rc.geometry?.splitting ?? 0) * 0.19 + (rc.geometry?.layering ?? 0) * 0.16);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const span = Math.hypot(w, h) * 0.6;
  const pitch = Math.max(7 * s, (15 - complexity * 5) * s * Math.max(0.6, vectorScale));

  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();

  const drawScreen = (ang: number, color: string, duty: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    const p = new Path2D();
    for (let y = -span; y <= span; y += pitch) {
      p.rect(-span, y, span * 2, pitch * duty);
    }
    ctx.fill(p);
    ctx.restore();
  };

  drawScreen(phase * 0.12 + frame.tonePulse * 0.18, pal.fgHigh, 0.3 + frame.subEnergy * 0.16 + frame.subPulse * 0.08);
  drawScreen(-phase * 0.16 + frame.phaseCorrelation * 0.42, pal.accent, 0.24 + frame.highEnergy * 0.18 + frame.clickPulse * 0.1);
  drawScreen(Math.PI * 0.5 + Math.sin(phase * 0.4) * 0.24 + frame.bytePulse * 0.18, pal.bg, 0.22 + frame.midEnergy * 0.12);
  ctx.restore();
}
