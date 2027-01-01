import type { AudioMotion } from '../audioMotion';
import type { SoundRoleSignals } from '../soundEvents';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, getGenerativeAudio, getGenerativeDelta,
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

export function deriveNetworkTypographyControls(motion: AudioMotion, sound?: Partial<SoundRoleSignals>): NetworkTypographyControls {
  const a = getGenerativeAudio(motion);
  const kick = clamp01(sound?.kick ?? 0);
  const snare = clamp01(sound?.snare ?? 0);
  const bass = clamp01(sound?.bass ?? 0);
  const pluck = clamp01(sound?.pluck ?? 0);
  const glitch = clamp01(sound?.glitch ?? 0);
  const feedback = clamp01(sound?.feedback ?? 0);
  return {
    displacement: clamp01(a.bass * 0.40 + a.low * 0.34 + a.energy * 0.16 + kick * 0.10),
    fragmentation: clamp01(a.high * 0.26 + a.flux * 0.35 + a.transient * 0.19 + glitch * 0.12 + snare * 0.08),
    reassembly: clamp01(a.mid * 0.46 + a.movement * 0.24 + (1 - a.flux) * 0.14 + pluck * 0.16),
    connection: clamp01(a.mid * 0.46 + a.air * 0.20 + a.movement * 0.22 + feedback * 0.12),
    scan: clamp01(a.high * 0.43 + a.air * 0.20 + a.transient * 0.19 + snare * 0.08 + glitch * 0.10),
    chromaticSplit: clamp01(a.flux * 0.38 + a.high * 0.26 + a.transient * 0.16 + glitch * 0.12 + snare * 0.08),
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
  chromaticSplit = fragmentation,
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
  const split = chromaticSplit * fontSize * 0.045;
  ctx.globalAlpha = alpha * chromaticSplit * 0.18;
  ctx.fillStyle = '#ad91e9';
  ctx.fillText(text, -split, split * 0.22);
  ctx.fillStyle = '#00ff66';
  ctx.fillText(text, split, -split * 0.18);
  ctx.fillStyle = '#f4f5f6';
  ctx.globalAlpha = alpha;
  const slices = 9;
  const sliceHeight = fontSize * 1.12 / slices;
  for (let slice = 0; slice < slices; slice++) {
    const offset = Math.sin(phase + slice * 1.73) * fragmentation * fontSize * 0.36;
    const yOffset = Math.cos(phase * 0.7 + slice * 2.1) * fragmentation * fontSize * 0.075;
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
  clock: number,
  mx: number,
  my: number,
  w: number,
  h: number,
  scale: number,
  drive: NetworkTypographyControls,
): [number, number] {
  const drift = 5 + drive.displacement * 9 + drive.scan * 3;
  const x = mx + node.x * w + Math.sin(clock * 0.31 + node.phase) * drift * scale
    + Math.cos(clock * 0.11 + node.phase * 1.7) * drive.reassembly * 4 * scale;
  const y = my + node.y * h + Math.cos(clock * 0.27 + node.phase * 1.3) * drift * 0.82 * scale
    + Math.sin(clock * 0.17 + node.phase * 0.7) * drive.displacement * 3 * scale;
  return [x, y];
}

function drawNodeGraph(rc: StyleRenderCtx, state: TypographyState, drive: NetworkTypographyControls): void {
  const { ctx, mx, my, w, h, s } = rc;
  const positions = state.nodes.map((node) =>
    nodePosition(node, state.clock, mx, my, w, h, s, drive));
  const linkRange = 136 * s * (0.78 + drive.connection * 0.50 + drive.reassembly * 0.12);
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
  const drive = deriveNetworkTypographyControls(rc.motion, rc.sound);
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
  const fracture = drive.fragmentation * (1 - drive.reassembly * 0.26);
  const typeScaleX = 1 + drive.displacement * 0.13 - drive.reassembly * 0.035;
  const typeScaleY = 1 + drive.displacement * 0.075;
  const glitchPhase = state.clock * 2.2 + state.mutation * 0.73;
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
      reveal * (0.22 + fracture * 0.78), glitchPhase,
      t < 0.5 ? 1 : 0.98, typeScaleX, typeScaleY, drive.chromaticSplit);
  } else if (t < 12) {
    drawSlicedText(ctx, 'SYN', mx + w * 0.18, my + h * 0.25,
      baseFont * 0.74, -0.06, 0.45 + fracture * 0.35, glitchPhase, 0.82, typeScaleX, typeScaleY, drive.chromaticSplit);
    drawSlicedText(ctx, 'THES', mx + w * 0.72, my + h * 0.72,
      baseFont * 0.65, Math.PI * 0.93, 0.42 + fracture * 0.38, glitchPhase + 1.8, 0.55, typeScaleX, typeScaleY, drive.chromaticSplit);
    drawSlicedText(ctx, 'SIS', cx, cy, baseFont * 0.82, 0.04,
      0.32 + fracture * 0.55, glitchPhase + 3.1, 0.7, 1.28 * typeScaleX, 0.68 * typeScaleY, drive.chromaticSplit);
  } else if (t < 20) {
    const peak = clamp01(1 - Math.abs(t - 16) / 4);
    drawSlicedText(ctx, 'SYN', mx + w * 0.28, my + h * 0.30,
      baseFont * 0.82, -0.32, 0.48 + fracture * 0.48, glitchPhase * 0.92, 0.82, typeScaleX, typeScaleY, drive.chromaticSplit);
    drawSlicedText(ctx, 'THESIS', cx, cy, baseFont * 0.92,
      0.06, 0.6 + fracture * 0.4, glitchPhase * 1.12, 0.88, typeScaleX, typeScaleY, drive.chromaticSplit);
    drawSlicedText(ctx, 'SIS', mx + w * 0.78, my + h * 0.68,
      baseFont * 0.62, Math.PI * 0.48, 0.55 + fracture * 0.35, glitchPhase * 1.22, 0.58, typeScaleX, typeScaleY, drive.chromaticSplit);
    drawPurpleTarget(ctx, cx, cy, rc.s, t, a.bass, 0.42 + peak * 0.58);
  } else if (t < 28) {
    const deconstruct = clamp01((t - 20) / 8);
    const finalFracture = (0.62 + fracture * 0.34) * (1 - drive.reassembly * 0.20);
    drawSlicedText(ctx, deconstruct > 0.48 ? 'SYNTH' : 'SYNTHESIS',
      cx, cy, baseFont * (1.05 + deconstruct * 0.82), 0,
      finalFracture, glitchPhase * 0.78, 0.92, 1.1 * typeScaleX, 0.9 * typeScaleY, drive.chromaticSplit);
    if (t > 22) {
      drawPurpleTarget(ctx, cx, cy, rc.s, t, a.bass, (1 - deconstruct) * 0.72);
    }
  }
}
