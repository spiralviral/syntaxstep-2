import { hash2 } from './types';
import { drawChladniField, getChladniState } from './chladniField';
import type { StyleRenderCtx } from './types';
import { getCachedStreamlineLayers } from './streamlineField';
import { pinStyle, type Env, type Variant } from './pins';

const TAU = Math.PI * 2;
const bell = (q: number) => Math.exp(-q * q);
const polar = (x: number, y: number, e: Env): [number, number] => {
  const dx = x - e.w * 0.5, dy = y - e.h * 0.5;
  return [Math.hypot(dx, dy) / e.u, Math.atan2(dy, dx)];
};
const hitRings = (x: number, y: number, e: Env, speed = 0.025, width = 0.055) =>
  e.hits.reduce((sum, hit) =>
    sum + bell((Math.hypot(x - hit.x, y - hit.y) / e.u - hit.age * speed) / width) * Math.exp(-hit.age / 48), 0);
const gaussian = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
  Math.exp(-((x - cx) * (x - cx) / (sx * sx) + (y - cy) * (y - cy) / (sy * sy)));
const voronoiEdge = (x: number, y: number, e: Env, cells = 8): number => {
  const cell = e.u / cells;
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  let first = Infinity, second = Infinity;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const ix = gx + ox, iy = gy + oy;
    const sx = (ix + 0.18 + hash2(ix, iy, 91) * 0.64) * cell;
    const sy = (iy + 0.18 + hash2(ix, iy, 92) * 0.64) * cell;
    const d = Math.hypot(x - sx, y - sy);
    if (d < first) { second = first; first = d; }
    else if (d < second) second = d;
  }
  return bell((second - first) / (cell * 0.13));
};
const gearHeight = (x: number, y: number, cx: number, cy: number, radius: number, teeth: number, phase: number) => {
  const dx = (x - cx) / radius, dy = (y - cy) / radius;
  const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  const toothed = r - (0.72 + 0.1 * Math.cos(a * teeth + phase));
  return bell(toothed * 9) * 0.85 + bell((r - 0.42) * 18) * 0.25;
};

const VARIANTS: [string, string, string, Variant][] = [
  ['pin_aurora_curtain', 'Aurora Curtain', 'Vertical luminous ridges shear and fold like a moving polar-light curtain.', {
    audioHeight: (x, y, e) => { const ridge = Math.sin(x / e.u * 13 + e.motion.mid * 5 + e.t); const filament = Math.sin(x / e.u * 47 + e.motion.high * 11); return ridge * e.motion.mid * 0.34 + filament * e.motion.high * 0.13; },
    
    clock: (e) => 0.004 + e.motion.mid * 0.018 + e.motion.air * 0.016,
    trigger: (rc) => rc.motion.air > 0.78 || rc.motion.high > 0.84,
    head: 'hair', gap: 0.82,
    z: (x, y, e) => 0.18 + Math.pow(0.5 + 0.5 * Math.sin(y / e.u * 12 + Math.sin(x / e.u * 5 + e.t) * 2.4), 3) * 0.95,
    lean: (x, y, e) => [Math.sin(y / e.u * 8 + e.t) * 1.4, -1.8],
  }],
  ['pin_faultline', 'Faultline Shear', 'A diagonal geological rupture offsets two pin fields under low-frequency pressure.', {
    audioHeight: (x, y, e) => { const fault = y - x * 0.48; const slip = Math.tanh(fault / (e.u * 0.025)); return slip * e.motion.low * 0.46 + bell(fault / (e.u * (0.025 + e.motion.bass * 0.07))) * e.motion.bass * 0.55; }, audioLean: (x, y, e) => { const side = y - x * 0.48 > 0 ? 1 : -1; return [side * e.motion.low * 1.2, -side * e.motion.bass * 1.5]; },
    
    clock: (e) => 0.004 + e.motion.low * 0.024 + e.motion.bass * 0.018,
    trigger: (rc) => rc.beat.kick || rc.motion.bass > 0.84,
    head: 'square',
    z: (x, y, e) => {
      const fault = y - x * 0.48 - Math.sin(x / e.u * 5 + e.t * 0.3) * e.u * 0.035;
      return 0.12 + bell(fault / (e.u * 0.055)) * 1.1 + (fault > 0 ? 0.18 : 0);
    },
    lean: (x, y, e) => [0.9, y - x * 0.48 > 0 ? -1.8 : 0.8],
  }],
  ['pin_cymatic_plate', 'Cymatic Plate', 'Nodal standing-wave geometry builds vibrating islands and quiet channels.', {
    audioHeight: (x, y, e) => { const nx = Math.sin(x / e.u * (24 + e.motion.high * 18) + e.motion.mid * 4); const ny = Math.sin(y / e.u * (21 + e.motion.low * 15) - e.motion.mid * 3); return nx * ny * (0.22 + e.motion.mid * 0.52 + e.motion.high * 0.18); },
    
    clock: (e) => 0.004 + e.motion.mid * 0.022 + e.motion.high * 0.01,
    trigger: (rc) => rc.frame.tonePulse > 0.72 || rc.motion.mid > 0.84,
    head: 'dot', gap: 0.92,
    z: (x, y, e) => Math.abs(Math.sin(x / e.u * 29 + e.t) * Math.sin(y / e.u * 23 - e.t * 0.73)) * (0.68 + e.bass * 0.6),
    overlay: (rc: StyleRenderCtx, e: Env) => {
      const streamRc = { ...rc, memory: <T,>(init: () => T): T => e.memory ? e.memory('cymatic-chladni', init) : init() };
      const state = getChladniState(streamRc, { particles: 480, variant: 'pins' });
      drawChladniField(streamRc, state, 'pins', 0.72);
    },
  }],
  ['pin_magnetic_dipole', 'Magnetic Dipole', 'A two-pole magnetic field bends pin lean around opposing charged centres.', {
    audioHeight: (x, y, e) => { const dx = (x - e.w * 0.5) / e.u, dy = (y - e.h * 0.5) / e.u; const field = (dx * dx - dy * dy) / Math.pow(0.12 + dx * dx + dy * dy, 1.5); return Math.max(-0.55, Math.min(0.55, field * e.motion.low * 0.28)); }, audioLean: (x, y, e) => { const dx = (x - e.w * 0.5) / e.u, dy = (y - e.h * 0.5) / e.u; const q = 0.16 + dx * dx + dy * dy; return [2 * dx * dy / q * e.motion.bass * 1.8, (dx * dx - dy * dy) / q * e.motion.bass * 1.8]; },
    
    clock: (e) => 0.004 + e.motion.stereo * 0.024 + e.motion.low * 0.008,
    trigger: (rc) => Math.abs(rc.frame.phaseCorrelation) > 0.72 || rc.motion.stereo > 0.82,
    head: 'hair',
    z: (x, y, e) => {
      const dx = (x - e.w * 0.5) / e.u, dy = (y - e.h * 0.5) / e.u;
      return Math.min(1.4, 0.16 + 0.9 / (0.12 + dx * dx + dy * dy) * Math.abs(dx) * Math.abs(dy));
    },
    lean: (x, y, e) => {
      const dx = (x - e.w * 0.5) / e.u, dy = (y - e.h * 0.5) / e.u;
      return [dy * 2.2, (dx * dx - dy * dy) * 2.1];
    },
  }],
  ['pin_fingerprint', 'Fingerprint Helix', 'Whorled ridge loops drift around a displaced fingerprint core.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const pitch = 76 + e.motion.high * 54; const core = Math.sin((r + e.motion.mid * 0.035) * pitch + Math.sin(a * 2) * 1.8); return core * e.motion.high * 0.32 + Math.cos(a * 3 + r * 20) * e.motion.mid * 0.18; },
    
    clock: (e) => 0.004 + e.motion.high * 0.016 + e.motion.mid * 0.014,
    trigger: (rc) => rc.motion.centroid > 0.82 || rc.motion.mid > 0.86,
    head: 'dash',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const warped = r + 0.045 * Math.sin(a * 2 + e.t * 0.18);
      return 0.25 + bell(Math.sin(warped * 82 + a * 1.8) * 0.32) * 0.95;
    },
    overlay: (rc: StyleRenderCtx, e: Env) => {
      const cx = 0.5 + (rc.motion.low - 0.5) * 0.055;
      const cy = 0.5 + (rc.motion.mid - 0.5) * 0.035;
      const streamRc = { ...rc, memory: <T,>(init: () => T): T => e.memory ? e.memory('fingerprint-streamlines', init) : init() };
      const layers = getCachedStreamlineLayers(streamRc, {
        count: Math.round(88 + rc.complexity * 24), maxSteps: 154, stepSize: 0.0032,
        aspect: rc.w / Math.max(1, rc.h),
      }, (x, y, epoch, family) => {
        const dx = x - cx, dy = y - cy;
        const radius = Math.max(0.055, Math.hypot(dx, dy));
        const angle = Math.atan2(dy, dx);
        const radial = Math.sin(radius * (34 + rc.motion.high * 16) + Math.sin(angle * 2 + epoch * 0.2) * 2) * (0.08 + rc.motion.mid * 0.12);
        const tangent = family === 0 ? 1 : -1;
        return [
          (-dy / radius) * tangent + (dx / radius) * radial,
          (dx / radius) * tangent + (dy / radius) * radial,
        ];
      });
      rc.ctx.save(); rc.ctx.beginPath(); rc.ctx.rect(rc.mx, rc.my, rc.w, rc.h); rc.ctx.clip();
      rc.ctx.lineCap = 'round';
      for (const layer of layers) {
        rc.ctx.strokeStyle = rc.pal.fg; rc.ctx.lineWidth = Math.max(0.8, (0.85 + rc.motion.bass * 2.2) * rc.s); rc.ctx.stroke(layer.white);
        rc.ctx.strokeStyle = rc.pal.accent; rc.ctx.lineWidth = Math.max(1, (1.05 + rc.motion.bass * 2.6) * rc.s); rc.ctx.stroke(layer.red);
      }
      rc.ctx.restore();
      void e;
    },
  }],
  ['pin_accretion_disk', 'Accretion Disk', 'A tilted spiral disk compresses into a bright central gravitational well.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const spiral = Math.sin(a * 4 + Math.log(0.04 + r) * 15 - e.motion.low * 8); return bell((r - (0.34 - e.motion.bass * 0.12)) / 0.19) * spiral * e.motion.bass * 0.7 + Math.sin(a * 9 + e.motion.high * 8) * e.motion.high * 0.12; },
    
    clock: (e) => 0.004 + e.motion.bass * 0.026 + e.motion.low * 0.012,
    trigger: (rc) => rc.beat.kick || rc.motion.bass > 0.86,
    head: 'dash', gap: 0.88,
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const spiral = Math.sin(a * 3.2 + Math.log(0.08 + r) * 11 - e.t * 2.2);
      return bell((r - 0.34) / 0.2) * (0.25 + 0.95 * (0.5 + spiral * 0.5)) + bell(r / 0.075) * 0.9;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 2, Math.cos(a) * 2]; },
  }],
  ['pin_solar_corona', 'Solar Corona', 'Radial plasma streamers flare from a pulsing stellar surface.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const ray = Math.pow(Math.max(0, Math.cos(a * 19 + e.motion.high * 4)), 8); return ray * e.motion.high * (0.35 + e.motion.air * 0.5) * bell((r - 0.34) / 0.25) + e.motion.bass * bell(r / 0.18) * 0.28; },
    
    clock: (e) => 0.004 + e.motion.high * 0.024 + e.motion.air * 0.016,
    trigger: (rc) => rc.motion.high > 0.82 || rc.motion.transient > 0.78,
    head: 'hair',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const rays = Math.pow(Math.max(0, Math.cos(a * 28 + Math.sin(a * 5) * 2)), 12);
      return bell((r - 0.24) / 0.13) * 0.55 + rays * Math.max(0, 1 - r) * (0.45 + e.bass * 0.6);
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [Math.cos(a) * 2.4, Math.sin(a) * 2.4]; },
  }],
  ['pin_nebula_cloud', 'Nebula Cloud', 'Layered gaseous knots form a drifting cloud with dark channels between them.', {
    audioHeight: (x, y, e) => { const cloud = Math.sin(x / e.u * 8 + e.motion.low * 4) * Math.cos(y / e.u * 7 - e.motion.mid * 5); const wisps = Math.sin((x + y) / e.u * 31 + e.motion.high * 8); return cloud * e.motion.low * 0.42 + wisps * e.motion.high * 0.12; },
    
    clock: (e) => 0.004 + e.motion.air * 0.018 + e.motion.movement * 0.016,
    trigger: (rc) => rc.motion.stereo > 0.82 || rc.motion.air > 0.84,
    head: 'dot', gap: 0.9,
    z: (x, y, e) => Math.min(1.4,
      gaussian(x, y, e.w * 0.28, e.h * 0.38, e.u * 0.2, e.u * 0.28) * 0.95 +
      gaussian(x, y, e.w * 0.56, e.h * 0.57, e.u * 0.22, e.u * 0.16) * 0.8 +
      gaussian(x, y, e.w * 0.78, e.h * 0.34, e.u * 0.13, e.u * 0.2) * 0.7 +
      gaussian(x, y, e.w * (0.5 + 0.08 * Math.sin(e.t)), e.h * 0.82, e.u * 0.22, e.u * 0.1) * 0.65),
  }],
  ['pin_voronoi_crust', 'Voronoi Crust', 'Irregular cellular plates rise along crisp polygonal boundaries.', {
    audioHeight: (x, y, e) => { const edge = voronoiEdge(x + e.motion.mid * 9, y - e.motion.low * 7, e, 9); return (edge - 0.28) * e.motion.high * 0.9 + Math.sin(x / e.u * 4 + y / e.u * 5) * e.motion.bass * 0.18; },
    
    clock: (e) => 0.004 + e.motion.flux * 0.022 + e.motion.high * 0.012,
    trigger: (rc) => rc.motion.flux > 0.82 || rc.motion.transient > 0.8,
    head: 'square', gap: 1.12,
    z: (x, y, e) => 0.08 + voronoiEdge(x, y, e, 8) * (0.9 + e.bass * 0.35),
    lean: (x, y, e) => [Math.sin(x / e.u * 3) * 0.9, -1.2 + Math.cos(y / e.u * 3) * 0.7],
  }],
  ['pin_leaf_venation', 'Leaf Venation', 'A central midrib sends branching veins through an expanding leaf-shaped surface.', {
    audioHeight: (x, y, e) => { const nx = (x - e.w * 0.5) / e.u, ny = (y - e.h * 0.5) / e.u; const vein = Math.exp(-Math.abs(nx - Math.sin(ny * 12) * 0.08) * (28 + e.motion.mid * 35)); const branches = Math.sin(Math.abs(ny) * 45 + Math.abs(nx) * 22 + e.motion.high * 7); return vein * e.motion.mid * 0.5 + branches * e.motion.high * 0.12; },
    
    clock: (e) => 0.004 + e.motion.mid * 0.02 + e.motion.stereo * 0.012,
    trigger: (rc) => rc.frame.tonePulse > 0.74 || rc.motion.mid > 0.84,
    head: 'dash', gap: 0.9,
    z: (x, y, e) => {
      const nx = (x - e.w * 0.5) / e.u, ny = (y - e.h * 0.5) / e.u;
      const envelope = bell(nx * 3.4) * Math.max(0, 1 - Math.abs(ny) * 1.55);
      const midrib = bell(ny / 0.018);
      const veins = Math.max(0, Math.sin(Math.abs(nx) * 42 - Math.abs(ny) * 17 + e.t * 0.2));
      return envelope * (0.2 + midrib * 0.65 + veins * 0.52);
    },
    lean: (x, y) => [x > 0 ? -1.3 : 1.3, -0.9],
  }],
  ['pin_fractal_bough', 'Fractal Bough', 'Branch-like recursive ridges fork into smaller tendrils from a central trunk.', {
    audioHeight: (x, y, e) => { const nx = x / e.u, ny = y / e.u; const trunk = Math.exp(-Math.abs(nx - 0.5) * (18 + e.motion.bass * 24)); const fork = Math.sin(nx * 31 + Math.abs(ny - 0.5) * (22 + e.motion.mid * 25)); return trunk * e.motion.bass * 0.48 + fork * e.motion.mid * 0.24 + Math.sin(nx * 93 + ny * 71) * e.motion.high * 0.08; },
    
    clock: (e) => 0.004 + e.motion.bass * 0.02 + e.motion.mid * 0.014,
    trigger: (rc) => rc.motion.bass > 0.84 || rc.motion.mid > 0.86,
    head: 'hair', gap: 0.82,
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      const a = Math.sin(nx * 15 + Math.sin(ny * 8 + e.t * 0.2) * 4);
      const b = Math.sin(nx * 31 - Math.sin(ny * 17) * 2.5);
      const envelope = Math.max(0, 1 - Math.abs(nx - 0.5) * 1.5);
      return envelope * (0.2 + Math.pow(Math.max(0, a * b), 2) * 1.15);
    },
    lean: (x, y, e) => [Math.sin(y / e.u * 16 + e.t) * 1.8, -1.5],
  }],
  ['pin_geodesic_dome', 'Geodesic Dome', 'Faceted spherical latitude bands intersect with a triangular angular cage.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const cage = Math.abs(Math.sin(a * 10 + r * 28)); return cage * e.motion.high * 0.32 + (1 - r) * e.motion.bass * 0.46 + Math.cos(a * 5 - r * 18) * e.motion.mid * 0.16; },
    
    clock: (e) => 0.004 + e.motion.high * 0.018 + e.motion.bass * 0.014,
    trigger: (rc) => rc.motion.high > 0.82 || rc.motion.bass > 0.86,
    head: 'ring',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const latitude = Math.abs(Math.sin(r * 72));
      const longitude = Math.abs(Math.sin(a * 10 + r * 12));
      return bell((r - 0.38) / 0.28) * (0.2 + latitude * 0.38 + longitude * 0.5);
    },
  }],
  ['pin_gear_sun', 'Gear Sun', 'A radial crown of precision teeth rotates above a recessed central hub.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const teeth = Math.cos(a * 24 + e.motion.low * 5); const crown = Math.pow(Math.max(0, teeth), 5); return crown * e.motion.high * 0.48 + bell((r - 0.34) / 0.12) * e.motion.bass * 0.4; },
    
    clock: (e) => 0.004 + e.motion.low * 0.02 + e.motion.high * 0.014,
    trigger: (rc) => rc.beat.kick || rc.motion.low > 0.84,
    head: 'square',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const teeth = 0.5 + 0.5 * Math.cos(a * 24 + e.t * 0.9);
      return bell((r - (0.34 + teeth * 0.075)) * 17) * 1.05 + bell(r * 16) * 0.32;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 1.7, Math.cos(a) * 1.7]; },
  }],
  ['pin_clock_escapement', 'Clock Escapement', 'Alternating locking teeth and impulse faces advance in mechanical pulses.', {
    audioHeight: (x, y, e) => { const tooth = Math.sin(x / e.u * 38 + e.motion.mid * 8); const lock = Math.sign(Math.cos(y / e.u * 9 + e.motion.low * 5)); return Math.max(0, tooth * lock) * e.motion.high * 0.42 + e.motion.transient * bell((x / e.u - 0.5) * 9) * 0.5; },
    
    clock: (e) => 0.004 + e.motion.transient * 0.026 + e.motion.mid * 0.01,
    trigger: (rc) => rc.frame.clickPulse > 0.72 || rc.motion.transient > 0.82,
    head: 'cross',
    z: (x, y, e) => {
      const dx = x / e.u - 0.5, dy = y / e.u - 0.5;
      const wheel = gearHeight(x, y, e.w * 0.36, e.h * 0.5, e.u * 0.21, 13, e.t * 1.5);
      const pawl = gaussian(x, y, e.w * (0.5 + 0.12 * Math.sin(e.t * 1.5)), e.h * 0.32, e.u * 0.035, e.u * 0.12);
      return wheel + pawl * 0.85 + bell((dx + dy * 0.4) * 18) * e.drive * 0.25;
    },
  }],
  ['pin_warp_weft', 'Warp / Weft', 'Interlaced pin rows alternate lift at every crossing like a living Jacquard loom.', {
    audioHeight: (x, y, e) => { const warp = Math.sin(x / e.u * 44 + e.motion.mid * 6); const weft = Math.cos(y / e.u * 37 - e.motion.low * 5); return warp * e.motion.mid * 0.27 + weft * e.motion.low * 0.27 + warp * weft * e.motion.high * 0.22; },
    
    clock: (e) => 0.004 + e.motion.mid * 0.018 + e.motion.low * 0.012,
    trigger: (rc) => rc.frame.tonePulse > 0.72 || rc.motion.mid > 0.84,
    head: 'dash', gap: 1.2,
    z: (x, y, e) => {
      const a = Math.sin(x / e.u * 34 + e.t), b = Math.sin(y / e.u * 34 - e.t * 0.72);
      const crossing = Math.pow(Math.max(0, a * b), 3);
      return 0.12 + Math.abs(a) * 0.32 + Math.abs(b) * 0.32 + crossing * 0.58;
    },
    lean: (x, y, e) => [Math.sin(y / e.u * 34 - e.t) * 1.1, -Math.sin(x / e.u * 34 + e.t) * 1.1],
  }],
  ['pin_tornado_funnel', 'Tornado Funnel', 'A tapering rotating column pulls the pin field into a suspended vortex.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const twist = Math.sin(a * 5 + r * (28 + e.motion.low * 22) - e.motion.bass * 8); return twist * e.motion.low * 0.4 + (1 - r) * e.motion.bass * 0.62; }, audioLean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * e.motion.low * 1.4, Math.cos(a) * e.motion.low * 1.4]; },
    
    clock: (e) => 0.004 + e.motion.low * 0.022 + e.motion.stereo * 0.014,
    trigger: (rc) => rc.motion.low > 0.84 || rc.motion.stereo > 0.82,
    head: 'hair',
    z: (x, y, e) => {
      const nx = (x - e.w * 0.5) / e.u, ny = y / e.u;
      const radius = 0.045 + Math.max(0, ny) * 0.34;
      const r = Math.hypot(nx - 0.5 * Math.sin(e.t * 0.4 + ny * 6), ny - 0.52);
      return bell((r - radius) * 20) * (0.3 + ny * 1.1);
    },
    lean: (x, y, e) => { const a = Math.atan2(y - e.h * 0.52, x - e.w * 0.5) + e.t; return [Math.cos(a) * 2.2, Math.sin(a) * 2.2]; },
  }],
  ['pin_vortex_street', 'Vortex Street', 'Alternating vortices trail behind an obstruction in a staggered fluid wake.', {
    audioHeight: (x, y, e) => { const wake = Math.sin(y / e.u * 23 + Math.sin(x / e.u * 8) * 2 + e.motion.mid * 6); const envelope = Math.exp(-Math.abs(x / e.u - 0.5) * 2); return wake * envelope * e.motion.mid * 0.48 + Math.sin(y / e.u * 61 + e.motion.high * 9) * e.motion.high * 0.1; },
    
    clock: (e) => 0.004 + e.motion.mid * 0.02 + e.motion.high * 0.012,
    trigger: (rc) => rc.motion.mid > 0.84 || rc.motion.transient > 0.8,
    head: 'dot',
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      let sum = 0;
      for (let i = 0; i < 7; i++) {
        const cx = 0.18 + i * 0.105;
        const cy = 0.5 + (i % 2 ? 1 : -1) * 0.09;
        sum += gaussian(nx, ny, cx + e.t * 0.018, cy, 0.07, 0.055);
      }
      return Math.min(1.4, sum * 1.15);
    },
  }],
  ['pin_rainfall', 'Rainfall Basin', 'Discrete impacts send concentric wave rings across a shallow pin basin.', {
    audioHeight: (x, y, e) => { const impacts = hitRings(x, y, e, 0.034 + e.motion.high * 0.035, 0.025 + e.motion.high * 0.025); const stipple = Math.sin(x / e.u * 77 + y / e.u * 53); return impacts * (0.25 + e.motion.transient * 0.8) + stipple * e.motion.high * 0.08; },
    
    clock: (e) => 0.004 + e.motion.transient * 0.026 + e.motion.high * 0.012,
    trigger: (rc) => rc.beat.kick || rc.frame.subPulse > 0.72,
    head: 'ring', gap: 1.15,
    z: (x, y, e) => 0.13 + hitRings(x, y, e, 0.034, 0.035) * 1.2 + e.bass * 0.1,
  }],
  ['pin_river_delta', 'River Delta', 'Branching channels split into distributaries and flatten into a tidal fan.', {
    audioHeight: (x, y, e) => { const nx = x / e.w, ny = y / e.h; const channel = Math.sin(nx * 31 + Math.sin(ny * 13) * 2); const branches = Math.sin(nx * 73 + ny * 18 + e.motion.mid * 7); return channel * e.motion.low * 0.3 + branches * e.motion.mid * 0.22 - Math.abs(nx - 0.5) * e.motion.bass * 0.24; },
    
    clock: (e) => 0.004 + e.motion.low * 0.016 + e.motion.mid * 0.018,
    trigger: (rc) => rc.motion.movement > 0.82 || rc.motion.mid > 0.86,
    head: 'dash',
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      const trunk = Math.abs(nx - 0.5 - ny * 0.12);
      const branches = Math.min(
        Math.abs(nx - 0.5 - Math.sin(ny * 13 + e.t * 0.1) * ny * 0.2),
        Math.abs(nx - 0.5 - Math.sin(ny * 21 - 1) * ny * 0.36),
      );
      return Math.max(bell(trunk * 24) * 0.8, bell(branches * 38) * 0.76) * Math.max(0, 1.1 - ny * 0.5);
    },
    lean: (x, y) => [x < 0.5 ? -1.2 : 1.2, 0.7 + y],
  }],
  ['pin_cascade', 'Cascade Steps', 'Terraced water sheets descend in staggered blocks with bass-driven surges.', {
    audioHeight: (x, y, e) => { const terrace = Math.floor((y / e.h) * (7 + e.motion.mid * 6)) / 7; const lip = Math.exp(-Math.pow(((y / e.h) * 7) % 1 - 0.82, 2) * 90); return (terrace - 0.5) * e.motion.bass * 0.65 + lip * e.motion.high * 0.32 + Math.sin(x / e.u * 48 + e.motion.mid * 5) * e.motion.high * 0.08; },
    
    clock: (e) => 0.004 + e.motion.bass * 0.026 + e.motion.high * 0.01,
    trigger: (rc) => rc.beat.kick || rc.motion.bass > 0.86,
    head: 'square', gap: 1.3,
    z: (x, y, e) => {
      const levels = Math.floor((y / e.u * 15 + Math.sin(x / e.u * 8 + e.t) * 1.2));
      return 0.1 + (levels % 4) * 0.19 + (0.5 + 0.5 * Math.sin(x / e.u * 16 - e.t * 2)) * e.bass * 0.5;
    },
  }],
  ['pin_foam_cells', 'Foam Cells', 'Close-packed foam membranes form irregular polygonal cell walls.', {
    audioHeight: (x, y, e) => { const cells = voronoiEdge(x, y, e, 7 + Math.round(e.motion.mid * 4)); const swell = Math.sin(x / e.u * 9 + y / e.u * 7 + e.motion.low * 5); return cells * e.motion.high * 0.42 + swell * e.motion.low * 0.28; },
    
    clock: (e) => 0.004 + e.motion.high * 0.02 + e.motion.low * 0.014,
    trigger: (rc) => rc.motion.high > 0.84 || rc.motion.low > 0.86,
    head: 'cross', gap: 1.1,
    z: (x, y, e) => 0.08 + voronoiEdge(x, y, e, 11) * 1.25,
  }],
  ['pin_bubble_chamber', 'Bubble Chamber', 'Charged particle tracks curve through a field of expanding bubbles.', {
    audioHeight: (x, y, e) => { const tracks = Math.sin(x / e.u * 27 + y / e.u * 11 + e.motion.high * 9); const bubbles = Math.sin(Math.hypot(x - e.w * 0.43, y - e.h * 0.52) / e.u * 92 + e.motion.transient * 8); return tracks * e.motion.high * 0.28 + bubbles * e.motion.transient * 0.42; },
    
    clock: (e) => 0.004 + e.motion.transient * 0.026 + e.motion.high * 0.012,
    trigger: (rc) => rc.motion.transient > 0.82 || rc.motion.high > 0.86,
    head: 'ring',
    z: (x, y, e) => {
      let sum = 0;
      for (let i = 0; i < 9; i++) {
        const cx = (0.12 + hash2(i, 5, 77) * 0.76) * e.w;
        const cy = (0.12 + hash2(i, 6, 77) * 0.76) * e.h;
        const r = 0.035 + hash2(i, 7, 77) * 0.08 + 0.008 * Math.sin(e.t + i);
        sum += bell((Math.hypot(x - cx, y - cy) / e.u - r) * 35);
      }
      return Math.min(1.4, sum * 0.85);
    },
  }],
  ['pin_lava_crust', 'Lava Crust', 'Molten plates harden into cracked polygons with light leaking through fissures.', {
    audioHeight: (x, y, e) => { const edge = voronoiEdge(x + e.motion.low * 13, y + e.motion.mid * 9, e, 6); const crack = Math.sin(x / e.u * 53 + y / e.u * 41); return (1 - edge) * e.motion.bass * 0.48 + crack * e.motion.high * 0.22; },
    
    clock: (e) => 0.004 + e.motion.bass * 0.024 + e.motion.low * 0.012,
    trigger: (rc) => rc.beat.kick || rc.motion.bass > 0.86,
    head: 'square',
    z: (x, y, e) => {
      const a = Math.sin(x / e.u * 17 + Math.sin(y / e.u * 11) * 2);
      const b = Math.sin(y / e.u * 19 + Math.sin(x / e.u * 13) * 2);
      const crack = Math.pow(Math.max(0, 1 - Math.min(Math.abs(a), Math.abs(b)) * 10), 2);
      return 0.18 + (1 - crack) * 0.72 + crack * (0.2 + e.bass * 0.8);
    },
  }],
  ['pin_quartz_growth', 'Quartz Growth', 'Six-sided crystal facets grow from a nucleation point in angular terraces.', {
    audioHeight: (x, y, e) => { const [r, a] = polar(x, y, e); const facet = Math.cos(Math.round(a / (Math.PI / 3)) * Math.PI / 3 - a); return facet * e.motion.high * 0.28 + Math.sin(r * 44 - e.motion.mid * 8) * e.motion.mid * 0.28 + e.motion.bass * Math.max(0, 0.6 - r) * 0.35; },
    
    clock: (e) => 0.004 + e.motion.high * 0.018 + e.motion.mid * 0.014,
    trigger: (rc) => rc.motion.high > 0.84 || rc.frame.tonePulse > 0.74,
    head: 'dash',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const facet = Math.abs(Math.cos(a * 6 + Math.sin(r * 12) * 0.3));
      return bell((r - 0.28 - facet * 0.055) / 0.17) * 1.15;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [Math.cos(a) * 1.3, Math.sin(a) * 1.3]; },
  }],
  ['pin_glacier_crevasse', 'Glacier Crevasse', 'Long branching ice fractures cut through a slow compression field.', {
    audioHeight: (x, y, e) => { const crack = Math.sin(x / e.u * 17 + Math.sin(y / e.u * 4) * 2); const split = Math.exp(-Math.abs(crack) * (12 + e.motion.high * 30)); return split * e.motion.high * 0.5 + Math.cos(y / e.u * 9) * e.motion.low * 0.24; },
    
    clock: (e) => 0.004 + e.motion.low * 0.02 + e.motion.high * 0.016,
    trigger: (rc) => rc.motion.low > 0.84 || rc.motion.high > 0.86,
    head: 'hair', gap: 0.78,
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      const fracture = Math.abs(Math.sin(nx * 9 + Math.sin(ny * 5 + e.t * 0.08) * 1.9));
      const split = Math.abs(Math.sin(nx * 21 - ny * 6));
      return 0.22 + bell(fracture * 5) * 0.82 + bell(split * 7) * 0.28;
    },
    lean: (x, y, e) => [Math.sin(y / e.u * 4) * 1.4, -1.8],
  }],
];

export const PINS_EXTRA_A_AUDIO_HEIGHTS = VARIANTS.map(([, , , variant]) => variant.audioHeight);

export const PINS_EXTRA_A = VARIANTS.map(([id, name, description, variant]) =>
  [id, name, description, pinStyle(variant)] as const
);
