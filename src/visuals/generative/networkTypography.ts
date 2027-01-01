import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, drawSystemHeading, getGenerativeAudio, getGenerativeDelta, seededValue, seedFromString,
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

interface GraphNode { x: number; y: number; phase: number; link: number; }
interface TypographyState {
  nodes: GraphNode[];
  clock: number;
  mutation: number;
  mutationClock: number;
}

function createState(seedText: string): TypographyState {
  const seed = seedFromString(seedText);
  const nodes: GraphNode[] = [];
  for (let i = 0; i < 68; i++) {
    nodes.push({
      x: 0.08 + seededValue(seed, i, 1) * 0.84,
      y: 0.18 + seededValue(seed, i, 2) * 0.66,
      phase: seededValue(seed, i, 3) * Math.PI * 2,
      link: Math.floor(seededValue(seed, i, 4) * 6),
    });
  }
  return { nodes, clock: 0, mutation: 0, mutationClock: 0 };
}

function drawGlyph(
  ctx: CanvasRenderingContext2D, character: string, x: number, y: number,
  width: number, height: number, fragmentation: number, phase: number, index: number,
): void {
  const slices = 5;
  for (let slice = 0; slice < slices; slice++) {
    const sliceHeight = height / slices + 1;
    const jitter = Math.sin(phase + index * 1.7 + slice * 2.1) * fragmentation * 10;
    const offsetY = (slice - 2) * fragmentation * 1.7;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 2, y - height * 0.5 + slice * height / slices, width + 4, sliceHeight);
    ctx.clip();
    ctx.fillText(character, x + jitter, y + offsetY);
    ctx.restore();
  }
}

export function drawNetworkTypography(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(`${patch.seed}:network-typography`));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveNetworkTypographyControls(rc.motion);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.clock += dt * (0.004 + a.movement * 0.014);
  state.mutationClock += dt;
  if (drive.fragmentation > 0.48 && state.mutationClock > 9) {
    state.mutation++;
    state.mutationClock = 0;
  }

  clearStage(rc);
  const top = my + h * 0.5;
  const left = mx + w * 0.13;
  const right = mx + w * 0.87;
  const graphTop = my + h * 0.20;
  const graphBottom = my + h * 0.82;

  ctx.save();
  ctx.lineWidth = 0.8 * rc.s;
  ctx.strokeStyle = '#315b42';
  ctx.globalAlpha = 0.48 + drive.connection * 0.36;
  ctx.beginPath();
  for (let i = 0; i < state.nodes.length; i++) {
    const node = state.nodes[i];
    const x = mx + node.x * w + Math.sin(state.clock + node.phase) * drive.displacement * 13 * rc.s;
    const y = graphTop + node.y * (graphBottom - graphTop) + Math.cos(state.clock * 0.8 + node.phase) * drive.displacement * 8 * rc.s;
    const next = state.nodes[(i + state.mutation + node.link + 1) % state.nodes.length];
    const nx = mx + next.x * w + Math.sin(state.clock + next.phase) * drive.displacement * 13 * rc.s;
    const ny = graphTop + next.y * (graphBottom - graphTop) + Math.cos(state.clock * 0.8 + next.phase) * drive.displacement * 8 * rc.s;
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
  }
  ctx.stroke();

  for (let i = 0; i < state.nodes.length; i++) {
    const node = state.nodes[i];
    const x = mx + node.x * w + Math.sin(state.clock + node.phase) * drive.displacement * 13 * rc.s;
    const y = graphTop + node.y * (graphBottom - graphTop) + Math.cos(state.clock * 0.8 + node.phase) * drive.displacement * 8 * rc.s;
    const radius = (1.2 + drive.scan * 1.7 + (i % 7) * 0.12) * rc.s;
    ctx.fillStyle = i % 5 === 0 ? '#b9a1ff' : '#65e58d';
    ctx.globalAlpha = 0.36 + drive.connection * 0.54;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const word = 'SIGNAL';
  const fontSize = Math.min(w * 0.145, h * 0.24);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  const widths = Array.from(word, (character) => ctx.measureText(character).width);
  const totalWidth = widths.reduce((sum, value) => sum + value, 0) + fontSize * 0.12 * (word.length - 1);
  let cursor = mx + (w - totalWidth) * 0.5;
  for (let i = 0; i < word.length; i++) {
    const character = word[i];
    const glyphWidth = widths[i] + 4;
    const offset = Math.sin(state.clock * 1.3 + i * 2.1) * drive.displacement * 8 * rc.s;
    const glyphX = cursor + offset;
    const baseline = top + Math.cos(state.clock + i) * drive.displacement * 5 * rc.s;
    ctx.fillStyle = i % 3 === 1 ? '#b9a1ff' : '#f5f7f5';
    drawGlyph(ctx, character, glyphX, baseline, glyphWidth, fontSize * 0.92,
      drive.fragmentation, state.clock * 2.4, i + state.mutation);
    if (drive.chromaticSplit > 0.2) {
      ctx.save();
      ctx.globalAlpha = drive.chromaticSplit * 0.28;
      ctx.fillStyle = '#65e58d';
      drawGlyph(ctx, character, glyphX + drive.chromaticSplit * 4, baseline, glyphWidth,
        fontSize * 0.92, drive.fragmentation * 0.7, state.clock * 2.4 + 1.3, i);
      ctx.restore();
    }
    cursor += widths[i] + fontSize * 0.12;
  }
  ctx.restore();

  const baselineY = my + h * 0.70;
  ctx.save();
  ctx.strokeStyle = '#65e58d';
  ctx.globalAlpha = 0.44 + drive.reassembly * 0.42;
  ctx.beginPath();
  ctx.moveTo(left, baselineY);
  ctx.lineTo(right, baselineY);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `500 ${Math.max(8, 10 * rc.s)}px ui-monospace, monospace`;
  ctx.fillStyle = '#d6dbe1';
  ctx.fillText('NODES  /  GLYPHS  /  CONNECTIONS', mx + w * 0.5, baselineY + 12 * rc.s);
  ctx.fillStyle = '#65e58d';
  ctx.fillText(`REASSEMBLY ${Math.round(drive.reassembly * 100)}%`, mx + w * 0.5, baselineY + 28 * rc.s);
  ctx.restore();

  drawSystemHeading(rc, 'NETWORK TYPOGRAPHY', 'KINETIC GLYPHS / GRAPH RECONFIGURATION', '#65e58d');
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `400 ${Math.max(8, 9 * rc.s)}px ui-monospace, monospace`;
  ctx.fillStyle = '#b9a1ff';
  ctx.fillText(`MUTATION ${String(state.mutation).padStart(3, '0')}`, mx + w - 22 * rc.s, my + 20 * rc.s);
  ctx.restore();
}
