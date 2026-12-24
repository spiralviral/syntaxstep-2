import { hash2 } from './types';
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
    head: 'hair', gap: 0.82,
    z: (x, y, e) => 0.18 + Math.pow(0.5 + 0.5 * Math.sin(y / e.u * 12 + Math.sin(x / e.u * 5 + e.t) * 2.4), 3) * 0.95,
    lean: (x, y, e) => [Math.sin(y / e.u * 8 + e.t) * 1.4, -1.8],
  }],
  ['pin_faultline', 'Faultline Shear', 'A diagonal geological rupture offsets two pin fields under low-frequency pressure.', {
    head: 'square',
    z: (x, y, e) => {
      const fault = y - x * 0.48 - Math.sin(x / e.u * 5 + e.t * 0.3) * e.u * 0.035;
      return 0.12 + bell(fault / (e.u * 0.055)) * 1.1 + (fault > 0 ? 0.18 : 0);
    },
    lean: (x, y, e) => [0.9, y - x * 0.48 > 0 ? -1.8 : 0.8],
  }],
  ['pin_cymatic_plate', 'Cymatic Plate', 'Nodal standing-wave geometry builds vibrating islands and quiet channels.', {
    head: 'dot', gap: 0.92,
    z: (x, y, e) => Math.abs(Math.sin(x / e.u * 29 + e.t) * Math.sin(y / e.u * 23 - e.t * 0.73)) * (0.68 + e.bass * 0.6),
  }],
  ['pin_magnetic_dipole', 'Magnetic Dipole', 'A two-pole magnetic field bends pin lean around opposing charged centres.', {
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
    head: 'dash',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const warped = r + 0.045 * Math.sin(a * 2 + e.t * 0.18);
      return 0.25 + bell(Math.sin(warped * 82 + a * 1.8) * 0.32) * 0.95;
    },
  }],
  ['pin_accretion_disk', 'Accretion Disk', 'A tilted spiral disk compresses into a bright central gravitational well.', {
    head: 'dash', gap: 0.88,
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const spiral = Math.sin(a * 3.2 + Math.log(0.08 + r) * 11 - e.t * 2.2);
      return bell((r - 0.34) / 0.2) * (0.25 + 0.95 * (0.5 + spiral * 0.5)) + bell(r / 0.075) * 0.9;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 2, Math.cos(a) * 2]; },
  }],
  ['pin_solar_corona', 'Solar Corona', 'Radial plasma streamers flare from a pulsing stellar surface.', {
    head: 'hair',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const rays = Math.pow(Math.max(0, Math.cos(a * 28 + Math.sin(a * 5) * 2)), 12);
      return bell((r - 0.24) / 0.13) * 0.55 + rays * Math.max(0, 1 - r) * (0.45 + e.bass * 0.6);
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [Math.cos(a) * 2.4, Math.sin(a) * 2.4]; },
  }],
  ['pin_nebula_cloud', 'Nebula Cloud', 'Layered gaseous knots form a drifting cloud with dark channels between them.', {
    head: 'dot', gap: 0.9,
    z: (x, y, e) => Math.min(1.4,
      gaussian(x, y, e.w * 0.28, e.h * 0.38, e.u * 0.2, e.u * 0.28) * 0.95 +
      gaussian(x, y, e.w * 0.56, e.h * 0.57, e.u * 0.22, e.u * 0.16) * 0.8 +
      gaussian(x, y, e.w * 0.78, e.h * 0.34, e.u * 0.13, e.u * 0.2) * 0.7 +
      gaussian(x, y, e.w * (0.5 + 0.08 * Math.sin(e.t)), e.h * 0.82, e.u * 0.22, e.u * 0.1) * 0.65),
  }],
  ['pin_voronoi_crust', 'Voronoi Crust', 'Irregular cellular plates rise along crisp polygonal boundaries.', {
    head: 'square', gap: 1.12,
    z: (x, y, e) => 0.08 + voronoiEdge(x, y, e, 8) * (0.9 + e.bass * 0.35),
    lean: (x, y, e) => [Math.sin(x / e.u * 3) * 0.9, -1.2 + Math.cos(y / e.u * 3) * 0.7],
  }],
  ['pin_leaf_venation', 'Leaf Venation', 'A central midrib sends branching veins through an expanding leaf-shaped surface.', {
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
    head: 'ring',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const latitude = Math.abs(Math.sin(r * 72));
      const longitude = Math.abs(Math.sin(a * 10 + r * 12));
      return bell((r - 0.38) / 0.28) * (0.2 + latitude * 0.38 + longitude * 0.5);
    },
  }],
  ['pin_gear_sun', 'Gear Sun', 'A radial crown of precision teeth rotates above a recessed central hub.', {
    head: 'square',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const teeth = 0.5 + 0.5 * Math.cos(a * 24 + e.t * 0.9);
      return bell((r - (0.34 + teeth * 0.075)) * 17) * 1.05 + bell(r * 16) * 0.32;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 1.7, Math.cos(a) * 1.7]; },
  }],
  ['pin_clock_escapement', 'Clock Escapement', 'Alternating locking teeth and impulse faces advance in mechanical pulses.', {
    head: 'cross',
    z: (x, y, e) => {
      const dx = x / e.u - 0.5, dy = y / e.u - 0.5;
      const wheel = gearHeight(x, y, e.w * 0.36, e.h * 0.5, e.u * 0.21, 13, e.t * 1.5);
      const pawl = gaussian(x, y, e.w * (0.5 + 0.12 * Math.sin(e.t * 1.5)), e.h * 0.32, e.u * 0.035, e.u * 0.12);
      return wheel + pawl * 0.85 + bell((dx + dy * 0.4) * 18) * e.drive * 0.25;
    },
  }],
  ['pin_warp_weft', 'Warp / Weft', 'Interlaced pin rows alternate lift at every crossing like a living Jacquard loom.', {
    head: 'dash', gap: 1.2,
    z: (x, y, e) => {
      const a = Math.sin(x / e.u * 34 + e.t), b = Math.sin(y / e.u * 34 - e.t * 0.72);
      const crossing = Math.pow(Math.max(0, a * b), 3);
      return 0.12 + Math.abs(a) * 0.32 + Math.abs(b) * 0.32 + crossing * 0.58;
    },
    lean: (x, y, e) => [Math.sin(y / e.u * 34 - e.t) * 1.1, -Math.sin(x / e.u * 34 + e.t) * 1.1],
  }],
  ['pin_tornado_funnel', 'Tornado Funnel', 'A tapering rotating column pulls the pin field into a suspended vortex.', {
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
    head: 'ring', gap: 1.15,
    z: (x, y, e) => 0.13 + hitRings(x, y, e, 0.034, 0.035) * 1.2 + e.bass * 0.1,
  }],
  ['pin_river_delta', 'River Delta', 'Branching channels split into distributaries and flatten into a tidal fan.', {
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
    head: 'square', gap: 1.3,
    z: (x, y, e) => {
      const levels = Math.floor((y / e.u * 15 + Math.sin(x / e.u * 8 + e.t) * 1.2));
      return 0.1 + (levels % 4) * 0.19 + (0.5 + 0.5 * Math.sin(x / e.u * 16 - e.t * 2)) * e.bass * 0.5;
    },
  }],
  ['pin_foam_cells', 'Foam Cells', 'Close-packed foam membranes form irregular polygonal cell walls.', {
    head: 'cross', gap: 1.1,
    z: (x, y, e) => 0.08 + voronoiEdge(x, y, e, 11) * 1.25,
  }],
  ['pin_bubble_chamber', 'Bubble Chamber', 'Charged particle tracks curve through a field of expanding bubbles.', {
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
    head: 'square',
    z: (x, y, e) => {
      const a = Math.sin(x / e.u * 17 + Math.sin(y / e.u * 11) * 2);
      const b = Math.sin(y / e.u * 19 + Math.sin(x / e.u * 13) * 2);
      const crack = Math.pow(Math.max(0, 1 - Math.min(Math.abs(a), Math.abs(b)) * 10), 2);
      return 0.18 + (1 - crack) * 0.72 + crack * (0.2 + e.bass * 0.8);
    },
  }],
  ['pin_quartz_growth', 'Quartz Growth', 'Six-sided crystal facets grow from a nucleation point in angular terraces.', {
    head: 'dash',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const facet = Math.abs(Math.cos(a * 6 + Math.sin(r * 12) * 0.3));
      return bell((r - 0.28 - facet * 0.055) / 0.17) * 1.15;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [Math.cos(a) * 1.3, Math.sin(a) * 1.3]; },
  }],
  ['pin_glacier_crevasse', 'Glacier Crevasse', 'Long branching ice fractures cut through a slow compression field.', {
    head: 'hair', gap: 0.78,
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      const fracture = Math.abs(Math.sin(nx * 9 + Math.sin(ny * 5 + e.t * 0.08) * 1.9));
      const split = Math.abs(Math.sin(nx * 21 - ny * 6));
      return 0.22 + bell(fracture * 5) * 0.82 + bell(split * 7) * 0.28;
    },
    lean: (x, y, e) => [Math.sin(y / e.u * 4) * 1.4, -1.8],
  }],
  ['pin_dune_ridges', 'Dune Ridges', 'Wind-carved sand waves migrate diagonally and accumulate into long soft ridges.', {
    head: 'dash',
    z: (x, y, e) => {
      const warped = y / e.u * 17 + Math.sin(x / e.u * 6 - e.t * 0.3) * 2.4;
      return 0.15 + Math.pow(0.5 + 0.5 * Math.sin(warped), 4) * (0.75 + e.bass * 0.35);
    },
    lean: (x, y, e) => [Math.cos(y / e.u * 17 + e.t) * 1.1, -1.2],
  }],
  ['pin_mountain_spine', 'Mountain Spine', 'A chain of sharp peaks and folded foothills rises out of a low relief plane.', {
    head: 'square',
    z: (x, y, e) => {
      let peaks = 0;
      for (let i = 0; i < 6; i++) peaks += gaussian(x / e.u, y / e.u, 0.12 + i * 0.15, 0.42 + 0.09 * Math.sin(i * 1.7), 0.055, 0.19);
      const ridge = bell((y / e.u - 0.42 - 0.08 * Math.sin(x / e.u * 9)) * 8);
      return Math.min(1.4, peaks * 0.7 + ridge * 0.48);
    },
  }],
  ['pin_canyon_strata', 'Canyon Strata', 'Eroded cliff bands stack into stepped sedimentary walls and deep cuts.', {
    head: 'dash',
    z: (x, y, e) => {
      const strata = Math.sin((y / e.u * 22 + Math.sin(x / e.u * 4) * 1.3) * 1.2);
      const cliff = bell((x / e.u - 0.5 - 0.16 * Math.sin(y / e.u * 3)) * 10);
      return 0.18 + Math.abs(strata) * 0.38 + cliff * 0.84;
    },
  }],
  ['pin_tectonic_shift', 'Tectonic Plates', 'Offset continental plates grind, separate and rebound across a deep fault.', {
    head: 'cross',
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      const fault = nx - 0.48 - 0.035 * Math.sin(ny * 9 + e.t * 0.2);
      const displacement = fault > 0 ? 0.3 : -0.1;
      return 0.16 + Math.abs(Math.sin((ny + displacement) * 11 + nx * 3)) * 0.38 + bell(fault * 22) * 1.05;
    },
  }],
  ['pin_braid_field', 'Braid Field', 'Three interwoven sinusoidal strands pass over and under in a shifting knot.', {
    head: 'dash', gap: 0.95,
    z: (x, y, e) => {
      const nx = x / e.u, ny = y / e.u;
      const a = bell(Math.sin(ny * 12 + nx * 5 + e.t * 0.4) * 13);
      const b = bell(Math.sin(ny * 12 - nx * 5 - e.t * 0.3) * 13);
      const c = bell(Math.sin(nx * 13 + e.t * 0.2) * 11);
      return Math.min(1.4, a * 0.58 + b * 0.58 + c * 0.36);
    },
    lean: (x, y, e) => [Math.cos(y / e.u * 12 + e.t) * 1.3, Math.sin(x / e.u * 13) * 1.3],
  }],
  ['pin_rosette_engine', 'Rosette Engine', 'Offset floral rosettes tessellate into a mechanical ornament field.', {
    head: 'ring',
    z: (x, y, e) => {
      const dx = (x / e.u * 5) % 1 - 0.5, dy = (y / e.u * 5) % 1 - 0.5;
      const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      return bell((r - 0.22 - 0.07 * Math.cos(a * 8 + e.t * 0.2)) * 28) * 0.9;
    },
  }],
  ['pin_helix_column', 'Helix Column', 'Twin helical ridges wind around a vertical cylindrical field.', {
    head: 'hair',
    z: (x, y, e) => {
      const a = (x / e.w) * TAU * 2.4 + (y / e.h) * TAU * 2.6 - e.t;
      return 0.1 + Math.pow(0.5 + 0.5 * Math.sin(a), 4) * 1.15;
    },
    lean: (x, y, e) => [Math.sin(y / e.h * TAU) * 1.4, -1.7],
  }],
  ['pin_heartbeat_membrane', 'Heartbeat Membrane', 'Concentric elastic tissue rings contract sharply on the downbeat.', {
    head: 'dot',
    z: (x, y, e) => {
      const [r] = polar(x, y, e);
      const pulse = 0.035 * Math.sin(e.t * 1.6) + e.drive * 0.08;
      return 0.18 + bell((r - 0.28 - pulse) / 0.035) * 1.1 + bell((r - 0.44 + pulse) / 0.028) * 0.62;
    },
  }],
  ['pin_skull_relief', 'Skull Relief', 'A cranial dome, paired orbital recesses and nasal ridge form a carved anatomical mask.', {
    head: 'dot', gap: 0.92,
    z: (x, y, e) => {
      const nx = (x - e.w * 0.5) / e.u, ny = (y - e.h * 0.47) / e.u;
      const cranium = gaussian(nx, ny, 0, -0.05, 0.19, 0.25) * 0.85;
      const jaw = gaussian(nx, ny, 0, 0.2, 0.12, 0.11) * 0.48;
      const eyes = gaussian(nx, ny, -0.085, 0.01, 0.045, 0.07) + gaussian(nx, ny, 0.085, 0.01, 0.045, 0.07);
      const nose = gaussian(nx, ny, 0, 0.12, 0.032, 0.085) * 0.6;
      return Math.max(0, cranium + jaw + nose - eyes * 0.72);
    },
  }],
  ['pin_palm_terrain', 'Palm Terrain', 'A raised palm, branching creases and five finger ridges emerge as a relief map.', {
    head: 'dash',
    z: (x, y, e) => {
      const nx = (x - e.w * 0.5) / e.u, ny = (y - e.h * 0.52) / e.u;
      const palm = gaussian(nx, ny, 0, 0.05, 0.13, 0.14);
      const fingers = [-0.12, -0.06, 0, 0.06, 0.12].reduce((sum, dx, i) =>
        sum + gaussian(nx, ny, dx, -0.16 - (i === 2 ? 0.03 : 0), 0.025, 0.13), 0);
      const thumb = gaussian(nx, ny, -0.16, 0.02, 0.045, 0.11);
      return Math.min(1.4, palm * 0.95 + fingers * 0.55 + thumb * 0.8);
    },
  }],
  ['pin_muscle_fibers', 'Muscle Fibers', 'Long striated bundles converge around a raised tendon-like centreline.', {
    head: 'hair', gap: 0.76,
    z: (x, y, e) => {
      const axis = y / e.u - 0.5 - 0.15 * Math.sin(x / e.u * 4);
      const fibers = 0.5 + 0.5 * Math.sin(x / e.u * 95 + axis * 12 + e.t * 0.6);
      return bell(axis / 0.23) * (0.25 + fibers * 0.92);
    },
    lean: (x, y, e) => [Math.sin(y / e.u * 3) * 2, -1.1],
  }],
  ['pin_gear_train', 'Gear Train', 'Three intermeshing toothed wheels rotate in a linked mechanical transmission.', {
    head: 'square', gap: 1.18,
    z: (x, y, e) => Math.min(1.4,
      gearHeight(x, y, e.w * 0.28, e.h * 0.52, e.u * 0.19, 14, e.t) +
      gearHeight(x, y, e.w * 0.56, e.h * 0.43, e.u * 0.16, 11, -e.t * 1.27) +
      gearHeight(x, y, e.w * 0.77, e.h * 0.59, e.u * 0.13, 9, e.t * 1.7)),
  }],
  ['pin_cyclone_eye', 'Cyclone Eye', 'A calm central eye sits inside a rotating wall of storm-driven ridges.', {
    head: 'dash',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const wall = bell((r - 0.34 - 0.025 * Math.sin(a * 3 + e.t)) / 0.075);
      const bands = 0.5 + 0.5 * Math.sin(a * 8 + r * 36 - e.t * 2);
      return bell(r / 0.13) * 0.15 + wall * (0.25 + bands * 0.95);
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a) * 2, Math.cos(a) * 2]; },
  }],
  ['pin_waveguide_modes', 'Waveguide Modes', 'Rectangular cavity modes form orthogonal resonant bands and nodal crossings.', {
    head: 'cross',
    z: (x, y, e) => {
      const a = Math.sin(x / e.w * Math.PI * 8 + e.t * 0.4);
      const b = Math.sin(y / e.h * Math.PI * 5 - e.t * 0.3);
      return Math.abs(a * b) * 1.25 + 0.08;
    },
  }],
  ['pin_sonar_basin', 'Sonar Basin', 'A rotating sonar sweep reveals range rings over a recessed acoustic floor.', {
    head: 'ring', gap: 1.14,
    z: (x, y, e) => {
      const dx = (x - e.w * 0.22) / e.u, dy = (y - e.h * 0.62) / e.u;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const sweep = bell(Math.sin(a - e.t * 1.4) * 18);
      return 0.08 + bell(Math.sin(r * 68) * 0.24) * 0.48 + sweep * 0.72;
    },
  }],
  ['pin_pendulum_wave', 'Pendulum Wave', 'Out-of-phase oscillators turn a straight pin wall into a travelling wave sculpture.', {
    head: 'dash',
    z: (x, y, e) => {
      const xPhase = x / e.w * 13;
      const wave = Math.sin(e.t * 1.3 + xPhase * 0.43);
      const overtone = Math.sin(e.t * 1.3 + xPhase * 0.57);
      return 0.12 + Math.pow(0.5 + 0.5 * Math.sin(y / e.h * 14 + wave * 2.6 + overtone), 3) * 1.12;
    },
    lean: (x, y, e) => [Math.sin(e.t + x / e.w * 13) * 1.3, -1.1],
  }],
  ['pin_bloom_disk', 'Bloom Disk', 'A flower-like radial field opens and closes its segmented petal ridges.', {
    head: 'dot',
    z: (x, y, e) => {
      const [r, a] = polar(x, y, e);
      const petals = 0.5 + 0.5 * Math.cos(a * 12 + e.t * 0.4);
      return bell((r - (0.26 + petals * 0.13)) / 0.045) * 1.2 + bell(r / 0.09) * 0.24;
    },
  }],
  ['pin_moire_saddle', 'Moiré Saddle', 'Counter-sliding curved screens create a sculpted optical interference saddle.', {
    head: 'cross', gap: 1.1,
    z: (x, y, e) => {
      const a = Math.sin(Math.hypot(x - e.w * 0.5, y - e.h * 0.5) / e.u * 43 + e.t);
      const b = Math.sin(x / e.u * 24 + Math.cos(y / e.u * 9) * 2 - e.t * 0.7);
      return Math.abs(a * b) * 1.28;
    },
  }],
  ['pin_honeycomb_relief', 'Honeycomb Relief', 'Hexagonal cells bulge in a staggered honeycomb with bass-driven pressure.', {
    head: 'square', gap: 1.2,
    z: (x, y, e) => {
      const cell = e.u / 9, gx = x / cell, gy = y / (cell * 0.866);
      const q = Math.abs(((gx + (Math.floor(gy) % 2) * 0.5) % 1) - 0.5);
      const ry = Math.abs((gy % 1) - 0.5);
      const edge = Math.max(q * 1.732 + ry, 2 * ry);
      return 0.1 + bell((edge - 0.42) * 17) * (0.75 + e.bass * 0.6);
    },
  }],
  ['pin_city_grid', 'City Grid', 'A dense skyline of pin towers rises from a street plan that breathes with the beat.', {
    head: 'square', gap: 1.28,
    z: (x, y, e) => {
      const col = Math.floor(x / (e.u / 14)), row = Math.floor(y / (e.u / 14));
      const block = hash2(col, row, 313);
      const street = (x % (e.u / 14) < e.u * 0.012) || (y % (e.u / 14) < e.u * 0.012);
      return street ? 0.04 : 0.18 + block * (0.65 + e.drive * 0.55);
    },
    lean: () => [-0.7, -2.2],
  }],
  ['pin_circuit_traces', 'Circuit Traces', 'Orthogonal copper-like routes carry moving signal pulses between pin terminals.', {
    head: 'dash',
    z: (x, y, e) => {
      const sx = Math.sin(x / e.u * 21), sy = Math.sin(y / e.u * 21);
      const route = Math.max(bell(sx * 23), bell(sy * 23) * 0.85);
      const pulse = 0.5 + 0.5 * Math.sin((x + y) / e.u * 18 - e.t * 2);
      return route * (0.2 + pulse * 1.12);
    },
    lean: (x, y, e) => [Math.round(Math.sin(y / e.u * 21)) * 1.4, Math.round(Math.sin(x / e.u * 21)) * -1.4],
  }],
  ['pin_harmonic_scape', 'Harmonic Scape', 'Layered frequency ridges form a stepped mountain range of resonant overtones.', {
    head: 'dash',
    z: (x, y, e) => {
      const nx = x / e.u;
      const a = Math.sin(nx * 19 + e.t * 0.25);
      const b = Math.sin(nx * 33 - e.t * 0.18);
      const c = Math.sin(nx * 51 + e.t * 0.13);
      const envelope = 0.5 + 0.5 * Math.sin(y / e.h * Math.PI);
      return 0.12 + envelope * (0.28 + Math.abs(a) * 0.36 + Math.abs(b) * 0.2 + Math.abs(c) * 0.13);
    },
  }],
  ['pin_subwoofer_cone', 'Subwoofer Cone', 'A speaker membrane flexes as a conical bowl under each low-frequency impact.', {
    head: 'dot',
    z: (x, y, e) => {
      const [r] = polar(x, y, e);
      const displacement = 0.22 + e.bass * 0.58 + e.drive * 0.24;
      return Math.max(0, 1 - r / 0.56) * displacement + bell((r - 0.5) / 0.035) * 0.5;
    },
    lean: (x, y, e) => { const [, a] = polar(x, y, e); return [-Math.sin(a), -Math.cos(a) * 1.8]; },
  }],
  ['pin_crystal_quadrants', 'Crystal Quadrants', 'Four faceted growth fronts collide at a luminous central mineral seam.', {
    head: 'square',
    z: (x, y, e) => {
      const nx = (x - e.w * 0.5) / e.u, ny = (y - e.h * 0.5) / e.u;
      const facet = Math.max(Math.abs(nx + ny), Math.abs(nx - ny));
      const ridges = Math.abs(Math.sin(facet * 88 + Math.min(Math.abs(nx), Math.abs(ny)) * 28));
      return bell((facet - 0.24) * 9) * (0.25 + ridges * 0.9);
    },
  }],
  ['pin_lens_array', 'Lens Array', 'A grid of shallow optical lenses focuses and releases circular pin highlights.', {
    head: 'ring', gap: 1.24,
    z: (x, y, e) => {
      const gx = x / (e.u * 0.26), gy = y / (e.u * 0.26);
      const dx = (gx - Math.round(gx)) * 0.26, dy = (gy - Math.round(gy)) * 0.26;
      const r = Math.hypot(dx, dy);
      return bell((r - 0.07 - 0.008 * Math.sin(e.t + gx)) * 50) * 0.9 + bell(r * 12) * 0.18;
    },
  }],
];

export const PINS_EXTRA = VARIANTS.map(([id, label, description, variant]) =>
  [id, label, description, pinStyle(variant)] as const
);
