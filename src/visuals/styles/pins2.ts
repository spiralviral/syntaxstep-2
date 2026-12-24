import { StyleRenderCtx, hash2 } from './types';

const TAU = Math.PI * 2;
const clamp01 = (value: number): number => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));

/** Pins tear off the board, swarm and reform under continuous spectral pressure */
export function drawPinExodus(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, beat, pal, phase, motion } = rc;
  const u = Math.min(w, h);
  // Continuous spectral pressure controls how much of the pin field breaks loose.
  // Drum events add a short accent, but bar position no longer drives the motion.
  const bassRelease = clamp01(motion.bass * 0.92 + motion.low * 0.18);
  const lowOrbit = motion.low * 2.4 + motion.phase * 0.22;
  const midReconfiguration = clamp01(motion.mid * 0.78 + motion.movement * 0.22);
  const highTurbulence = motion.high * 0.9 + motion.flux * 0.55;
  const airLift = motion.air * 0.85;
  const hitAccent = beat.kick || beat.snare ? motion.transient * 0.12 : 0;
  const free = clamp01(0.04 + bassRelease * 0.72 + motion.flux * 0.20 + hitAccent);
  const fig = Math.floor((motion.phase * 0.11 + midReconfiguration * 2.7) % 3);
  const step = u / 46;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.lineCap = 'round';
  let i = 0;
  for (let y = step / 2; y < h; y += step)
    for (let x = step / 2; x < w; x += step, i++) {
      const dx = (x - w / 2) / u, dy = (y - h / 2) / u, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const lit = fig === 0 ? Math.abs(r - 0.3) < 0.07 || r < 0.1 : fig === 1 ? r < 0.42 && Math.floor(a * 6 / TAU + r * 7 + 9) % 2 === 0 : Math.abs(Math.abs(dx) + Math.abs(dy) - 0.36) < 0.08;
      const seedAngle = hash2(i, 1, 3) * TAU;
      const swirl = a + r * 9 - phase * 2 + lowOrbit + seedAngle * (0.25 + motion.low);
      const radialLaunch = free * (0.05 + hash2(i, 2, 3) * 0.34) * u;
      const verticalLift = bassRelease * u * (0.025 + hash2(i, 7, 3) * 0.045);
      const midBend = Math.sin(a * 5 + motion.phase * 1.7) * midReconfiguration * step * 1.8;
      const highScatter = Math.sin(i * 1.71 + motion.phase * 12) * highTurbulence * step * 1.25;
      const px = mx + x + Math.cos(swirl) * radialLaunch + midBend + highScatter;
      const py = my + y + Math.sin(swirl) * radialLaunch - verticalLift + highScatter * 0.55;
      // Bass launches the field, low bands orbit it, mids bend the figure, highs fragment edges.
      const len = step * (0.05 + free * 1.35 + highTurbulence * 1.15);
      const head = step * (lit ? 0.30 + airLift * 0.25 : 0.10 + airLift * 0.12) * (1 - free * 0.35);
      ctx.strokeStyle = ctx.fillStyle = lit && hash2(i, 4, 3) > 0.7 ? pal.accent : pal.fgHigh;
      ctx.lineWidth = step * 0.12;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - Math.sin(swirl) * len, py + Math.cos(swirl) * len);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, head, 0, TAU);
      ctx.fill();
    }
  ctx.restore();
}

/** A tumbling 3D knot pushes through the board from behind */
export function drawPinCast(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, pal, phase, motion } = rc;
  const u = Math.min(w, h), step = u / 62;
  const cols = Math.ceil(w / step), rows = Math.ceil(h / step);
  const z = new Float32Array(cols * rows);
  const ax = phase * 0.45 + motion.low * 1.35;
  const ay = phase * 0.62 + motion.mid * 1.55;
  const loops = 2 + Math.floor(clamp01(motion.high * 0.82 + motion.air * 0.62) * 2.99);
  const size = u * (0.20 + motion.bass * 0.16 + motion.energy * 0.035);
  const thick = Math.max(2, Math.round(2 + motion.high * 7));
  const axialPulse = motion.low * 0.34;
  const knotBreath = motion.mid * 0.22;
  for (let n = 0; n < 700; n++) {
    const a = (n / 700) * TAU, r = 1 + 0.42 * Math.cos((loops + 1) * a);
    const x = r * Math.cos(2 * a), y = r * Math.sin(2 * a), d = 0.55 * Math.sin((loops + 1) * a);
    const y1 = y * Math.cos(ax) - d * Math.sin(ax), d1 = y * Math.sin(ax) + d * Math.cos(ax);
    const x2 = (x * Math.cos(ay) - d1 * Math.sin(ay)) * (1 + knotBreath), d2 = (x * Math.sin(ay) + d1 * Math.cos(ay)) * (1 + axialPulse);
    const ci = Math.round((w / 2 + x2 * size) / step), cj = Math.round((h / 2 + y1 * size) / step);
    for (let j = -thick; j <= thick; j++)
      for (let i = -thick; i <= thick; i++) {
        const q = 1 - (i * i + j * j) / (thick * thick), X = ci + i, Y = cj + j;
        if (q <= 0 || X < 0 || Y < 0 || X >= cols || Y >= rows) continue;
        z[Y * cols + X] = Math.max(z[Y * cols + X], (d2 + 1.8) * 0.38 + Math.sqrt(q) * 0.35);
      }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.lineWidth = Math.max(0.6, step * 0.14);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const v = z[j * cols + i], x = mx + i * step, y = my + j * step;
      // Perspective: raised pins splay away from the centre
      const tx = x + (i / cols - 0.5) * v * step * (5 + motion.low * 5), ty = y + (j / rows - 0.5) * v * step * (5 + motion.mid * 5) - v * step * (1.5 + motion.bass * 2.8);
      const colour = v > 1.05 ? pal.accent : pal.fgHigh;
      if (v > 0.05) {
        ctx.strokeStyle = colour;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(tx, ty, step * (0.07 + v * (0.22 + motion.air * 0.18)), 0, TAU);
      ctx.fill();
    }
  ctx.restore();
}
