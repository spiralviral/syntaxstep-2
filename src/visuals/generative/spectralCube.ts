import type { AudioMotion } from '../audioMotion';
import type { SoundRoleSignals } from '../soundEvents';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, getGenerativeAudio, getGenerativeDelta,
  projectPoint, seededValue, seedFromString,
} from './shared';

export interface SpectralCubeControls {
  pressure: number;
  twist: number;
  filamentDensity: number;
  filamentMotion: number;
  sparks: number;
  spectralBurst: number;
}

export function deriveSpectralCubeControls(motion: AudioMotion, sound?: Partial<SoundRoleSignals>): SpectralCubeControls {
  const a = getGenerativeAudio(motion);
  const kick = clamp01(sound?.kick ?? 0);
  const snare = clamp01(sound?.snare ?? 0);
  const bass = clamp01(sound?.bass ?? 0);
  const pluck = clamp01(sound?.pluck ?? 0);
  const glitch = clamp01(sound?.glitch ?? 0);
  const feedback = clamp01(sound?.feedback ?? 0);
  return {
    pressure: clamp01(a.bass * 0.72 + a.energy * 0.18 + bass * 0.10 + kick * 0.10),
    twist: clamp01(a.low * 0.50 + a.mid * 0.20 + a.movement * 0.18 + feedback * 0.12),
    filamentDensity: clamp01(a.mid * 0.48 + a.high * 0.28 + a.air * 0.16 + pluck * 0.08),
    filamentMotion: clamp01(a.low * 0.25 + a.mid * 0.26 + a.flux * 0.35 + feedback * 0.14),
    sparks: clamp01(a.high * 0.36 + a.air * 0.14 + a.transient * 0.28 + snare * 0.12 + glitch * 0.10),
    spectralBurst: clamp01(a.flux * 0.55 + a.transient * 0.25 + glitch * 0.20),
  };
}

interface Filament {
  phase: number;
  turns: number;
  radius: number;
  amplitude: number;
  hue: number;
}

interface Star { x: number; y: number; alpha: number; size: number; }
interface Spark { x: number; y: number; z: number; phase: number; size: number; }

interface CubeState {
  filaments: Filament[];
  stars: Star[];
  sparks: Spark[];
  clock: number;
  elapsedFrames: number;
  previousBurst: number;
  previousTransient: number;
  eventFrames: number;
  eventColor: string;
  eventCooldown: number;
  knownEvents: number;
}

function createState(seedText: string): CubeState {
  const seed = seedFromString(seedText);
  const filaments: Filament[] = [];
  for (let i = 0; i < 72; i++) {
    filaments.push({
      phase: seededValue(seed, i, 1) * Math.PI * 2,
      turns: 1.4 + seededValue(seed, i, 2) * 5.4,
      radius: 0.10 + seededValue(seed, i, 3) * 0.34,
      amplitude: 0.55 + seededValue(seed, i, 4) * 0.45,
      hue: seededValue(seed, i, 5),
    });
  }
  const stars: Star[] = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: seededValue(seed, i, 6),
      y: seededValue(seed, i, 7),
      alpha: 0.12 + seededValue(seed, i, 8) * 0.38,
      size: 0.35 + seededValue(seed, i, 9) * 0.95,
    });
  }
  const sparks: Spark[] = [];
  for (let i = 0; i < 36; i++) {
    sparks.push({
      x: (seededValue(seed, i, 10) - 0.5) * 1.5,
      y: (seededValue(seed, i, 11) - 0.5) * 1.5,
      z: (seededValue(seed, i, 12) - 0.5) * 1.5,
      phase: seededValue(seed, i, 13) * Math.PI * 2,
      size: 0.55 + seededValue(seed, i, 14) * 0.9,
    });
  }
  return {
    filaments, stars, sparks, clock: 0, elapsedFrames: 0, previousBurst: 0,
    previousTransient: 0, eventFrames: 0, eventColor: '#ff7a2c',
    eventCooldown: 0, knownEvents: 0,
  };
}

function timelineSeconds(rc: StyleRenderCtx, elapsedFrames: number): number {
  const requested = rc.patch.exportConfig.durationSec;
  const duration = Number.isFinite(requested) && requested > 0 ? requested : 23;
  return ((elapsedFrames / 60) % duration) / duration * 23;
}

function drawCubeEdges(
  ctx: CanvasRenderingContext2D,
  points: Array<[number, number, number]>,
  scale: number,
  alpha: number,
): void {
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3],
    [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  ctx.save();
  ctx.strokeStyle = '#e9eef1';
  ctx.globalAlpha = alpha;
  ctx.lineWidth = Math.max(0.9, scale);
  ctx.beginPath();
  for (const edge of edges) {
    ctx.moveTo(points[edge[0]][0], points[edge[0]][1]);
    ctx.lineTo(points[edge[1]][0], points[edge[1]][1]);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFrequencyRuler(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  unit: number,
): void {
  const labels = ['45 Hz', '120 Hz', '500 Hz', '1 kHz', '2 kHz', '5.57 kHz'];
  const left = cx - scale * 0.72;
  const right = cx + scale * 0.72;
  const y = cy + scale * 0.72;
  ctx.save();
  ctx.strokeStyle = '#aab4bb';
  ctx.fillStyle = '#d3dbe0';
  ctx.globalAlpha = 0.68;
  ctx.lineWidth = Math.max(0.6, 0.8 * unit);
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  for (let i = 0; i < labels.length; i++) {
    const x = left + (right - left) * i / (labels.length - 1);
    ctx.moveTo(x, y - 4 * unit);
    ctx.lineTo(x, y + 5 * unit);
  }
  ctx.stroke();
  ctx.font = '400 ' + Math.max(7, 8 * unit) + 'px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i < labels.length; i++) {
    const x = left + (right - left) * i / (labels.length - 1);
    ctx.fillText(labels[i], x, y + 8 * unit);
  }
  ctx.restore();
}

function drawDiagnostics(
  rc: StyleRenderCtx,
  state: CubeState,
  a: ReturnType<typeof getGenerativeAudio>,
  drive: SpectralCubeControls,
  seconds: number,
): void {
  const { ctx, mx, my, s } = rc;
  const rhythm = clamp01(a.low * 0.36 + a.mid * 0.36 + a.movement * 0.28);
  const sfx = clamp01(a.high * 0.34 + a.flux * 0.42 + a.transient * 0.24);
  const values = [
    ['BASS', a.bass],
    ['RHYTHM', rhythm],
    ['SFX', sfx],
    ['ENV OUT', a.energy],
    ['KNOWN', state.knownEvents / 100],
  ] as const;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '500 ' + Math.max(8, 9 * s) + 'px ui-monospace, SFMono-Regular, Consolas, monospace';
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    ctx.fillStyle = '#aeb7bd';
    ctx.fillText(value[0].padEnd(7, ' '), mx + 18 * s, my + (18 + i * 13) * s);
    ctx.fillStyle = value[0] === 'SFX' && sfx > 0.7 ? '#ff8a39' : '#f2f4f5';
    ctx.fillText(value[0] === 'KNOWN' ? String(state.knownEvents).padStart(3, '0') : value[1].toFixed(2),
      mx + 80 * s, my + (18 + i * 13) * s);
  }
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
  ctx.fillStyle = '#aeb7bd';
  ctx.fillText('TIME    ' + mins + ':' + secs, mx + 18 * s, my + 86 * s);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#3988ff';
  ctx.fillText('FILAMENTS ' + String(Math.round(10 + drive.filamentDensity * 62)).padStart(2, '0'),
    mx + rc.w - 18 * s, my + 18 * s);
  ctx.fillStyle = '#ff8a39';
  ctx.fillText('PRESSURE ' + Math.round(drive.pressure * 100) + '%',
    mx + rc.w - 18 * s, my + 32 * s);
  ctx.restore();
}

export function drawSpectralCube(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(String(patch.seed) + ':spectral-cube'));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveSpectralCubeControls(rc.motion, rc.sound);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.elapsedFrames += dt;
  state.clock += dt / 60 * (0.35 + drive.filamentMotion * 0.85);
  state.eventFrames = Math.max(0, state.eventFrames - dt);
  state.eventCooldown = Math.max(0, state.eventCooldown - dt);

  const burstEdge = drive.spectralBurst > 0.72 && state.previousBurst <= 0.72;
  const transientEdge = a.transient > 0.76 && state.previousTransient <= 0.76;
  if ((burstEdge || transientEdge) && state.eventCooldown <= 0) {
    state.eventFrames = 10 + Math.round(Math.max(drive.spectralBurst, a.transient) * 11);
    state.eventColor = a.high > 0.58 ? '#3988ff' : '#ff7a2c';
    state.knownEvents++;
    state.eventCooldown = 18;
  }
  state.previousBurst = drive.spectralBurst;
  state.previousTransient = a.transient;

  clearStage(rc);
  for (const star of state.stars) {
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = '#d8e0e5';
    ctx.fillRect(mx + star.x * w, my + star.y * h, star.size * rc.s, star.size * rc.s);
  }
  ctx.globalAlpha = 1;

  const t = timelineSeconds(rc, state.elapsedFrames);
  const build = t >= 2 && t < 7 ? (t - 2) / 5 : 0;
  const peak = t >= 7 && t < 14 ? 1 : 0;
  const decay = t >= 14 && t < 20 ? 1 - (t - 14) / 6 : 0;
  const collapse = t >= 20 ? clamp01((t - 20) / 3) : 0;
  const densityPhase = t < 2 ? 0.02 : t < 7 ? 0.10 + build * 0.30
    : peak ? 0.96 : t < 20 ? 0.20 + decay * 0.25 : 0.04;
  const density = Math.max(10, Math.min(72,
    Math.round(10 + densityPhase * 59 + drive.filamentDensity * 5)));
  const cx = mx + w * 0.5;
  const cy = my + h * 0.52;
  const scale = Math.min(w * 0.58, h * 0.68) * (0.96 + drive.pressure * 0.08);
  const rx = 0.46 + state.clock * 0.12;
  const ry = -0.34 + state.clock * 0.17 + drive.twist * 0.22;
  const corners: Array<[number, number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? 0.7 : -0.7;
    const y = i & 2 ? 0.7 : -0.7;
    const z = i & 4 ? 0.7 : -0.7;
    corners.push(projectPoint(x, y, z, cx, cy, scale, rx, ry));
  }

  const boundaryAlpha = t < 1 ? t : t > 20 ? 0.85 + collapse * 0.15 : 1;
  for (let i = 0; i < density; i++) {
    const filament = state.filaments[i];
    const phase = filament.phase + state.clock * (0.28 + drive.filamentMotion * 1.8);
    const amplitude = filament.radius * filament.amplitude
      * (0.56 + drive.pressure * 0.75) * (1 - collapse * 0.94);
    ctx.beginPath();
    for (let step = 0; step <= 24; step++) {
      const u = step / 24;
      const angle = phase + u * filament.turns * Math.PI * 2;
      const swell = 1 + Math.sin(state.clock * 1.7 + u * 9 + filament.phase) * drive.pressure * 0.18;
      const x = Math.cos(angle) * amplitude * swell
        + Math.sin(u * Math.PI * 2 + phase * 0.4) * drive.twist * 0.16;
      const y = (u - 0.5) * 1.18;
      const z = Math.sin(angle) * amplitude * swell
        + Math.cos(u * Math.PI * 2 - phase) * drive.twist * 0.13;
      const point = projectPoint(x, y, z, cx, cy, scale, rx, ry);
      if (step === 0) ctx.moveTo(point[0], point[1]);
      else ctx.lineTo(point[0], point[1]);
    }
    const eventAccent = state.eventFrames > 0 && i % 4 === 0;
    const coolAccent = !eventAccent && filament.hue > 0.84 && drive.sparks > 0.52;
    ctx.strokeStyle = eventAccent ? state.eventColor : coolAccent ? '#8faeff' : '#edf1f3';
    ctx.globalAlpha = (0.28 + filament.amplitude * 0.31 + drive.pressure * 0.12)
      * boundaryAlpha * (eventAccent ? 1 : 0.88);
    ctx.lineWidth = (0.65 + drive.filamentDensity * 0.65 + drive.sparks * 0.16) * rc.s;
    ctx.stroke();
  }

  for (const spark of state.sparks) {
    const phase = spark.phase + state.clock * (0.24 + drive.sparks * 1.55);
    const x = spark.x + Math.sin(phase) * 0.045;
    const y = spark.y + Math.cos(phase * 0.82) * 0.045;
    const z = spark.z + Math.sin(phase * 0.64) * 0.06;
    const point = projectPoint(x, y, z, cx, cy, scale, rx, ry);
    const shimmer = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(phase * 2.1));
    ctx.globalAlpha = (0.08 + drive.sparks * 0.62) * shimmer * boundaryAlpha;
    ctx.fillStyle = state.eventFrames > 0 ? state.eventColor : '#8bc4ff';
    ctx.beginPath();
    ctx.arc(point[0], point[1], (spark.size * (0.65 + drive.sparks * 1.15)) * rc.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawCubeEdges(ctx, corners, (1.05 + drive.pressure * 0.25) * rc.s, 0.56 * boundaryAlpha);
  drawFrequencyRuler(ctx, cx, cy, scale, rc.s);
  drawDiagnostics(rc, state, a, drive, state.elapsedFrames / 60);

}
