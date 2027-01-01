import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, drawAngularMark, getGenerativeAudio, getGenerativeDelta,
  seededValue, seedFromString,
} from './shared';

export interface NetworkTypographyControls {
  displacement: number;
  fragmentation: number;
  reassembly: number;
  connection: number;
  scan: number;
  chromaticSplit: number;
}

export function deriveNetworkTypographyControls(motion: AudioMotion): NetworkTypographyControls {
  const a = getGenerativeAudio(motion);
  return {
    displacement: clamp01(a.bass * 0.44 + a.low * 0.38 + a.energy * 0.18),
    fragmentation: clamp01(a.high * 0.34 + a.flux * 0.42 + a.transient * 0.24),
    reassembly: clamp01(a.mid * 0.56 + a.movement * 0.28 + (1 - a.flux) * 0.16),
    connection: clamp01(a.mid * 0.52 + a.air * 0.22 + a.movement * 0.26),
    scan: clamp01(a.high * 0.52 + a.air * 0.24 + a.transient * 0.24),
    chromaticSplit: clamp01(a.flux * 0.48 + a.high * 0.32 + a.transient * 0.20),
  };
}

interface GraphNode {
  x: number;
  y: number;
  phase: number;
  label: string;
}

interface TypographyState {
  nodes: GraphNode[];
  elapsedFrames: number;
  clock: number;
  mutation: number;
  mutationClock: number;
}

const NODE_LABELS = ['A3', '7F', 'K9', '01', 'Δ', 'Ψ'];

function createState(seedText: string): TypographyState {
  const seed = seedFromString(seedText);
  const nodes: GraphNode[] = [];
  for (let i = 0; i < 62; i++) {
    nodes.push({
      x: 0.08 + seededValue(seed, i, 1) * 0.84,
      y: 0.12 + seededValue(seed, i, 2) * 0.76,
      phase: seededValue(seed, i, 3) * Math.PI * 2,
      label: i % 8 === 0 ? NODE_LABELS[Math.floor(seededValue(seed, i, 4) * NODE_LABELS.length)] : '',
    });
  }
  return { nodes, elapsedFrames: 0, clock: 0, mutation: 0, mutationClock: 0 };
}

function timelineSeconds(rc: StyleRenderCtx, elapsedFrames: number): number {
  const requested = rc.patch.exportConfig.durationSec;
  const duration = Number.isFinite(requested) && requested > 0 ? requested : 35;
  return ((elapsedFrames / 60) % duration) / duration * 35;
}

function drawSlicedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  rotation: number,
  fragmentation: number,
  phase: number,
  alpha: number,
  scaleX = 1,
  scaleY = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scaleX, scaleY);
  ctx.font = '900 ' + fontSize + 'px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4f5f6';
  ctx.globalAlpha = alpha;
  const width = ctx.measureText(text).width;
  const slices = 7;
  const sliceHeight = fontSize * 1.12 / slices;
  for (let slice = 0; slice < slices; slice++) {
    const offset = Math.sin(phase + slice * 1.73) * fragmentation * 38;
    const yOffset = Math.cos(phase * 0.7 + slice * 2.1) * fragmentation * 8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-width * 0.6 - 8, -fontSize * 0.56 + slice * sliceHeight,
      width * 1.2 + 16, sliceHeight + 1);
    ctx.clip();
    ctx.fillText(text, offset, yOffset);
    ctx.restore();
  }
  ctx.restore();
}

function nodePosition(
  node: GraphNode,
  tick: number,
  mx: number,
  my: number,
  w: number,
  h: number,
  scale: number,
): [number, number] {
  const x = mx + node.x * w + Math.sin(tick * 0.31 + node.phase) * 8 * scale;
  const y = my + node.y * h + Math.cos(tick * 0.27 + node.phase * 1.3) * 7 * scale;
  return [x, y];
}

function drawNodeGraph(rc: StyleRenderCtx, state: TypographyState, drive: NetworkTypographyControls): void {
  const { ctx, mx, my, w, h, s } = rc;
  const tick = Math.floor(state.elapsedFrames / 5);
  const positions = state.nodes.map((node) => nodePosition(node, tick, mx, my, w, h, s));
  const linkRange = 150 * s;
  ctx.save();
  ctx.lineWidth = Math.max(0.65, 0.9 * s);
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const dx = positions[i][0] - positions[j][0];
      const dy = positions[i][1] - positions[j][1];
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance >= linkRange) continue;
      ctx.strokeStyle = '#00ff66';
      ctx.globalAlpha = (1 - distance / linkRange) * (0.28 + drive.connection * 0.58);
      ctx.beginPath();
      ctx.moveTo(positions[i][0], positions[i][1]);
      ctx.lineTo(positions[j][0], positions[j][1]);
      ctx.stroke();
    }
  }
  for (let i = 0; i < positions.length; i++) {
    const radius = (1.4 + drive.scan * 1.6 + (i % 5) * 0.12) * s;
    ctx.fillStyle = '#f4f5f6';
    ctx.globalAlpha = 0.62 + drive.connection * 0.32;
    ctx.beginPath();
    ctx.arc(positions[i][0], positions[i][1], radius, 0, Math.PI * 2);
    ctx.fill();
    const label = state.nodes[i].label;
    if (label) {
      ctx.font = '400 ' + Math.max(6, 7 * s) + 'px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = '#d9e1dc';
      ctx.globalAlpha = 0.62;
      ctx.fillText(label, positions[i][0] + 4 * s, positions[i][1] - 3 * s);
    }
  }
  ctx.restore();
}

function drawPurpleTarget(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  seconds: number,
  bass: number,
  alpha: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(seconds * 5.2);
  const radius = (58 + (pulse * 0.48 + bass * 0.52) * 160) * scale;
  ctx.save();
  ctx.fillStyle = '#ad91e9';
  for (let i = 0; i < 52; i++) {
    const angle = i / 52 * Math.PI * 2;
    const dot = 2.0 + pulse * 0.7;
    ctx.globalAlpha = alpha * (0.58 + 0.32 * Math.sin(angle * 3 + seconds));
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius,
      dot * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawNetworkTypography(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(String(patch.seed) + ':network-typography'));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveNetworkTypographyControls(rc.motion);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.elapsedFrames += dt;
  state.clock += dt / 60 * (0.55 + a.movement * 0.45);
  state.mutationClock += dt;
  if (drive.fragmentation > 0.54 && state.mutationClock > 9) {
    state.mutation++;
    state.mutationClock = 0;
  }

  clearStage(rc);
  const t = timelineSeconds(rc, state.elapsedFrames);
  const cx = mx + w * 0.5;
  const cy = my + h * 0.5;
  const networkAlpha = t < 2 ? 0 : t < 4 ? (t - 2) / 2 : t < 20 ? 1 : t < 28 ? 1 - (t - 20) / 8 : 0;
  if (networkAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = networkAlpha;
    drawNodeGraph(rc, state, drive);
    ctx.restore();
  }

  const baseFont = Math.min(w * 0.155, h * 0.095);
  if (t < 4) {
    const reveal = clamp01((t - 0.7) / 2.3);
    drawSlicedText(ctx, 'SYNTHESIS', cx, cy, baseFont, 0,
      reveal * (0.22 + drive.fragmentation * 0.78), state.clock * 2.2,
      t < 0.5 ? 1 : 0.98, 1, 1);
  } else if (t < 12) {
    drawSlicedText(ctx, 'SYN', mx + w * 0.18, my + h * 0.25,
      baseFont * 0.74, -0.06, 0.45 + drive.fragmentation * 0.35, state.clock, 0.82);
    drawSlicedText(ctx, 'THES', mx + w * 0.72, my + h * 0.72,
      baseFont * 0.65, Math.PI * 0.93, 0.42 + drive.fragmentation * 0.38, state.clock + 1.8, 0.55);
    drawSlicedText(ctx, 'SIS', cx, cy, baseFont * 0.82, 0.04,
      0.32 + drive.fragmentation * 0.55, state.clock + 3.1, 0.7, 1.28, 0.68);
  } else if (t < 20) {
    const peak = clamp01(1 - Math.abs(t - 16) / 4);
    drawSlicedText(ctx, 'SYN', mx + w * 0.28, my + h * 0.30,
      baseFont * 0.82, -0.32, 0.48 + drive.fragmentation * 0.48, state.clock * 2, 0.82);
    drawSlicedText(ctx, 'THESIS', cx, cy, baseFont * 0.92,
      0.06, 0.6 + drive.fragmentation * 0.4, state.clock * 2.4, 0.88);
    drawSlicedText(ctx, 'SIS', mx + w * 0.78, my + h * 0.68,
      baseFont * 0.62, Math.PI * 0.48, 0.55 + drive.fragmentation * 0.35, state.clock * 2.7, 0.58);
    drawPurpleTarget(ctx, cx, cy, rc.s, t, a.bass, 0.42 + peak * 0.58);
  } else if (t < 28) {
    const deconstruct = clamp01((t - 20) / 8);
    drawSlicedText(ctx, deconstruct > 0.48 ? 'SYNTH' : 'SYNTHESIS',
      cx, cy, baseFont * (1.05 + deconstruct * 0.82), 0,
      0.62 + drive.fragmentation * 0.34, state.clock * 1.7, 0.92, 1.1, 0.9);
    if (t > 22) {
      drawPurpleTarget(ctx, cx, cy, rc.s, t, a.bass, (1 - deconstruct) * 0.72);
    }
  } else {
    const markAlpha = clamp01((t - 29) / 1.2) * (1 - clamp01((t - 34.2) / 0.8));
    drawAngularMark(ctx, cx, cy, Math.min(w, h) * 0.12, markAlpha);
  }
}
