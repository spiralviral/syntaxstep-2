import type { AudioMotion } from '../audioMotion';
import type { SoundRoleSignals } from '../soundEvents';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, getGenerativeAudio, getGenerativeDelta,
  seededValue, seedFromString,
} from './shared';

export interface MorphicNetworkControls {
  expansion: number;
  curvature: number;
  branching: number;
  splitting: number;
  erosion: number;
  mutation: number;
  fineDetail: number;
}

export function deriveMorphicNetworkControls(motion: AudioMotion, sound?: Partial<SoundRoleSignals>): MorphicNetworkControls {
  const a = getGenerativeAudio(motion);
  const kick = clamp01(sound?.kick ?? 0);
  const snare = clamp01(sound?.snare ?? 0);
  const bass = clamp01(sound?.bass ?? 0);
  const pluck = clamp01(sound?.pluck ?? 0);
  const glitch = clamp01(sound?.glitch ?? 0);
  const feedback = clamp01(sound?.feedback ?? 0);
  return {
    expansion: clamp01(a.bass * 0.68 + a.energy * 0.20 + bass * 0.12 + kick * 0.08),
    curvature: clamp01(a.low * 0.62 + a.movement * 0.30 + feedback * 0.08),
    branching: clamp01(a.mid * 0.50 + a.air * 0.14 + a.movement * 0.22 + pluck * 0.14),
    splitting: clamp01(a.high * 0.28 + a.flux * 0.36 + a.transient * 0.16 + glitch * 0.12 + snare * 0.08),
    erosion: clamp01(a.low * 0.35 + a.high * 0.20 + (1 - a.energy) * 0.35 + feedback * 0.10),
    mutation: clamp01(a.flux * 0.54 + a.transient * 0.28 + glitch * 0.18),
    fineDetail: clamp01(a.high * 0.62 + a.air * 0.22 + snare * 0.10 + pluck * 0.06),
  };
}

interface MeshPoint { ring: number; segment: number; phase: number; }
interface OuterNode { angle: number; phase: number; }
interface MorphicState {
  points: MeshPoint[];
  screenX: Float32Array;
  screenY: Float32Array;
  nodes: OuterNode[];
  pixelSeed: number;
  clock: number;
  elapsedFrames: number;
}

const SEGMENTS = 32;
const RINGS = 5;

function createState(seedText: string): MorphicState {
  const seed = seedFromString(seedText);
  const points: MeshPoint[] = [];
  for (let ring = 1; ring <= RINGS; ring++) {
    for (let segment = 0; segment < SEGMENTS; segment++) {
      points.push({
        ring,
        segment,
        phase: seededValue(seed, ring, segment, 1) * Math.PI * 2,
      });
    }
  }
  const nodes: OuterNode[] = [];
  for (let i = 0; i < 12; i++) {
    nodes.push({
      angle: i / 12 * Math.PI * 2,
      phase: seededValue(seed, i, 2) * Math.PI * 2,
    });
  }
  return {
    points,
    screenX: new Float32Array(points.length),
    screenY: new Float32Array(points.length),
    nodes,
    pixelSeed: seed,
    clock: 0,
    elapsedFrames: 0,
  };
}

function timelineSeconds(rc: StyleRenderCtx, elapsedFrames: number): number {
  const requested = rc.patch.exportConfig.durationSec;
  const duration = Number.isFinite(requested) && requested > 0 ? requested : 27;
  return ((elapsedFrames / 60) % duration) / duration * 27;
}

function drawDotGrid(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  w: number,
  h: number,
  unit: number,
  alpha: number,
): void {
  ctx.save();
  ctx.fillStyle = '#d6dde1';
  ctx.globalAlpha = alpha;
  const spacing = 38 * unit;
  const radius = Math.max(0.55, 0.85 * unit);
  for (let y = my + 12 * unit; y < my + h; y += spacing) {
    for (let x = mx + 12 * unit; x < mx + w; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPixelCore(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unit: number,
  seed: number,
  seconds: number,
  alpha: number,
  sizeScale: number,
): void {
  const cells = 9;
  const size = 36 * unit * sizeScale;
  const cell = size / cells;
  const jitter = Math.sin(seconds * 1.7) * 0.65 * unit;
  ctx.save();
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const value = seededValue(seed, x, y, 77);
      if (value < 0.17) continue;
      ctx.fillStyle = value > 0.82 ? '#e0e3e5' : value > 0.52 ? '#aeb5ba' : '#737c83';
      const block = cell * (value > 0.7 ? 0.96 : 0.78);
      ctx.globalAlpha = alpha * (0.55 + value * 0.4);
      ctx.fillRect(cx - size * 0.5 + x * cell + jitter,
        cy - size * 0.5 + y * cell, block, block);
    }
  }
  ctx.restore();
}

export function drawMorphicNetwork(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(String(patch.seed) + ':morphic-network'));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveMorphicNetworkControls(rc.motion, rc.sound);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.elapsedFrames += dt;
  state.clock += dt / 60 * (0.5 + a.movement * 0.5);

  clearStage(rc);
  const t = timelineSeconds(rc, state.elapsedFrames);
  const emergence = t < 3 ? clamp01(t / 3) : 1;
  const flower = t >= 3 && t < 10 ? 1 : 0;
  const chaos = t >= 10 && t < 18 ? 1 : 0;
  const starPhase = t >= 18 && t < 24 ? 1 : 0;
  const collapse = t >= 24 ? clamp01((t - 24) / 3) : 0;
  drawDotGrid(ctx, mx, my, w, h, rc.s, t >= 24 ? 0.14 * (1 - collapse) : 0.11);

  const cx = mx + w * 0.5;
  const cy = my + h * 0.51;
  const maxRadius = Math.min(w, h) * 0.255;
  const activeScale = (0.22 + emergence * 0.78) * (0.82 + drive.expansion * 0.26)
    * (1 - collapse * 0.96);
  const petalCount = t < 3 ? 6 : flower ? 9 + Math.round(drive.branching * 1.5)
    : chaos ? 10 + Math.round(drive.branching * 2)
      : starPhase ? (Math.floor((t - 18) / 2) % 2 === 0 ? 5 : 6) : 6;
  const shapeAmplitude = 0.10 + drive.curvature * 0.12 + flower * 0.18 + chaos * 0.28 + starPhase * 0.06;
  const irregularity = chaos * (0.08 + drive.erosion * 0.18) + drive.splitting * 0.035;
  const jitterFrame = Math.floor(state.elapsedFrames / 3);
  const centroid = clamp01(rc.motion.centroid);
  const stereo = Math.max(-1, Math.min(1, rc.motion.stereo));

  for (let i = 0; i < state.points.length; i++) {
    const point = state.points[i];
    const angle = point.segment / SEGMENTS * Math.PI * 2;
    const radial = point.ring / RINGS;
    const petal = Math.sin(angle * petalCount + state.clock * 1.45 + point.phase * 0.16);
    const secondary = Math.sin(angle * (petalCount * 2 + 1) - state.clock * 0.91 + point.phase * 0.72);
    const organic = Math.sin(angle * 2.3 + state.clock * 0.72 + point.phase) * irregularity;
    const branchCount = 5 + Math.round(drive.branching * 7);
    const branch = Math.pow(Math.max(0,
      Math.cos(angle * branchCount - state.clock * 0.54 + point.phase)), 4);
    const splitCount = 13 + Math.round(drive.splitting * 9);
    const splitWave = Math.sin(angle * splitCount + jitterFrame * 0.18 + point.phase * 2);
    const fine = Math.sin(angle * 5 + point.phase * 2 + state.clock * 1.9)
      * drive.fineDetail * 0.025;
    const glitch = Math.sin(jitterFrame + point.phase * 4) * irregularity * drive.mutation * 0.08;
    const radialWarp = 1 + petal * shapeAmplitude * radial + secondary * drive.curvature * 0.035
      + organic * radial + branch * drive.branching * 0.11
      + splitWave * drive.splitting * 0.045 + fine + glitch;
    const radius = maxRadius * radial * activeScale * radialWarp;
    const xWarp = Math.sin(angle * 3 + state.clock * 0.64 + point.phase)
      * drive.curvature * 0.035 + stereo * 0.045;
    const yWarp = Math.cos(angle * 4 - state.clock * 0.78 + point.phase)
      * drive.branching * 0.028 + (centroid - 0.5) * 0.055;
    state.screenX[i] = cx + Math.cos(angle) * radius * (1 + xWarp);
    state.screenY[i] = cy + Math.sin(angle) * radius * (1 + yWarp);
  }

  const meshAlpha = emergence * (1 - collapse) * (0.48 + drive.fineDetail * 0.18);
  ctx.save();
  ctx.strokeStyle = '#e6ecef';
  ctx.lineWidth = Math.max(0.6, 0.78 * rc.s);
  ctx.globalAlpha = meshAlpha;
  ctx.beginPath();
  for (let ring = 0; ring < RINGS; ring++) {
    for (let segment = 0; segment < SEGMENTS; segment++) {
      const index = ring * SEGMENTS + segment;
      const next = ring * SEGMENTS + (segment + 1) % SEGMENTS;
      const eroded = seededValue(state.pixelSeed, ring, segment, 31)
        < drive.erosion * (0.035 + chaos * 0.19);
      if (eroded) continue;
      ctx.moveTo(state.screenX[index], state.screenY[index]);
      ctx.lineTo(state.screenX[next], state.screenY[next]);
      if (ring < RINGS - 1) {
        const outer = (ring + 1) * SEGMENTS + segment;
        const diagonal = (ring + 1) * SEGMENTS + (segment + 1) % SEGMENTS;
        ctx.moveTo(state.screenX[index], state.screenY[index]);
        ctx.lineTo(state.screenX[outer], state.screenY[outer]);
        const diagonalStride = Math.max(2, 8 - Math.round(drive.splitting * 6));
        if (segment % diagonalStride === 0) {
          ctx.moveTo(state.screenX[index], state.screenY[index]);
          ctx.lineTo(state.screenX[diagonal], state.screenY[diagonal]);
        }
      }
    }
  }
  ctx.stroke();
  ctx.restore();

  const outerOffset = (RINGS - 1) * SEGMENTS;
  const nodeRadius = maxRadius * (1.28 + drive.branching * 0.22 - chaos * 0.22) * activeScale;
  ctx.save();
  ctx.strokeStyle = '#56e47e';
  ctx.fillStyle = '#56e47e';
  ctx.lineWidth = Math.max(0.8, 1 * rc.s);
  ctx.globalAlpha = emergence * (1 - collapse) * (0.56 + drive.branching * 0.38);
  ctx.beginPath();
  for (let i = 0; i < state.nodes.length; i++) {
    const node = state.nodes[i];
    const meshIndex = outerOffset + Math.floor(i * SEGMENTS / state.nodes.length);
    const angle = node.angle + Math.sin(state.clock * 0.55 + node.phase) * chaos * 0.12;
    const radius = nodeRadius * (1 + Math.sin(state.clock + node.phase) * drive.expansion * 0.07);
    const nx = cx + Math.cos(angle) * radius;
    const ny = cy + Math.sin(angle) * radius;
    ctx.moveTo(state.screenX[meshIndex], state.screenY[meshIndex]);
    ctx.lineTo(nx, ny);
  }
  ctx.stroke();
  for (let i = 0; i < state.nodes.length; i++) {
    const node = state.nodes[i];
    const angle = node.angle + Math.sin(state.clock * 0.55 + node.phase) * chaos * 0.12;
    const radius = nodeRadius * (1 + Math.sin(state.clock + node.phase) * drive.expansion * 0.07);
    const nx = cx + Math.cos(angle) * radius;
    const ny = cy + Math.sin(angle) * radius;
    const dotRadius = (3.2 + drive.expansion * 2.0 + drive.fineDetail * 1.2
      + (i % 3) * 0.6) * rc.s;
    ctx.beginPath();
    ctx.arc(nx, ny, dotRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // The pixel error has its own fixed-time jitter and does not follow audio.
  const pixelFade = t >= 18 ? 1 - clamp01((t - 18) / 6) : 1;
  const pixelSize = t >= 18 ? 1 - clamp01((t - 18) / 6) * 0.42 : 1;
  drawPixelCore(ctx, cx, cy, rc.s, state.pixelSeed, state.elapsedFrames / 60,
    pixelFade, pixelSize);
}
