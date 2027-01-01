import { StyleRenderCtx, hash2, specAt } from './types';
import { appendStreamlinePaths, getCachedStreamlinePaths } from './streamlineField';
import { createTruchetCells, getTruchetBendStrength } from './truchetTiling';

/** 30: Seeded Voronoi Field — audio-warped cellular partition grid with red nuclei */
export function drawVoronoiCells(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, seedOffset, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const siteCount = Math.round(14 + complexity * 14);
  const sites: Array<{ x: number; y: number; e: number }> = [];
  for (let i = 0; i < siteCount; i++) {
    const bx = hash2(i, 1, seedOffset);
    const by = hash2(i, 2, seedOffset);
    const e = specAt(frame, i / siteCount);
    const x = mx + w * (0.08 + 0.84 * (0.5 + 0.45 * Math.sin(phase * (0.4 + bx) + i * 2.1)));
    const y = my + h * (0.08 + 0.84 * (0.5 + 0.45 * Math.cos(phase * (0.35 + by) + i * 1.7)));
    sites.push({ x, y, e });
  }

  // Crisp boundary detection across coarse grid (fast at 4K 60fps!)
  const gx = 56;
  const gy = Math.max(28, Math.round(gx * (h / Math.max(1, w))));
  const cw = w / gx;
  const ch = h / gy;
  const fg = new Path2D();
  const red = new Path2D();
  for (let r = 0; r < gy; r++) {
    const py = my + (r + 0.5) * ch;
    for (let c = 0; c < gx; c++) {
      const px = mx + (c + 0.5) * cw;
      let d1 = Infinity;
      let d2 = Infinity;
      let id1 = 0;
      for (let i = 0; i < sites.length; i++) {
        const dx = px - sites[i].x;
        const dy = py - sites[i].y;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id1 = i;
        } else if (d < d2) {
          d2 = d;
        }
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1);
      if (edge < Math.max(cw, ch) * 1.05) {
        (sites[id1].e > 0.6 ? red : fg).rect(px - cw * 0.48, py - ch * 0.48, cw * 0.96, ch * 0.96);
      }
    }
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);

  // Seed nuclei crosshairs
  const nuc = new Path2D();
  for (const st of sites) {
    const sz = Math.max(3, (4 + st.e * 8) * s);
    nuc.rect(st.x - sz * 0.5, st.y - sz * 0.5, sz, sz);
  }
  ctx.fillStyle = pal.accent;
  ctx.fill(nuc);
}

/** 31: Halftone Screen — 45°-angled circular dot matrix sized by FFT waves */
export function drawHalftoneDots(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const step = Math.max(12, Math.round((34 - complexity * 14) * s));
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;
  const fg = new Path2D();
  const red = new Path2D();

  for (let r = 0; r < rows; r++) {
    const xOff = (r % 2) * step * 0.5;
    for (let c = 0; c < cols; c++) {
      const px = mx + c * step + xOff;
      const py = my + r * step;
      if (px > mx + w || py > my + h) continue;
      const nx = (px - mx) / w - 0.5;
      const ny = (py - my) / h - 0.5;
      const dist = Math.hypot(nx, ny) * 2;
      const sp = specAt(frame, Math.abs(Math.sin(dist * 2.2 - phase * 1.4)));
      const rad = Math.max(0.8, Math.min(step * 0.48, (sp * 0.85 + frame.subPulse * 0.25) * step * 0.48));
      const target = sp > 0.62 || (dist < 0.35 && frame.subPulse > 0.55) ? red : fg;
      target.moveTo(px + rad, py);
      target.arc(px, py, rad, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
}

/** 32: Hexagonal Honeycomb — flat-top hex lattice toggling solid cores per band */
export function drawHexHoneycomb(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const rHex = Math.max(16, (44 - complexity * 16) * s);
  const dx = rHex * 1.5;
  const dy = rHex * Math.sqrt(3);
  const cols = Math.ceil(w / dx) + 2;
  const rows = Math.ceil(h / dy) + 2;

  const lines = new Path2D();
  const fgFill = new Path2D();
  const redFill = new Path2D();

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cx = mx + c * dx;
      const cy = my + r * dy + (c % 2 === 1 ? dy * 0.5 : 0);
      if (cx < mx - rHex || cx > mx + w + rHex || cy < my - rHex || cy > my + h + rHex) continue;
      const dist = Math.hypot((cx - mx) / w - 0.5, (cy - my) / h - 0.5) * 2;
      const sp = specAt(frame, (dist + phase * 0.2) % 1);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const vx = cx + Math.cos(a) * rHex * 0.94;
        const vy = cy + Math.sin(a) * rHex * 0.94;
        if (i === 0) lines.moveTo(vx, vy);
        else lines.lineTo(vx, vy);
      }
      lines.closePath();

      if (sp > 0.38) {
        const inner = rHex * Math.min(0.84, sp * 0.9);
        const target = sp > 0.66 ? redFill : fgFill;
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const vx = cx + Math.cos(a) * inner;
          const vy = cy + Math.sin(a) * inner;
          if (i === 0) target.moveTo(vx, vy);
          else target.lineTo(vx, vy);
        }
        target.closePath();
      }
    }
  }
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, s);
  ctx.stroke(lines);
  ctx.fillStyle = pal.fg;
  ctx.fill(fgFill);
  ctx.fillStyle = pal.accent;
  ctx.fill(redFill);
}

/** 33: Conway's Game of Life Matrix — toroidal grid perturbed by audio hits */
export function drawConwayMatrix(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, currentStep, pal, lifeGrid, lifeCols, lifeRows } = rc;
  if (currentStep >= 0 && (frame.subPulse > 0.45 || frame.clickPulse > 0.45)) {
    const cx = Math.floor(lifeCols * 0.5 + Math.sin(rc.phase * 3) * lifeCols * 0.28);
    const cy = Math.floor(lifeRows * 0.5 + Math.cos(rc.phase * 2.3) * lifeRows * 0.28);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if ((dx + dy) % 2 === 0) {
          const nx = (cx + dx + lifeCols) % lifeCols;
          const ny = (cy + dy + lifeRows) % lifeRows;
          lifeGrid[ny * lifeCols + nx] = 1;
        }
      }
    }
  }

  const cw = w / lifeCols;
  const ch = h / lifeRows;
  const fg = new Path2D();
  const red = new Path2D();
  for (let r = 0; r < lifeRows; r++) {
    for (let c = 0; c < lifeCols; c++) {
      const alive = lifeGrid[r * lifeCols + c];
      if (!alive) continue;
      const sp = specAt(frame, c / lifeCols);
      const target = sp > 0.65 || frame.bytePulse > 0.55 ? red : fg;
      target.rect(mx + c * cw + 0.5, my + r * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
    }
  }
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
}

/** 34: Truchet Labyrinth — isohedral-inspired curved tiles with a drop-shifted lattice */
export function drawTruchetTiles(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, seedOffset, pal, s } = rc;
  const state = rc.memory(() => ({ oblique: false, epoch: 0, wasDrop: false, bend: 0 }));
  if (rc.beat.isDrop && !state.wasDrop) {
    state.oblique = !state.oblique;
    state.epoch += 1;
  }
  state.wasDrop = rc.beat.isDrop;
  const portrait = rc.composition?.profile.layout === 'portrait';
  const unit = Math.min(w, h);
  const tileWidth = Math.max(28, unit * (portrait ? 0.135 : 0.108));
  const tileHeight = tileWidth * (portrait ? 1.04 : 0.94);
  const bendTarget = getTruchetBendStrength(rc.motion.mid, rc.motion.low, rc.motion.flux, rc.beat.build);
  const blend = 1 - Math.pow(0.86, Math.max(0, rc.dtScale));
  state.bend += (bendTarget - state.bend) * blend;
  const skew = state.oblique ? (portrait ? 0.26 : 0.34) : 0;
  const cells = createTruchetCells({
    x:mx-tileWidth*2,y:my-tileHeight*2,width:w+tileWidth*4,height:h+tileHeight*4,
    tileWidth,tileHeight,skew,bend:tileHeight*0.115*state.bend,
    phase:rc.motion.phase,seed:seedOffset,epoch:state.epoch,
  });
  const outlines=new Path2D(),white=new Path2D(),red=new Path2D();
  for(const cell of cells){
    const [a,b,c,d]=cell.corners;
    const [top,right,bottom,left]=cell.controls;
    const [topMid,rightMid,bottomMid,leftMid]=cell.edgeMids;
    outlines.moveTo(a.x,a.y);
    outlines.quadraticCurveTo(top.x,top.y,b.x,b.y);
    outlines.quadraticCurveTo(right.x,right.y,c.x,c.y);
    outlines.quadraticCurveTo(bottom.x,bottom.y,d.x,d.y);
    outlines.quadraticCurveTo(left.x,left.y,a.x,a.y);
    const t=((cell.col*0.173+cell.row*0.317)%1+1)%1;
    const spectrum=specAt(frame,t);
    const target=spectrum>0.68||(rc.motion.high>0.76&&spectrum>0.38)?red:white;
    if(cell.turn){
      target.moveTo(topMid.x,topMid.y);target.quadraticCurveTo(b.x,b.y,rightMid.x,rightMid.y);
      target.moveTo(bottomMid.x,bottomMid.y);target.quadraticCurveTo(d.x,d.y,leftMid.x,leftMid.y);
    }else{
      target.moveTo(topMid.x,topMid.y);target.quadraticCurveTo(a.x,a.y,leftMid.x,leftMid.y);
      target.moveTo(bottomMid.x,bottomMid.y);target.quadraticCurveTo(c.x,c.y,rightMid.x,rightMid.y);
    }
  }
  ctx.save();
  ctx.beginPath();ctx.rect(mx,my,w,h);ctx.clip();
  ctx.lineWidth=Math.max(1.5,(2.2+rc.motion.bass*2.2)*s);
  ctx.lineJoin='round';ctx.strokeStyle=pal.fg;ctx.stroke(outlines);
  ctx.lineWidth=Math.max(2,(3.2+rc.motion.bass*2.4)*s);
  ctx.strokeStyle=pal.fg;ctx.stroke(white);
  ctx.strokeStyle=pal.accent;ctx.stroke(red);
  ctx.restore();
}

/** 35: Copperplate Crosshatch — cached orthogonal ink streamlines */
export function drawCrosshatchEtch(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, pal, s } = rc;
  const complexity = Math.min(1.8, rc.complexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const paths = getCachedStreamlinePaths(rc, {
    count: Math.round(76 + complexity * 30), maxSteps: 116, stepSize: 0.0042, aspect: w / Math.max(1, h),
  }, (x, y, epoch, family) => {
    const phase = epoch * 0.43;
    const density = 5 + complexity * 2;
    if (family === 0) {
      return [1, Math.sin(x * Math.PI * density * 2 + phase) * (0.18 + rc.motion.mid * 0.18)];
    }
    return [Math.sin(y * Math.PI * density * 2 - phase) * (0.18 + rc.motion.high * 0.16), 1];
  });
  const fg = new Path2D(), red = new Path2D();
  const whitePaths = paths.filter((path) => specAt(frame, path.seed) <= 0.68);
  const redPaths = paths.filter((path) => specAt(frame, path.seed) > 0.68);
  appendStreamlinePaths(fg as unknown as CanvasRenderingContext2D, whitePaths, mx, my, w, h);
  appendStreamlinePaths(red as unknown as CanvasRenderingContext2D, redPaths, mx, my, w, h);
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, w, h); ctx.clip();
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.fg; ctx.lineWidth = Math.max(1, (1.05 + rc.motion.bass * 2.2) * s); ctx.stroke(fg);
  ctx.strokeStyle = pal.accent; ctx.lineWidth = Math.max(1.2, (1.25 + rc.motion.bass * 2.6) * s); ctx.stroke(red);
  ctx.restore();
}

/** 36: Stacked Isometric Cubes — Escher-style 3-face cube lattice */
export function drawIsometricCubes(rc: StyleRenderCtx): void {
  const { ctx, mx, my, w, h, frame, phase, pal, s, complexity: baseComplexity } = rc;
  const complexity = Math.min(1.8, baseComplexity + (rc.geometry?.branching ?? 0) * 0.24 + (rc.geometry?.layering ?? 0) * 0.19 + (rc.geometry?.erosion ?? 0) * 0.16);
  const size = Math.max(22, (58 - complexity * 22) * s);
  const dx = size * Math.sqrt(3);
  const dy = size * 1.5;
  const cols = Math.ceil(w / dx) + 2;
  const rows = Math.ceil(h / dy) + 2;

  const fg = new Path2D();
  const red = new Path2D();
  const stroke = new Path2D();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = mx + c * dx + (r % 2 === 1 ? dx * 0.5 : 0);
      const cy = my + r * dy;
      const dist = Math.hypot((cx - mx) / w - 0.5, (cy - my) / h - 0.5);
      const wave = Math.sin(dist * 8 - phase * 2.2) * 0.5 + 0.5;
      const sp = specAt(frame, dist * 1.4);
      const topFill = sp > 0.65 ? red : wave + sp > 0.85 ? fg : null;

      // Top diamond
      const topX = [cx, cx + dx * 0.5, cx, cx - dx * 0.5];
      const topY = [cy - size, cy - size * 0.5, cy, cy - size * 0.5];
      if (topFill) {
        topFill.moveTo(topX[0], topY[0]);
        topFill.lineTo(topX[1], topY[1]);
        topFill.lineTo(topX[2], topY[2]);
        topFill.lineTo(topX[3], topY[3]);
        topFill.closePath();
      }
      stroke.moveTo(topX[0], topY[0]);
      stroke.lineTo(topX[1], topY[1]);
      stroke.lineTo(topX[2], topY[2]);
      stroke.lineTo(topX[3], topY[3]);
      stroke.closePath();
      // Left edge
      stroke.moveTo(cx, cy);
      stroke.lineTo(cx, cy + size);
      stroke.lineTo(cx - dx * 0.5, cy + size * 0.5);
      stroke.lineTo(cx - dx * 0.5, cy - size * 0.5);
      // Right edge
      stroke.moveTo(cx, cy + size);
      stroke.lineTo(cx + dx * 0.5, cy + size * 0.5);
      stroke.lineTo(cx + dx * 0.5, cy - size * 0.5);
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, w, h);
  ctx.clip();
  ctx.fillStyle = pal.fg;
  ctx.fill(fg);
  ctx.fillStyle = pal.accent;
  ctx.fill(red);
  ctx.strokeStyle = pal.fg;
  ctx.lineWidth = Math.max(1, s);
  ctx.stroke(stroke);
  ctx.restore();
}
