import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, drawCrosshair, drawSystemHeading, getGenerativeAudio, getGenerativeDelta,
  projectPoint, seededValue, seedFromString,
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

export function deriveMorphicNetworkControls(motion: AudioMotion): MorphicNetworkControls {
  const a = getGenerativeAudio(motion);
  return {
    expansion: clamp01(a.bass * 0.76 + a.energy * 0.24),
    curvature: clamp01(a.low * 0.68 + a.movement * 0.32),
    branching: clamp01(a.mid * 0.58 + a.air * 0.16 + a.movement * 0.26),
    splitting: clamp01(a.high * 0.34 + a.flux * 0.46 + a.transient * 0.20),
    erosion: clamp01(a.low * 0.38 + a.high * 0.22 + (1 - a.energy) * 0.40),
    mutation: clamp01(a.flux * 0.62 + a.transient * 0.38),
    fineDetail: clamp01(a.high * 0.72 + a.air * 0.28),
  };
}

interface Node { x: number; y: number; z: number; phase: number; weight: number; }
interface Edge { a: number; b: number; phase: number; }
interface MorphicState {
  nodes: Node[];
  edges: Edge[];
  screenX: Float32Array;
  screenY: Float32Array;
  depth: Float32Array;
  clock: number;
  mutationClock: number;
  mutation: number;
  previousMutation: number;
  pixelMask: Uint8Array;
}

function createState(seedText: string): MorphicState {
  const seed = seedFromString(seedText);
  const nodes: Node[] = [];
  const count = 76;
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = golden * i;
    nodes.push({
      x: Math.cos(angle) * radius,
      y,
      z: Math.sin(angle) * radius,
      phase: seededValue(seed, i, 1) * Math.PI * 2,
      weight: 0.4 + seededValue(seed, i, 2) * 0.9,
    });
  }
  const edges: Edge[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const nearest: Array<{ index: number; distance: number }> = [];
    for (let j = 0; j < count; j++) {
      if (i === j) continue;
      const dx = nodes[i].x - nodes[j].x;
      const dy = nodes[i].y - nodes[j].y;
      const dz = nodes[i].z - nodes[j].z;
      nearest.push({ index: j, distance: dx * dx + dy * dy + dz * dz });
    }
    nearest.sort((a, b) => a.distance - b.distance);
    for (let k = 0; k < 3; k++) {
      const j = nearest[k].index;
      const key = i < j ? `${i}:${j}` : `${j}:${i}`;
      if (used.has(key)) continue;
      used.add(key);
      edges.push({ a: i, b: j, phase: seededValue(seed, i, j) * Math.PI * 2 });
    }
  }
  const pixelMask = new Uint8Array(13 * 13);
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 13; x++) {
      const mirroredX = Math.min(x, 12 - x);
      pixelMask[y * 13 + x] = seededValue(seed, mirroredX, y, 9) > 0.34 ? 1 : 0;
    }
  }
  return {
    nodes, edges,
    screenX: new Float32Array(count),
    screenY: new Float32Array(count),
    depth: new Float32Array(count),
    clock: 0,
    mutationClock: 0,
    mutation: 0,
    previousMutation: 0,
    pixelMask,
  };
}

export function drawMorphicNetwork(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(`${patch.seed}:morphic-network`));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveMorphicNetworkControls(rc.motion);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.clock += dt * (0.006 + a.movement * 0.012 + a.bass * 0.004);
  state.mutationClock += dt;
  if ((drive.mutation > 0.48 && state.mutationClock > 7) ||
      (drive.branching > 0.74 && state.mutationClock > 22)) {
    state.mutation = (state.mutation + 1 + Math.floor(drive.splitting * 3)) % 97;
    state.mutationClock = 0;
  }
  state.previousMutation = drive.mutation;

  clearStage(rc);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.53;
  const scale = Math.min(w, h) * 0.34;
  const rx = 0.28 + state.clock * 0.22 + drive.curvature * 0.16;
  const ry = state.clock * 0.31 + drive.expansion * 0.12;
  for (let i = 0; i < state.nodes.length; i++) {
    const node = state.nodes[i];
    const wave = Math.sin(state.clock * 1.7 + node.phase + node.y * 4);
    const radius = 0.78 + drive.expansion * 0.18 + wave * (0.025 + drive.curvature * 0.08);
    const x = node.x * radius + Math.sin(node.y * 5 + state.clock + node.phase) * drive.curvature * 0.075;
    const y = node.y * radius + Math.cos(node.x * 4 - state.clock * 0.7) * drive.branching * 0.035;
    const z = node.z * radius + wave * drive.splitting * 0.065;
    const point = projectPoint(x, y, z, cx, cy, scale, rx, ry);
    state.screenX[i] = point[0];
    state.screenY[i] = point[1];
    state.depth[i] = point[2];
  }

  ctx.save();
  ctx.lineWidth = Math.max(0.7, 0.85 * rc.s);
  ctx.strokeStyle = '#58636a';
  ctx.globalAlpha = 0.54;
  ctx.beginPath();
  for (let i = 0; i < state.edges.length; i++) {
    const edge = state.edges[i];
    const active = (i + state.mutation) % 13 !== 0;
    if (!active) continue;
    ctx.moveTo(state.screenX[edge.a], state.screenY[edge.a]);
    ctx.lineTo(state.screenX[edge.b], state.screenY[edge.b]);
  }
  ctx.stroke();

  ctx.strokeStyle = '#66db83';
  ctx.globalAlpha = 0.78;
  ctx.beginPath();
  for (let i = 0; i < state.edges.length; i++) {
    const edge = state.edges[i];
    if ((i + state.mutation) % 13 !== 0 || (i + state.mutation) % 3 !== 0) continue;
    const ax = state.screenX[edge.a], ay = state.screenY[edge.a];
    const bx = state.screenX[edge.b], by = state.screenY[edge.b];
    const mxp = (ax + bx) * 0.5, myp = (ay + by) * 0.5;
    ctx.moveTo(ax, ay);
    ctx.lineTo(mxp, myp);
    ctx.lineTo(bx, by);
    if (drive.branching > 0.22) {
      const offset = (Math.sin(edge.phase + state.clock) * drive.branching * 12) * rc.s;
      ctx.moveTo(mxp, myp);
      ctx.lineTo(mxp + offset, myp - (7 + drive.branching * 16) * rc.s);
    }
  }
  ctx.stroke();

  for (let i = 0; i < state.nodes.length; i++) {
    const radius = (1.1 + state.nodes[i].weight * 1.8 + drive.fineDetail * 1.4) * rc.s;
    ctx.fillStyle = i % 8 === state.mutation % 8 ? '#a8ffb6' : '#66db83';
    ctx.globalAlpha = 0.55 + clamp01((1.2 - state.depth[i]) * 0.22);
    ctx.beginPath();
    ctx.arc(state.screenX[i], state.screenY[i], radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const coreSize = Math.min(w, h) * 0.16;
  const pixel = coreSize / 13;
  ctx.save();
  ctx.globalAlpha = 0.92;
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 13; x++) {
      const on = state.pixelMask[y * 13 + x];
      if (!on) continue;
      const level = seededValue(state.mutation + 11, x, y);
      ctx.fillStyle = level > 0.78 && drive.fineDetail > 0.35 ? '#66db83' : level > 0.45 ? '#a9b2b8' : '#f4f7f5';
      const inset = pixel * (0.08 + drive.splitting * 0.09);
      ctx.fillRect(cx - coreSize * 0.5 + x * pixel + inset, cy - coreSize * 0.5 + y * pixel + inset,
        pixel - inset * 2, pixel - inset * 2);
    }
  }
  ctx.restore();
  drawCrosshair(ctx, cx, cy, coreSize * (0.58 + drive.expansion * 0.13), '#66db83');
  drawSystemHeading(rc, 'MORPHIC NETWORK', 'FIELD TOPOLOGY / LIVE STRUCTURAL MUTATION', '#66db83');
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `400 ${Math.max(8, 9 * rc.s)}px ui-monospace, monospace`;
  ctx.fillStyle = '#a9b2b8';
  ctx.fillText(`NODES ${state.nodes.length}  EDGES ${state.edges.length}`, mx + w - 22 * rc.s, my + 20 * rc.s);
  ctx.fillText(`MUTATION ${String(state.mutation).padStart(2, '0')}`, mx + w - 22 * rc.s, my + 34 * rc.s);
  ctx.restore();
}
