import type { StyleRenderCtx } from './types';
import { gpuAudioInputs } from './gpuAudio';

interface CurlSmokePoint {
  x: number; y: number; vx: number; vy: number; phase: number; depth: number;
}

interface CurlSmokeState {
  seed: number;
  elapsed: number;
  points: CurlSmokePoint[];
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

function hash(value: number): number {
  const n = Math.sin(value * 127.1 + 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createFallback(seed: number): CurlSmokeState {
  const points = Array.from({ length: 720 }, (_, index): CurlSmokePoint => {
    const angle = hash(seed + index * 9.17) * Math.PI * 2;
    const radius = Math.sqrt(hash(seed * 0.37 + index * 2.71)) * 0.46;
    return {
      x: 0.5 + Math.cos(angle) * radius * 0.9,
      y: 0.5 + Math.sin(angle) * radius * 0.55,
      vx: -Math.sin(angle) * 0.00025,
      vy: Math.cos(angle) * 0.00025,
      phase: angle,
      depth: hash(seed + index * 1.91),
    };
  });
  return { seed, elapsed: 0, points };
}

/** CPU fallback only; supported devices use persistent float-texture GPU agents. */
function drawFallback(rc: StyleRenderCtx, state: CurlSmokeState): void {
  const { ctx, mx, my, w, h, pal } = rc;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const fieldX = mx + (portrait ? w * 0.05 : 0);
  const fieldY = my + (portrait ? h * 0.08 : 0);
  const fieldW = w * (portrait ? 0.9 : 1);
  const fieldH = h * (portrait ? 0.84 : 1);
  const dt = clamp(rc.dtScale, 0, 8) * (rc.reducedMotion ? 0.2 : 1);
  const bass = clamp(rc.motion.bass, 0, 1);
  const mid = clamp(rc.motion.mid, 0, 1);
  const high = clamp(rc.motion.high, 0, 1);
  const air = clamp(rc.motion.air, 0, 1);
  const stereo = clamp(rc.motion.stereo, 0, 1);
  const flux = clamp(rc.motion.flux, 0, 1);
  const audioDrive = clamp(bass * 0.22 + mid * 0.24 + high * 0.2 + air * 0.12 + flux * 0.22, 0, 1);
  state.points.forEach((point) => {
    const t = state.elapsed * 0.19 + point.phase;
    const curlX = Math.sin(point.y * 18 + t) * Math.cos(point.x * 11 - t * 0.7);
    const curlY = -Math.sin(point.x * 11 - t * 0.7) * Math.cos(point.y * 18 + t);
    const crossFlow = (stereo - 0.5) * 0.000024 + Math.sin(t + point.phase) * flux * 0.000018;
    point.vx += (curlX * (0.55 + mid * 1.3) + crossFlow) * 0.000035 * dt;
    point.vy += (curlY * (0.55 + high * 1.3) + (bass - 0.5) * 0.00002) * 0.000035 * dt;
    point.vx *= 0.996 - flux * 0.001;
    point.vy *= 0.996 - air * 0.001;
    point.x = (point.x + point.vx * dt * (0.8 + bass * 0.5 + audioDrive * 0.25) + 1) % 1;
    point.y = (point.y + point.vy * dt * (0.8 + air * 0.5 + audioDrive * 0.25) + 1) % 1;
  });
  ctx.save();
  ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  const haze = ctx.createRadialGradient(fieldX + fieldW * 0.5, fieldY + fieldH * 0.5, 0, fieldX + fieldW * 0.5, fieldY + fieldH * 0.5, Math.max(fieldW, fieldH) * 0.48);
  haze.addColorStop(0, pal.accent + '18');
  haze.addColorStop(1, pal.bg);
  ctx.fillStyle = haze; ctx.fillRect(mx, my, w, h);
  state.points.forEach((point, index) => {
    const x = fieldX + point.x * fieldW, y = fieldY + point.y * fieldH;
    const radius = (0.55 + point.depth * 1.4) * Math.max(0.6, rc.s) * (0.82 + audioDrive * 0.36);
    ctx.globalAlpha = Math.min(0.9, 0.22 + point.depth * 0.42 + audioDrive * 0.12);
    ctx.fillStyle = point.depth > 0.79 ? pal.accent : pal.fg;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    if (index % 5 === 0) {
      ctx.globalAlpha *= 0.2;
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = 0.7 * rc.s;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x - point.vy * 14000, y + point.vx * 14000); ctx.stroke();
    }
  });
  ctx.restore();
}

export function drawCurlSmoke(rc: StyleRenderCtx): void {
  const state = rc.memory<CurlSmokeState>(() => createFallback(rc.seedOffset));
  if (state.seed !== rc.seedOffset) {
    const next = createFallback(rc.seedOffset);
    state.seed = next.seed; state.elapsed = next.elapsed; state.points = next.points;
  }
  const frameDelta = clamp(rc.dtScale, 0, 8);
  const motionScale = rc.reducedMotion ? 0.2 : 1;
  state.elapsed += frameDelta * motionScale / 60;
  const audio = gpuAudioInputs(rc);
  const rendered = rc.gpu?.({
    shader: 'gpu-particle-agents',
    x: rc.mx + (rc.composition?.profile.layout === 'portrait' ? rc.w * 0.05 : 0),
    y: rc.my + (rc.composition?.profile.layout === 'portrait' ? rc.h * 0.08 : 0),
    width: rc.w * (rc.composition?.profile.layout === 'portrait' ? 0.9 : 1),
    height: rc.h * (rc.composition?.profile.layout === 'portrait' ? 0.84 : 1),
    time: state.elapsed, dtScale: frameDelta * motionScale, eventSeed: Math.floor(state.elapsed * 0.17),
    kick: rc.beat.kick ? 1 : 0, snare: rc.beat.snare ? 1 : 0, drop: rc.beat.isDrop ? 1 : 0,
    seed: rc.seedOffset, palette: { background: rc.pal.bg, foreground: rc.pal.fg, accent: rc.pal.accent },
    pointScale: Math.max(0.7, Math.min(1.8, rc.s * (0.9 + rc.glow * 0.22))),
    ...audio,
  });
  if (!rendered) drawFallback(rc, state);
}
