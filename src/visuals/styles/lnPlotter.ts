import type { StyleRenderCtx } from './types';
import { specAt } from './types';

type Point3 = [number, number, number];

const project = (p: Point3, cx: number, cy: number, unit: number, angle: number): [number, number] => {
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const x = p[0] * ca - p[1] * sa;
  const y = p[0] * sa + p[1] * ca;
  return [cx + (x - y) * unit * 0.8660254, cy + (x + y) * unit * 0.5 - p[2] * unit];
};

const face = (ctx: CanvasRenderingContext2D, points: [number, number][], fill: string, stroke: string, width: number): void => {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
};

/** Hidden-line-safe isometric cube field. Opaque faces occlude rear edges. */
export function drawLnIsoCubes(rc: StyleRenderCtx): void {
  const state = rc.memory(() => ({ angle: 0, kick: 0, wasDrop: false, sortAngle: Number.NaN, order: [] as number[] }));
  if (rc.isPlaying && !rc.reducedMotion) {
    if (rc.beat.newBeat) state.angle += 0.035 + rc.motion.mid * 0.018;
    if (rc.beat.isDrop && !state.wasDrop) state.kick = 1;
    state.kick *= Math.pow(0.86, Math.max(0, rc.dtScale));
  }
  state.wasDrop = rc.beat.isDrop;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const safe = rc.composition?.frame;
  const left = safe?.x ?? rc.mx, top = safe?.y ?? rc.my;
  const width = safe?.width ?? rc.w, height = safe?.height ?? rc.h;
  const cx = safe?.focalX ?? (rc.mx + rc.w * 0.5);
  const cy = safe?.focalY ?? (rc.my + rc.h * (portrait ? 0.47 : 0.5));
  const cols = portrait ? 7 : 11;
  const rows = portrait ? 10 : 7;
  const unit = Math.max(9, Math.min(width / (cols * 1.9), height / (rows * 1.25)));
  const cells: { x: number; y: number; z: number; depth: number; red: boolean }[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const t = (y * cols + x) / (cols * rows);
    const spectrum = specAt(rc.frame, t);
    const heightCell = 0.72 + spectrum * 0.58 + rc.beat.build * 0.22 + state.kick * (0.8 + ((x + y) % 3) * 0.18);
    const wx = x - (cols - 1) * 0.5, wy = y - (rows - 1) * 0.5;
    const ca = Math.cos(state.angle), sa = Math.sin(state.angle);
    cells.push({ x: wx, y: wy, z: heightCell, depth: wx * sa + wy * ca, red: state.kick > 0.35 && (x + y) % 4 === 0 });
  }
  if (state.sortAngle !== state.angle || state.order.length !== cells.length) {
    state.order = cells.map((_, index) => index).sort((a, b) => cells[a].depth - cells[b].depth);
    state.sortAngle = state.angle;
  }
  const ctx = rc.ctx;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  for (const index of state.order) {
    const cell = cells[index];
    const { x, y, z } = cell;
    const p = (dx: number, dy: number, dz: number) => project([x + dx, y + dy, dz], cx, cy, unit, state.angle);
    const topFace = [p(0, 0, z), p(1, 0, z), p(1, 1, z), p(0, 1, z)];
    const leftFace = [p(0, 0, 0), p(0, 1, 0), p(0, 1, z), p(0, 0, z)];
    const rightFace = [p(1, 0, 0), p(1, 1, 0), p(1, 1, z), p(1, 0, z)];
    const ink = cell.red ? rc.pal.accent : rc.pal.fg;
    face(ctx, leftFace, rc.pal.bg, rc.pal.fg, Math.max(0.8, rc.s));
    face(ctx, rightFace, rc.pal.bg, rc.pal.fg, Math.max(0.8, rc.s));
    face(ctx, topFace, rc.pal.bg, ink, Math.max(0.9, rc.s * 1.1));
    const hatchCount = Math.min(8, Math.floor(1 + rc.beat.build * 7));
    if (hatchCount > 1) {
      ctx.save();
      ctx.beginPath();
      topFace.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = rc.pal.accent;
      ctx.lineWidth = Math.max(0.55, rc.s * 0.65);
      for (let h = 1; h <= hatchCount; h++) {
        const u = h / (hatchCount + 1);
        const a = topFace[0], b = topFace[1], d = topFace[3];
        ctx.beginPath();
        ctx.moveTo(a[0] + (d[0] - a[0]) * u, a[1] + (d[1] - a[1]) * u);
        ctx.lineTo(b[0] + (d[0] - a[0]) * u, b[1] + (d[1] - a[1]) * u);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
