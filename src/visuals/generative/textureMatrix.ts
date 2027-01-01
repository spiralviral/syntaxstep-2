import type { AudioMotion } from '../audioMotion';
import type { StyleRenderCtx } from '../styles/types';
import {
  clamp01, clearStage, drawSystemHeading, getGenerativeAudio, getGenerativeDelta, seededValue, seedFromString,
} from './shared';

export interface TextureMatrixControls {
  grouping: number;
  flow: number;
  microDetail: number;
  replacement: number;
  contrast: number;
  saturation: number;
}

export function deriveTextureMatrixControls(motion: AudioMotion): TextureMatrixControls {
  const a = getGenerativeAudio(motion);
  return {
    grouping: clamp01(a.bass * 0.64 + a.energy * 0.36),
    flow: clamp01(a.low * 0.46 + a.mid * 0.26 + a.movement * 0.28),
    microDetail: clamp01(a.high * 0.58 + a.air * 0.42),
    replacement: clamp01(a.flux * 0.72 + a.transient * 0.28),
    contrast: clamp01(a.mid * 0.35 + a.high * 0.25 + a.energy * 0.40),
    saturation: clamp01(a.air * 0.40 + a.high * 0.25 + a.movement * 0.35),
  };
}

interface Tile { family: number; seed: number; phase: number; weight: number; }
interface TextureState {
  tiles: Tile[];
  clock: number;
  mutationClock: number;
  mutation: number;
}

const PALETTE = ['#f1f3f4', '#ff4a32', '#ff9c36', '#448cff', '#6be58b', '#14191e'];

function createState(seedText: string): TextureState {
  const seed = seedFromString(seedText);
  const tiles: Tile[] = [];
  for (let i = 0; i < 48; i++) {
    tiles.push({
      family: Math.floor(seededValue(seed, i, 1) * 7),
      seed: Math.floor(seededValue(seed, i, 2) * 100000),
      phase: seededValue(seed, i, 3) * Math.PI * 2,
      weight: 0.35 + seededValue(seed, i, 4) * 0.65,
    });
  }
  return { tiles, clock: 0, mutationClock: 0, mutation: 0 };
}

function drawTilePattern(
  ctx: CanvasRenderingContext2D, family: number, seed: number, phase: number,
  size: number, drive: TextureMatrixControls, scale: number,
): void {
  const half = size * 0.5;
  const color = (slot: number) => PALETTE[Math.floor(seededValue(seed, slot, family) * PALETTE.length)];
  const density = 3 + Math.round(drive.microDetail * 7);
  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(Math.sin(phase) * drive.flow * 0.22);
  ctx.lineWidth = Math.max(0.7, scale);
  ctx.strokeStyle = color(2);
  ctx.fillStyle = color(3);
  switch (family) {
    case 0: {
      const rings = 3 + Math.round(drive.grouping * 5);
      for (let i = 1; i <= rings; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, (half * 0.88 * i) / rings, phase * (i % 2 ? 1 : -1), phase + Math.PI * 1.8);
        ctx.strokeStyle = color(i + 4);
        ctx.globalAlpha = 0.35 + drive.contrast * 0.5;
        ctx.stroke();
      }
      break;
    }
    case 1: {
      for (let i = -density; i <= density; i++) {
        const offset = i * size / (density * 2);
        ctx.strokeStyle = color(i + 30);
        ctx.globalAlpha = 0.3 + drive.contrast * 0.48;
        ctx.beginPath();
        ctx.moveTo(-half, offset + Math.sin(phase + i) * drive.flow * 9 * scale);
        ctx.lineTo(half, offset - Math.cos(phase + i) * drive.flow * 9 * scale);
        ctx.stroke();
      }
      break;
    }
    case 2: {
      const columns = density + 2;
      const gap = size / columns;
      for (let y = -density / 2; y <= density / 2; y++) {
        for (let x = -density / 2; x <= density / 2; x++) {
          const d = seededValue(seed, x + density, y + density);
          const radius = gap * (0.07 + d * 0.25 + drive.microDetail * 0.09);
          ctx.fillStyle = color(x * 3 + y * 7);
          ctx.globalAlpha = 0.28 + drive.saturation * 0.6;
          ctx.beginPath();
          ctx.arc(x * gap, y * gap, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 3: {
      const shards = 4 + Math.round(drive.replacement * 7);
      for (let i = 0; i < shards; i++) {
        const angle = phase + seededValue(seed, i, 1) * Math.PI * 2;
        const radius = half * (0.2 + seededValue(seed, i, 2) * 0.75);
        ctx.fillStyle = color(i + 60);
        ctx.globalAlpha = 0.34 + drive.contrast * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        ctx.lineTo(Math.cos(angle + 0.25 + drive.flow * 0.35) * half, Math.sin(angle + 0.25) * half);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 4: {
      const waves = 3 + Math.round(drive.flow * 5);
      for (let i = 0; i < waves; i++) {
        ctx.beginPath();
        for (let p = 0; p <= 32; p++) {
          const x = -half + (p / 32) * size;
          const y = Math.sin(p * 0.31 + phase + i * 0.8) * half * (0.12 + drive.flow * 0.42)
            + (i - waves / 2) * size * 0.12;
          if (p === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color(i + 90);
        ctx.globalAlpha = 0.36 + drive.saturation * 0.5;
        ctx.stroke();
      }
      break;
    }
    case 5: {
      const bars = 5 + Math.round(drive.microDetail * 12);
      for (let i = 0; i < bars; i++) {
        const x = -half + seededValue(seed, i, 3) * size;
        const barWidth = size * (0.012 + seededValue(seed, i, 4) * 0.06);
        const barHeight = size * (0.2 + seededValue(seed, i, 5) * 0.8);
        ctx.fillStyle = color(i + 120);
        ctx.globalAlpha = 0.3 + drive.contrast * 0.65;
        ctx.fillRect(x, -barHeight * 0.5, barWidth, barHeight);
      }
      break;
    }
    default: {
      const cells = 5 + Math.round(drive.microDetail * 9);
      const cell = size / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          const chance = seededValue(seed, x, y, family);
          if (chance < 0.42) continue;
          ctx.fillStyle = color(x + y * 11);
          ctx.globalAlpha = 0.25 + drive.contrast * 0.66;
          ctx.fillRect(-half + x * cell, -half + y * cell, cell * 0.92, cell * 0.92);
        }
      }
    }
  }
  ctx.restore();
}

export function drawTextureMatrix(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, patch } = rc;
  const state = rc.memory(() => createState(`${patch.seed}:texture-matrix`));
  const a = getGenerativeAudio(rc.motion);
  const drive = deriveTextureMatrixControls(rc.motion);
  const dt = getGenerativeDelta(rc.reducedMotion, rc.dtScale);
  state.clock += dt * (0.004 + drive.flow * 0.012);
  state.mutationClock += dt;
  if (drive.replacement > 0.55 && state.mutationClock > 12) {
    const index = Math.floor(seededValue(state.mutation + 31, Math.floor(state.clock * 12), 7) * state.tiles.length);
    const tile = state.tiles[index];
    tile.family = (tile.family + 1 + Math.floor(drive.microDetail * 5)) % 7;
    tile.phase += 0.7 + drive.flow;
    state.mutation++;
    state.mutationClock = 0;
  }

  clearStage(rc);
  const columns = 8, rows = 6;
  const gap = Math.max(1, 2 * rc.s);
  const tileW = (w - gap * (columns + 1)) / columns;
  const tileH = (h - gap * (rows + 1)) / rows;
  for (let i = 0; i < state.tiles.length; i++) {
    const column = i % columns, row = Math.floor(i / columns);
    const x = mx + gap + column * (tileW + gap);
    const y = my + gap + row * (tileH + gap);
    const tile = state.tiles[i];
    const size = Math.min(tileW, tileH);
    tile.phase += dt * (0.003 + drive.flow * 0.014) * tile.weight;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, tileW, tileH);
    ctx.clip();
    ctx.fillStyle = '#0c1014';
    ctx.fillRect(x, y, tileW, tileH);
    ctx.translate(x + tileW * 0.5, y + tileH * 0.5);
    ctx.globalAlpha = 0.72 + drive.contrast * 0.24;
    drawTilePattern(ctx, tile.family, tile.seed, tile.phase + state.clock, size, drive, rc.s);
    ctx.restore();

    ctx.strokeStyle = tile.family % 3 === 0 ? '#ff4a32' : tile.family % 3 === 1 ? '#448cff' : '#6be58b';
    ctx.globalAlpha = 0.56;
    ctx.lineWidth = Math.max(0.6, 0.8 * rc.s);
    ctx.strokeRect(x + 0.5, y + 0.5, tileW - 1, tileH - 1);
  }

  drawSystemHeading(rc, 'TEXTURE MATRIX', 'PROCEDURAL TILE FIELD / LOCAL STATE EVOLUTION', '#ff6b46');
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `400 ${Math.max(8, 9 * rc.s)}px ui-monospace, monospace`;
  ctx.fillStyle = '#448cff';
  ctx.fillText(`CELLS ${state.tiles.length}  MUTATIONS ${state.mutation}`, mx + w - 22 * rc.s, my + 20 * rc.s);
  ctx.restore();
  void a;
}
