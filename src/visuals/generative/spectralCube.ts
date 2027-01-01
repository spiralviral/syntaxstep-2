import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, drawSystemHeading, getGenerativeAudio, getGenerativeDelta,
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

export function deriveSpectralCubeControls(motion: AudioMotion): SpectralCubeControls {
  const a = getGenerativeAudio(motion);
  return {
    pressure: clamp01(a.bass * 0.82 + a.energy * 0.18),
    twist: clamp01(a.low * 0.56 + a.mid * 0.24 + a.movement * 0.20),
    filamentDensity: clamp01(a.mid * 0.52 + a.high * 0.30 + a.air * 0.18),
    filamentMotion: clamp01(a.low * 0.28 + a.mid * 0.30 + a.flux * 0.42),
    sparks: clamp01(a.high * 0.44 + a.air * 0.18 + a.transient * 0.38),
    spectralBurst: clamp01(a.flux * 0.68 + a.transient * 0.32),
  };
}

interface Filament {
  phase: number;
  turns: number;
  radius: number;
  amplitude: number;
  hue: number;
}
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; }
interface CubeState {
  filaments: Filament[];
  sparks: Spark[];
  clock: number;
  previousBurst: number;
}

function createState(seedText: string): CubeState {
  const seed = seedFromString(seedText);
  const filaments: Filament[] = [];
  for (let i = 0; i < 64; i++) {
    filaments.push({
      phase: seededValue(seed, i, 1) * Math.PI * 2,
      turns: 1.2 + seededValue(seed, i, 2) * 5.8,
      radius: 0.12 + seededValue(seed, i, 3) * 0.29,
      amplitude: 0.55 + seededValue(seed, i, 4) * 0.45,
      hue: seededValue(seed, i, 5),
    });
  }
  const sparks: Spark[] = [];
  for (let i = 0; i < 22; i++) {
    const angle = seededValue(seed, i, 6) * Math.PI * 2;
    sparks.push({
      x: Math.cos(angle) * 0.35,
      y: (seededValue(seed, i, 7) - 0.5) * 1.2,
      z: Math.sin(angle) * 0.35,
      vx: Math.cos(angle) * 0.002,
      vy: (seededValue(seed, i, 8) - 0.5) * 0.003,
      vz: Math.sin(angle) * 0.002,
      life: seededValue(seed, i, 9),
    });
  }
  return { filaments, sparks, clock: 0, previousBurst: 0 };
}

function drawCubeEdges(
  ctx: CanvasRenderingContext2D, points: Array<[number, number, number]>,
  scale: number,
): void {
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3],
    [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  ctx.save();
  ctx.strokeStyle = '#d5dde2';
  ctx.globalAlpha = 0.58;
  ctx.lineWidth = Math.max(0.9, scale);
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(points[a][0], points[a][1]);
    ctx.lineTo(points[b][0], points[b][1]);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawSpectralCube(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(`${patch.seed}:spectral-cube`));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveSpectralCubeControls(rc.motion);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.clock += dt * (0.005 + drive.filamentMotion * 0.018);
  state.previousBurst = drive.spectralBurst;

  clearStage(rc);
  const cx = mx + w * 0.5, cy = my + h * 0.53;
  const scale = Math.min(w, h) * 0.34;
  const rx = 0.56 + state.clock * 0.20;
  const ry = -0.42 + state.clock * 0.29 + drive.twist * 0.34;
  const corners: Array<[number, number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? 0.7 : -0.7;
    const y = i & 2 ? 0.7 : -0.7;
    const z = i & 4 ? 0.7 : -0.7;
    corners.push(projectPoint(x, y, z, cx, cy, scale, rx, ry));
  }

  const density = Math.round(18 + drive.filamentDensity * 46);
  for (let i = 0; i < density; i++) {
    const filament = state.filaments[i];
    const phase = filament.phase + state.clock * (0.35 + drive.filamentMotion * 1.8);
    const amplitude = filament.radius * filament.amplitude * (0.6 + drive.pressure * 0.68);
    ctx.beginPath();
    for (let step = 0; step <= 22; step++) {
      const t = step / 22;
      const angle = phase + t * filament.turns * Math.PI * 2;
      const x = Math.cos(angle) * amplitude + Math.sin(t * Math.PI * 2 + phase * 0.4) * drive.twist * 0.16;
      const y = (t - 0.5) * 1.23;
      const z = Math.sin(angle) * amplitude + Math.cos(t * Math.PI * 2 - phase) * drive.twist * 0.13;
      const point = projectPoint(x, y, z, cx, cy, scale, rx, ry);
      if (step === 0) ctx.moveTo(point[0], point[1]);
      else ctx.lineTo(point[0], point[1]);
    }
    ctx.strokeStyle = filament.hue > 0.78 ? '#3988ff' : filament.hue > 0.42 ? '#ff7a24' : '#e7edf0';
    ctx.globalAlpha = 0.22 + filament.amplitude * 0.34 + drive.sparks * 0.12;
    ctx.lineWidth = (0.65 + drive.filamentDensity * 0.75) * rc.s;
    ctx.stroke();
  }

  drawCubeEdges(ctx, corners, 1.2 * rc.s);
  const normalizedDelta = Math.max(0, drive.sparks - 0.55);
  for (let i = 0; i < state.sparks.length; i++) {
    const spark = state.sparks[i];
    spark.x += spark.vx * dt * (1 + drive.pressure * 3);
    spark.y += spark.vy * dt * (1 + drive.twist * 2);
    spark.z += spark.vz * dt * (1 + drive.pressure * 3);
    if (Math.abs(spark.x) > 0.66 || Math.abs(spark.y) > 0.66 || Math.abs(spark.z) > 0.66) {
      spark.vx *= -1; spark.vy *= -1; spark.vz *= -1;
      spark.x = Math.max(-0.64, Math.min(0.64, spark.x));
      spark.y = Math.max(-0.64, Math.min(0.64, spark.y));
      spark.z = Math.max(-0.64, Math.min(0.64, spark.z));
    }
    const point = projectPoint(spark.x, spark.y, spark.z, cx, cy, scale, rx, ry);
    const radius = (1.2 + normalizedDelta * 3 + a.transient * 2) * rc.s;
    ctx.fillStyle = i % 3 === 0 ? '#3988ff' : '#ff7a24';
    ctx.globalAlpha = 0.28 + drive.sparks * 0.62;
    ctx.fillRect(point[0] - radius, point[1] - radius, radius * 2, radius * 2);
  }

  drawSystemHeading(rc, 'SPECTRAL CUBE', 'VOLUMETRIC FILAMENTS / RESONANT BOUNDARY', '#ff8538');
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `400 ${Math.max(8, 9 * rc.s)}px ui-monospace, monospace`;
  ctx.fillStyle = '#3988ff';
  ctx.fillText(`FILAMENTS ${density}`, mx + w - 22 * rc.s, my + 20 * rc.s);
  ctx.fillStyle = '#ff8538';
  ctx.fillText(`PRESSURE ${Math.round(drive.pressure * 100)}%`, mx + w - 22 * rc.s, my + 34 * rc.s);
  ctx.restore();
}
