import { StyleRenderCtx, hash2, specAt } from './types';
import { resolveFieldMaterialPhase } from './fieldMaterialAudio';
import { gpuAudioInputs } from './gpuAudio';
import { drawChladniField, getChladniState } from './chladniField';
import { getCachedStreamlineLayers } from './streamlineField';

/** Neural Synaptic Graph — interconnected node web firing on transients */
export function drawNeuralWeb(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, seedOffset, pal, s, complexity: baseComplexity } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'neural');
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.growth ?? 0) * 0.19 + (rc.geometry?.deformation ?? 0) * 0.16);
  const state = rc.memory(() => ({ wasDrop: false, eventSeed: 0 }));
  const dropEdge = rc.beat.isDrop && !state.wasDrop;
  state.wasDrop = rc.beat.isDrop;
  if (dropEdge) state.eventSeed += 1;
  const peakPosition = (start: number, end: number): number => {
    let best = start;
    for (let i = start + 1; i < end; i++) if (frame.spectrum[i] > frame.spectrum[best]) best = i;
    return (best - start) / Math.max(1, end - start - 1);
  };
  const gpuRendered = rc.gpu?.({
    shader: 'physarum', x: mx, y: my, width: w, height: h,
    time: phase, ...gpuAudioInputs(rc), seed: seedOffset,
    dtScale: rc.dtScale, eventSeed: state.eventSeed,
    kick: rc.beat.kick ? 1 : 0, snare: rc.beat.snare ? 1 : 0, drop: dropEdge ? 1 : 0,
    foodPeaks: [peakPosition(0, 64), peakPosition(64, 128), peakPosition(128, 192), peakPosition(192, 256)],
    palette: { background: pal.bg, foreground: pal.fg, accent: pal.accent },
  });
  if (gpuRendered) return;
  const nodes = Math.round(24 + complexity * 20);
  const pts: Array<{ x: number; y: number; e: number }> = [];
  for (let i = 0; i < nodes; i++) {
    const e = specAt(frame, i / nodes);
    const x = mx + w * (0.08 + 0.84 * (0.5 + 0.45 * Math.sin(phase * (0.35 + hash2(i, 1, seedOffset) * 0.4) + i)));
    const y = my + h * (0.08 + 0.84 * (0.5 + 0.45 * Math.cos(phase * (0.3 + hash2(i, 2, seedOffset) * 0.4) + i * 1.4)));
    pts.push({ x, y, e });
  }
  const fg = new Path2D();
  const red = new Path2D();
  const maxD = Math.min(w, h) * 0.28;
  for (let i = 0; i < nodes; i++) {
    for (let j = i + 1; j < nodes; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < maxD) {
        const t = pts[i].e > 0.58 || pts[j].e > 0.58 ? red : fg;
        t.moveTo(pts[i].x, pts[i].y);
        t.lineTo(pts[j].x, pts[j].y);
      }
    }
    const sz = Math.max(3, (4 + pts[i].e * 8) * s);
    (pts[i].e > 0.5 ? red : fg).rect(pts[i].x - sz * 0.5, pts[i].y - sz * 0.5, sz, sz);
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(0.9, 1.1 * s);
  ctx.stroke(fg);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.3, 1.8 * s);
  ctx.stroke(red);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
}

/** Flock Boids Vectors — schooling arrow triangles steering around center */
export function drawBoidsSwarm(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, seedOffset, pal, s, complexity: baseComplexity } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'boids');
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.growth ?? 0) * 0.19 + (rc.geometry?.deformation ?? 0) * 0.16);
  const gpuRendered = rc.gpu?.({
    shader: 'particle-life',
    x: mx, y: my, width: w, height: h,
    time: phase, ...gpuAudioInputs(rc), seed: seedOffset,
    dtScale: rc.dtScale, eventSeed: rc.beat.bar,
    kick: rc.beat.kick ? 1 : 0, snare: rc.beat.snare ? 1 : 0, drop: rc.beat.isDrop ? 1 : 0,
    palette: { background: pal.bg, foreground: pal.fg, accent: pal.accent },
  });
  if (gpuRendered) return;
  const count = Math.round(48 + complexity * 54);
  const fg = new Path2D();
  const red = new Path2D();
  for (let i = 0; i < count; i++) {
    const t = phase * (0.45 + hash2(i, 1, seedOffset) * 0.3) + i * 0.14;
    const x = mx + w * (0.5 + 0.42 * Math.sin(t + Math.cos(t * 0.5)));
    const y = my + h * (0.5 + 0.4 * Math.cos(t * 0.8 + Math.sin(t * 0.6)));
    const ang = t * 1.1 + frame.phaseCorrelation * 0.4;
    const sz = Math.max(5, (8 + frame.highEnergy * 8) * s);
    const p = i % 5 === 0 ? red : fg;
    p.moveTo(x + Math.cos(ang) * sz, y + Math.sin(ang) * sz);
    p.lineTo(x + Math.cos(ang + 2.4) * sz * 0.7, y + Math.sin(ang + 2.4) * sz * 0.7);
    p.lineTo(x + Math.cos(ang - 2.4) * sz * 0.7, y + Math.sin(ang - 2.4) * sz * 0.7);
    p.closePath();
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
}

/** Lightning Branch Bolts — recursive midpoint fractal discharges on peaks */
export function drawLightningArcs(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, seedOffset, pal, s } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'lightning');
  const bolts = 4 + Math.round(frame.clickPulse * 4);
  const fg = new Path2D();
  const red = new Path2D();
  const seed = Math.floor(phase * 8);

  const bolt = (x0: number, y0: number, x1: number, y1: number, depth: number, idx: number, target: Path2D) => {
    if (depth === 0) {
      target.moveTo(x0, y0);
      target.lineTo(x1, y1);
      return;
    }
    const mxp = (x0 + x1) * 0.5 + (hash2(idx, depth, seedOffset + seed) - 0.5) * 90 * s;
    const myp = (y0 + y1) * 0.5 + (hash2(depth, idx, seedOffset + seed) - 0.5) * 60 * s;
    bolt(x0, y0, mxp, myp, depth - 1, idx * 2, target);
    bolt(mxp, myp, x1, y1, depth - 1, idx * 2 + 1, target);
  };

  for (let b = 0; b < bolts; b++) {
    const startX = mx + (b / Math.max(1, bolts - 1)) * w;
    bolt(startX, my, startX + (hash2(b, 9, seed) - 0.5) * w * 0.4, my + h, 4, b + 1, b % 2 === 0 ? red : fg);
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.2, 2 * s);
  ctx.stroke(fg);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.6, 2.8 * s);
  ctx.stroke(red);
}

export function drawTectonicStrata(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, pal, s } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.growth ?? 0) * 0.19 + (rc.geometry?.deformation ?? 0) * 0.16);
  const phase = resolveFieldMaterialPhase(rc, 'tectonic') * 0.1;
  const layers = getCachedStreamlineLayers(rc, {
    count: Math.round(62 + complexity * 30), maxSteps: 152, stepSize: 0.0038, aspect: w / Math.max(1, h),
  }, (x, y, epoch, family) => {
    const ridge = Math.sin(x * Math.PI * (3.2 + complexity) + phase + epoch * 0.18);
    const fold = Math.cos(x * Math.PI * 1.1 - epoch * 0.13);
    const fault = Math.exp(-Math.pow((x - 0.5) * 22, 2));
    const slope = (3.2 + complexity) * Math.PI * Math.cos(x * Math.PI * (3.2 + complexity) + phase + epoch * 0.18) * 0.025
      - 1.1 * Math.PI * Math.sin(x * Math.PI * 1.1 - epoch * 0.13) * 0.06;
    if (family === 0) return [1, slope + ridge * 0.12 + rc.motion.low * 0.08];
    return [0.22 + Math.abs(fold) * 0.3, (fault * (0.45 + rc.motion.bass * 0.7) + Math.sin(y * Math.PI * 8 + phase) * 0.1) * (x < 0.5 ? -1 : 1)];
  });
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.lineCap = 'round';
  for (const layer of layers) {
    ctx.strokeStyle = pal.fg;
    ctx.lineWidth = Math.max(1, (1.2 + rc.motion.bass * 2.5) * s);
    ctx.stroke(layer.white);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = Math.max(1.2, (1.4 + rc.motion.bass * 2.8) * s);
    ctx.stroke(layer.red);
  }
  ctx.restore();

}

/** Audio Sand Dunes — crisp overlapping parabolic desert ridge waves */
export function drawSandDunes(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'dunes');
  const layers = 9;
  for (let l = 0; l < layers; l++) {
    const baseY = my + h * (0.18 + (l / layers) * 0.72);
    const sp = specAt(frame, l / layers);
    const p = new Path2D();
    p.moveTo(mx, my + h);
    for (let i = 0; i <= 50; i++) {
      const t = i / 50;
      const y = baseY - (Math.sin(t * Math.PI * 2 + phase * 0.8 + l * 0.9) * 0.5 + 0.5) * h * (0.09 + sp * 0.14);
      p.lineTo(mx + t * w, y);
    }
    p.lineTo(mx + w, my + h);
    p.closePath();
    ctx.fillStyle = pal.bg;
    ctx.fill(p);
    ctx.strokeStyle = l % 3 === 0 ? pal.accent : pal.fg;
    ctx.lineWidth = Math.max(1.4, 2.2 * s);
    ctx.stroke(p);
  }
}

/** Plasma Filament Web — high-energy arcing sine tendrils from center */
export function drawPlasmaFilaments(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, vectorScale } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'filaments');
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const maxR = Math.min(w, h) * 0.45 * vectorScale;
  const arms = 18;
  const fg = new Path2D();
  const red = new Path2D();

  for (let aIdx = 0; aIdx < arms; aIdx++) {
    const baseAng = (aIdx / arms) * Math.PI * 2 + phase * 0.25;
    const sp = specAt(frame, aIdx / arms);
    const t = sp > 0.56 ? red : fg;
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const r = u * maxR;
      const ang = baseAng + Math.sin(u * 6 - phase * 3 + aIdx) * 0.32 * (0.5 + sp);
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) t.moveTo(px, py);
      else t.lineTo(px, py);
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1.1, 1.5 * s);
  ctx.stroke(fg);
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = Math.max(1.6, 2.4 * s);
  ctx.stroke(red);
}

/** Pulsar Timing Jets — rotating dual relativistic beam cones */
export function drawPulsarJets(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, vectorScale } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'pulsar');
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const maxR = Math.min(w, h) * 0.46 * vectorScale;
  const rot = phase * 0.9;
  const spread = 0.22 + frame.subPulse * 0.16;

  ctx.fillStyle = pal.accent;
  for (const dir of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, maxR, rot + dir - spread, rot + dir + spread);
    ctx.closePath();
    ctx.fill();
  }
  const rings = new Path2D();
  for (let i = 1; i <= 8; i++) {
    const r = (maxR * i) / 8;
    rings.moveTo(cx + r, cy);
    rings.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.stroke(rings);
  ctx.fillStyle = pal.bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 18 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** Standing Wave Strings — drumhead grains settle along driven modal nodes */
export function drawDrumheadGrid(rc: StyleRenderCtx): void {
  const state = getChladniState(rc, { particles: 620, variant: 'drum' });
  drawChladniField(rc, state, 'drum', 0.88);
}

/** Magnetic Ferrofluid Spikes — spiked organic crown radiating from dark sphere */
export function drawFerrofluidCrown(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s, vectorScale } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'ferrofluid');
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const baseR = Math.min(w, h) * 0.2 * vectorScale;
  const spikes = 36;
  const fg = new Path2D();
  const red = new Path2D();

  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2 + phase * 0.25;
    const sp = specAt(frame, i / spikes);
    const len = baseR * (0.35 + sp * 1.1 + frame.subPulse * 0.35);
    const t = sp > 0.62 ? red : fg;
    t.moveTo(cx + Math.cos(a - 0.06) * baseR, cy + Math.sin(a - 0.06) * baseR);
    t.lineTo(cx + Math.cos(a) * (baseR + len), cy + Math.sin(a) * (baseR + len));
    t.lineTo(cx + Math.cos(a + 0.06) * baseR, cy + Math.sin(a + 0.06) * baseR);
    t.closePath();
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  ctx.fillStyle = pal.fg;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.fill();
  void s;
}

/** Streamline Rain — slanted diagonal velocity streaks modulated by highEnergy */
export function drawVelocityRain(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, seedOffset, pal, s, complexity: baseComplexity } = rc;
  const phase = resolveFieldMaterialPhase(rc, 'rain');
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.growth ?? 0) * 0.19 + (rc.geometry?.deformation ?? 0) * 0.16);
  const drops = Math.round(90 + complexity * 140);
  const fg = new Path2D();
  const red = new Path2D();
  const angle = 0.22 + frame.phaseCorrelation * 0.14;
  const dx = Math.sin(angle);
  const dy = Math.cos(angle);

  for (let i = 0; i < drops; i++) {
    const bx = hash2(i, 1, seedOffset) * w;
    const fall = ((hash2(i, 2, seedOffset) + phase * (0.65 + (i % 4) * 0.28)) % 1);
    const x = mx + bx;
    const y = my + fall * h;
    const len = (18 + frame.highEnergy * 54 + (i % 7) * 5) * s;
    const t = i % 7 === 0 || frame.clickPulse > 0.55 ? red : fg;
    t.moveTo(x, y);
    t.lineTo(x + dx * len, y + dy * len);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.stroke(fg);
  ctx.strokeStyle = pal.accent;
  ctx.stroke(red);
  ctx.restore();
}
