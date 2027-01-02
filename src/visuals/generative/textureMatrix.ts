import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import {
  clearStage, getGenerativeDelta, seededValue, seedFromString,
} from './shared';

export interface TextureMatrixControls {
  grouping: number;
  flow: number;
  microDetail: number;
  replacement: number;
  contrast: number;
  saturation: number;
}

/** The matrix is intentionally sound-agnostic: music is a bed, not its animator. */
export function deriveTextureMatrixControls(_motion: AudioMotion): TextureMatrixControls {
  return {
    grouping: 0.48,
    flow: 0.44,
    microDetail: 0.72,
    replacement: 0.38,
    contrast: 0.86,
    saturation: 0.94,
  };
}

interface Tile {
  family: number;
  seed: number;
  phase: number;
  speed: number;
  palette: number;
  weight: number;
}

interface TextureState {
  tiles: Tile[];
  clock: number;
  swapClock: number;
  mutation: number;
  flashFrames: number;
  flashA: number;
  flashB: number;
}

const PALETTE_VARIANTS = 6;
type TilePalette = [string, string, string, string];
function resolveTilePalette(tile: Tile, rc: StyleRenderCtx): TilePalette {
  return tile.palette % 3 === 1
    ? [rc.pal.bg, rc.pal.accent, rc.pal.fg, rc.pal.fgHigh]
    : tile.palette % 3 === 2
      ? [rc.pal.bg, rc.pal.fgHigh, rc.pal.accent, rc.pal.fg]
      : [rc.pal.bg, rc.pal.fg, rc.pal.accent, rc.pal.fgHigh];
}

function createState(seedText: string): TextureState {
  const seed = seedFromString(seedText);
  const tiles: Tile[] = [];
  for (let i = 0; i < 256; i++) {
    tiles.push({
      family: Math.floor(seededValue(seed, i, 1) * 8),
      seed: Math.floor(seededValue(seed, i, 2) * 100000),
      phase: seededValue(seed, i, 3) * Math.PI * 2,
      speed: 0.45 + seededValue(seed, i, 4) * 0.95,
      palette: Math.floor(seededValue(seed, i, 5) * PALETTE_VARIANTS),
      weight: 0.45 + seededValue(seed, i, 6) * 0.55,
    });
  }
  return { tiles, clock: 0, swapClock: 0, mutation: 0, flashFrames: 0, flashA: -1, flashB: -1 };
}

function tileColor(tile: Tile, slot: number, palette: TilePalette): string {
  return palette[Math.floor(seededValue(tile.seed, slot, tile.family) * palette.length)];
}

function drawTilePattern(
  ctx: CanvasRenderingContext2D,
  tile: Tile,
  size: number,
  seconds: number,
  unit: number,
  controls: TextureMatrixControls,
  colors: TilePalette,
): void {
  const half = size * 0.5;
  const phase = seconds * tile.speed * (0.78 + controls.flow * 0.5) + tile.phase;
  const detail = 4 + Math.round(tile.weight * 5 * controls.microDetail);
  ctx.save();
  ctx.rotate(Math.sin(phase * 0.31) * 0.18);
  ctx.scale(1 + Math.sin(phase * 0.7) * 0.025, 1 + Math.cos(phase * 0.53) * 0.025);
  ctx.fillStyle = colors[0];
  ctx.fillRect(-half, -half, size, size);
  const glow = ctx.createRadialGradient(
    Math.sin(phase) * half * 0.24, Math.cos(phase * 0.8) * half * 0.24, size * 0.04,
    0, 0, size * 0.78,
  );
  glow.addColorStop(0, colors[2]);
  glow.addColorStop(0.42, colors[1]);
  glow.addColorStop(1, colors[0]);
  ctx.globalAlpha = (0.42 + tile.weight * 0.25) * controls.contrast;
  ctx.fillStyle = glow;
  ctx.fillRect(-half, -half, size, size);
  ctx.globalAlpha = 1;
  ctx.lineWidth = Math.max(0.65, unit * (0.75 + tile.weight * 0.45));
  ctx.strokeStyle = colors[3];
  ctx.fillStyle = colors[2];

  switch (tile.family) {
    case 0: {
      // Molten vortices and orbital arcs.
      for (let i = 0; i < detail + 3; i++) {
        const radius = half * (0.12 + i / (detail + 3) * 0.78);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * (1.15 + Math.sin(phase + i) * 0.18),
          radius * (0.62 + Math.cos(phase * 0.7 + i) * 0.16),
          phase * 0.12 + i * 0.19, phase + i * 0.32, phase + Math.PI * 1.65);
        ctx.globalAlpha = 0.23 + tile.weight * 0.35;
        ctx.stroke();
      }
      break;
    }
    case 1: {
      // Circuit paths with elbows, terminals and bright junctions.
      for (let i = 0; i < detail + 2; i++) {
        const y = -half + (i + 1) * size / (detail + 3);
        const turn = (seededValue(tile.seed, i, 7) - 0.5) * size * 0.6;
        const x = -half + seededValue(tile.seed, i, 8) * size;
        ctx.beginPath();
        ctx.moveTo(-half, y);
        ctx.lineTo(x - turn * 0.25, y);
        ctx.lineTo(x, y + turn);
        ctx.lineTo(x, -half + seededValue(tile.seed, i, 9) * size);
        ctx.lineTo(half, -half + seededValue(tile.seed, i, 10) * size);
        ctx.globalAlpha = 0.35 + tile.weight * 0.42;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y + turn, 1.8 * unit, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 2: {
      // Liquid topographic contours.
      for (let i = 0; i < detail + 4; i++) {
        const radius = half * (0.12 + i / (detail + 4) * 0.82);
        ctx.beginPath();
        ctx.ellipse(Math.sin(phase + i) * half * 0.18,
          Math.cos(phase * 0.72 + i * 0.6) * half * 0.16,
          radius * (0.74 + Math.sin(i + phase) * 0.16),
          radius * (0.8 + Math.cos(i * 0.7 + phase) * 0.17),
          phase * 0.08, 0, Math.PI * 2);
        ctx.globalAlpha = 0.28 + tile.weight * 0.38;
        ctx.stroke();
      }
      break;
    }
    case 3: {
      // Faceted metal shards with asymmetric hot edges.
      for (let i = 0; i < detail + 2; i++) {
        const angle = phase * 0.18 + seededValue(tile.seed, i, 11) * Math.PI * 2;
        const radius = half * (0.22 + seededValue(tile.seed, i, 12) * 0.72);
        const spread = 0.24 + seededValue(tile.seed, i, 13) * 0.58;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        ctx.lineTo(Math.cos(angle + spread) * half, Math.sin(angle + spread) * half);
        ctx.lineTo(Math.cos(angle + spread + 0.45) * radius * 0.4,
          Math.sin(angle + spread + 0.45) * radius * 0.4);
        ctx.closePath();
        ctx.fillStyle = tileColor(tile, i + 20, colors);
        ctx.globalAlpha = 0.28 + tile.weight * 0.47;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 4: {
      // Abstract neon architecture, signs and reflected verticals.
      const bars = 5 + detail;
      for (let i = 0; i < bars; i++) {
        const x = -half + i * size / bars;
        const height = size * (0.22 + seededValue(tile.seed, i, 14) * 0.68);
        ctx.fillStyle = tileColor(tile, i + 30, colors);
        ctx.globalAlpha = 0.35 + tile.weight * 0.38;
        ctx.fillRect(x, half - height, size / bars * 0.68, height);
        ctx.globalAlpha = 0.18;
        ctx.fillRect(x, half + 1, size / bars * 0.68, -height * 0.24);
      }
      break;
    }
    case 5: {
      // Dense scanline interference and flowing signal bands.
      for (let i = 0; i < detail * 3; i++) {
        const y = -half + i * size / (detail * 3);
        const wave = Math.sin(phase * 1.1 + i * 0.39) * half * 0.18;
        ctx.beginPath();
        ctx.moveTo(-half, y + wave);
        ctx.bezierCurveTo(-half * 0.25, y - wave, half * 0.2, y + wave * 0.8, half, y - wave * 0.45);
        ctx.globalAlpha = (0.20 + tile.weight * 0.34) * controls.contrast;
        ctx.stroke();
      }
      break;
    }
    case 6: {
      // Over-under textile grid with staggered cuts and alternating highlights.
      const strands = 4 + detail;
      for (let i = 0; i < strands; i++) {
        const offset = (i % 2) * size / (strands * 2);
        const x = -half + i * size / strands + offset;
        const y = -half + i * size / strands;
        ctx.beginPath();
        ctx.moveTo(x, -half);
        ctx.bezierCurveTo(x - Math.sin(phase + i) * half * 0.12, -half * 0.28,
          x + Math.cos(phase + i) * half * 0.12, half * 0.24, x + Math.sin(phase * 0.8) * half * 0.08, half);
        ctx.globalAlpha = 0.22 + tile.weight * 0.38;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-half, y);
        ctx.bezierCurveTo(-half * 0.28, y + Math.sin(phase + i) * half * 0.10,
          half * 0.22, y - Math.cos(phase + i) * half * 0.10, half, y);
        ctx.globalAlpha = i % 2 === 0 ? 0.44 : 0.22;
        ctx.stroke();
      }
      break;
    }
    default: {
      // Pixel cells, glyph-like blocks and fractured colour channels.
      const cells = 7 + detail;
      const cell = size / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const value = seededValue(tile.seed, x, y, 15);
          if (value < 0.38) continue;
          ctx.fillStyle = tileColor(tile, x + y * 17, colors);
          ctx.globalAlpha = 0.34 + value * 0.5;
          ctx.fillRect(-half + x * cell, -half + y * cell, cell * (0.7 + value * 0.28), cell * 0.88);
        }
      }
    }
  }

  // Thin colour-channel offset gives each tile a moving, layered image surface.
  ctx.globalAlpha = 0.16 + tile.weight * 0.14;
  ctx.strokeStyle = colors[3];
  ctx.beginPath();
  const shift = Math.sin(phase * 1.6) * half * 0.12;
  ctx.moveTo(-half, shift);
  ctx.lineTo(half, -shift);
  ctx.stroke();
  ctx.restore();
}

export function drawTextureMatrix(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(String(patch.seed) + ':texture-matrix'));
  const controls = deriveTextureMatrixControls(rc.motion);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.clock += dt / 60 * (0.82 + controls.flow * 0.42);
  state.swapClock += dt / 60 * (0.82 + controls.replacement * 0.52);
  state.flashFrames = Math.max(0, state.flashFrames - dt);

  const portrait = rc.composition?.profile.layout === 'portrait';
  const shortCount = 9;
  const ratio = Math.max(1, Math.max(w, h) / Math.max(1, Math.min(w, h)));
  const longCount = Math.max(9, Math.min(20, Math.round(shortCount * ratio)));
  const columns = portrait ? shortCount : longCount;
  const rows = portrait ? longCount : shortCount;
  const count = columns * rows;
  if (state.swapClock >= 2.25 - controls.replacement * 1.1) {
    const first = Math.floor(seededValue(state.mutation + 41, Math.floor(state.clock * 3), 1) * count);
    const second = first % columns === columns - 1 ? first - 1 : first + 1;
    const temporary = state.tiles[first];
    state.tiles[first] = state.tiles[second];
    state.tiles[second] = temporary;
    state.tiles[first].family = (state.tiles[first].family + 1) % 7;
    state.tiles[first].palette = (state.tiles[first].palette + 1) % PALETTE_VARIANTS;
    state.mutation++;
    state.flashA = first;
    state.flashB = second;
    state.flashFrames = 8;
    state.swapClock = 0;
  }

  clearStage(rc);
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  const gap = Math.max(1, 2 * rc.s);
  const tileW = (w - gap * (columns - 1)) / columns;
  const tileH = (h - gap * (rows - 1)) / rows;
  const driftX = Math.sin(state.clock * 0.37) * 2.1 * rc.s;
  const driftY = Math.cos(state.clock * 0.29) * 1.8 * rc.s;

  for (let i = 0; i < count; i++) {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const tile = state.tiles[i];
    const cluster = Math.floor(column / 3) + Math.floor(row / 3) * Math.ceil(columns / 3);
    const clusterPulse = Math.sin(state.clock * 0.24 + cluster * 0.73);
    const pulse = 1 + Math.sin(state.clock * 0.55 + tile.phase) * 0.032 * tile.weight
      + clusterPulse * controls.grouping * 0.012;
    const x = mx + column * (tileW + gap) + driftX;
    const y = my + row * (tileH + gap) + driftY;
    const width = tileW * pulse;
    const height = tileH * pulse;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, tileW, tileH);
    ctx.clip();
    ctx.translate(x + tileW * 0.5, y + tileH * 0.5);
    drawTilePattern(ctx, tile, Math.min(width, height), state.clock, rc.s, controls, resolveTilePalette(tile, rc));
    if (state.flashFrames > 0 && (i === state.flashA || i === state.flashB)) {
      ctx.globalAlpha = Math.min(0.62, state.flashFrames * 0.075);
      ctx.strokeStyle = rc.pal.fg;
      ctx.lineWidth = 2 * rc.s;
      ctx.strokeRect(-tileW * 0.5, -tileH * 0.5, tileW, tileH);
    }
    ctx.restore();
  }
  ctx.restore();
}
