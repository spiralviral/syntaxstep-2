import createREGL from 'regl';

export const GPU_MAX_EDGE = 1920;
export const GPU_MAX_PIXELS = 1920 * 1080;

export interface GpuPalette {
  background: string;
  foreground: string;
  accent: string;
}

export interface GpuLayerRequest {
  shader: 'curl-flow';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Deterministic renderer phase; never a wall-clock timestamp. */
  time: number;
  bass: number;
  mid: number;
  high: number;
  build: number;
  complexity: number;
  density: number;
  seed: number;
  palette: GpuPalette;
}

export interface GpuTargetSize {
  width: number;
  height: number;
  scale: number;
}

export interface GpuUniformValues {
  time: number;
  bass: number;
  mid: number;
  high: number;
  build: number;
  complexity: number;
  density: number;
  seed: number;
}

interface SceneProps extends GpuUniformValues {
  resolution: [number, number];
}

interface PaletteProps {
  background: [number, number, number];
  foreground: [number, number, number];
  accent: [number, number, number];
}

type ReglInstance = ReturnType<typeof createREGL>;
type ReglTexture = ReturnType<ReglInstance['texture']>;
type ReglFramebuffer = ReturnType<ReglInstance['framebuffer']>;
type ReglBuffer = ReturnType<ReglInstance['buffer']>;
type DrawScene = (props: SceneProps) => void;
type DrawPalette = (props: PaletteProps) => void;

interface GpuRuntime {
  regl: ReglInstance;
  canvas: HTMLCanvasElement;
  texture: ReglTexture;
  target: ReglFramebuffer;
  quad: ReglBuffer;
  drawScene: DrawScene;
  drawPalette: DrawPalette;
  width: number;
  height: number;
  contextLost: boolean;
}

const VERTEX_SHADER = `
precision highp float;
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const SCENE_FRAGMENT_SHADER = `
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uBuild;
uniform float uComplexity;
uniform float uDensity;
uniform float uSeed;
varying vec2 vUv;

void main() {
  vec2 uv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
  vec2 p = uv - 0.5;
  p.x *= uResolution.x / max(1.0, uResolution.y);

  float drift = sin(p.y * (6.0 + uMid * 3.0) + uTime * 0.72 + uSeed * 6.2831)
    + cos(p.x * (5.0 + uHigh * 2.0) - uTime * 0.51);
  float angle = drift * 1.22 + uMid * 1.7;
  float density = 15.0 + uDensity * 12.0 + uComplexity * 4.0 + uBuild * 7.0;
  density += uBass * 5.0;
  vec2 direction = vec2(cos(angle), sin(angle));
  float coordinate = dot(p, direction) * density;
  float ridge = 1.0 - smoothstep(0.025 + uHigh * 0.012, 0.095 + uHigh * 0.018,
    abs(sin(coordinate + sin(p.y * 8.0 + uTime * 0.2) * (0.2 + uBuild * 0.3))));
  float crossCoordinate = p.y * (9.0 + uMid * 5.0)
    + sin(p.x * 7.0 - uTime * 0.33 + uBass) * (0.8 + uBuild * 0.35);
  float crossRidge = 1.0 - smoothstep(0.02, 0.12, abs(sin(crossCoordinate)));
  float fine = 1.0 - smoothstep(0.02, 0.16,
    abs(sin((p.x * 31.0 + p.y * 17.0) * (0.45 + uHigh * 0.8) + uTime * 0.24)));
  float whiteSignal = max(ridge, crossRidge * (0.18 + uMid * 0.18));
  whiteSignal = max(whiteSignal, fine * uHigh * 0.32);
  float redSignal = smoothstep(0.72, 1.08, ridge + uBass * 0.22 + uBuild * 0.26);
  float brightness = max(whiteSignal * 0.62, redSignal * 0.96);
  gl_FragColor = vec4(vec3(clamp(brightness, 0.0, 1.0)), 1.0);
}
`;

const PALETTE_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uScene;
uniform vec3 uBackground;
uniform vec3 uForeground;
uniform vec3 uAccent;
varying vec2 vUv;
void main() {
  float brightness = texture2D(uScene, vUv).r;
  vec3 color = uBackground;
  if (brightness > 0.34) color = uForeground;
  if (brightness > 0.78) color = uAccent;
  gl_FragColor = vec4(color, 1.0);
}
`;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** Preserve aspect ratio while keeping every GPU render within a 1080p pixel budget. */
export function getGpuTargetSize(width: number, height: number): GpuTargetSize {
  const sourceWidth = Math.max(1, Math.round(Number.isFinite(width) ? width : 1));
  const sourceHeight = Math.max(1, Math.round(Number.isFinite(height) ? height : 1));
  const edgeScale = GPU_MAX_EDGE / Math.max(sourceWidth, sourceHeight);
  const pixelScale = Math.sqrt(GPU_MAX_PIXELS / (sourceWidth * sourceHeight));
  const scale = Math.min(1, edgeScale, pixelScale);
  let targetWidth = Math.max(1, Math.floor(sourceWidth * scale));
  let targetHeight = Math.max(1, Math.floor(sourceHeight * scale));
  while (targetWidth * targetHeight > GPU_MAX_PIXELS) {
    if (targetWidth >= targetHeight) targetWidth--;
    else targetHeight--;
  }
  return { width: targetWidth, height: targetHeight, scale };
}

/** Normalize all GPU inputs before they cross the Canvas2D/WebGL boundary. */
export function createGpuUniformValues(request: GpuLayerRequest): GpuUniformValues {
  return {
    time: finite(request.time),
    bass: clamp01(request.bass),
    mid: clamp01(request.mid),
    high: clamp01(request.high),
    build: clamp01(request.build),
    complexity: Math.max(0, Math.min(1.8, finite(request.complexity))),
    density: clamp01(request.density),
    seed: ((Math.abs(finite(request.seed)) % 10000) / 10000),
  };
}

export function parsePaletteHex(value: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(value);
  if (!match) return [0, 0, 0];
  const packed = Number.parseInt(match[1], 16);
  return [
    ((packed >> 16) & 255) / 255,
    ((packed >> 8) & 255) / 255,
    (packed & 255) / 255,
  ];
}

let sharedRuntime: GpuRuntime | null = null;
let gpuUnavailable = false;

function createRuntime(): GpuRuntime | null {
  if (sharedRuntime) return sharedRuntime;
  if (gpuUnavailable || typeof document === 'undefined') return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const regl = createREGL({
      canvas,
      attributes: {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      },
    });
    const quad = regl.buffer([[-1, -1], [1, -1], [-1, 1], [1, 1]]);
    const texture = regl.texture({
      width: 2,
      height: 2,
      format: 'rgba',
      min: 'linear',
      mag: 'linear',
    });
    const target = regl.framebuffer({ color: texture, depth: false, stencil: false });
    const drawScene = regl({
      vert: VERTEX_SHADER,
      frag: SCENE_FRAGMENT_SHADER,
      attributes: { aPosition: quad },
      uniforms: {
        uResolution: (_context, props: SceneProps) => props.resolution,
        uTime: (_context, props: SceneProps) => props.time,
        uBass: (_context, props: SceneProps) => props.bass,
        uMid: (_context, props: SceneProps) => props.mid,
        uHigh: (_context, props: SceneProps) => props.high,
        uBuild: (_context, props: SceneProps) => props.build,
        uComplexity: (_context, props: SceneProps) => props.complexity,
        uDensity: (_context, props: SceneProps) => props.density,
        uSeed: (_context, props: SceneProps) => props.seed,
      },
      framebuffer: target,
      primitive: 'triangle strip',
      count: 4,
    }) as unknown as DrawScene;
    const drawPalette = regl({
      vert: VERTEX_SHADER,
      frag: PALETTE_FRAGMENT_SHADER,
      attributes: { aPosition: quad },
      uniforms: {
        uScene: texture,
        uBackground: (_context, props: PaletteProps) => props.background,
        uForeground: (_context, props: PaletteProps) => props.foreground,
        uAccent: (_context, props: PaletteProps) => props.accent,
      },
      primitive: 'triangle strip',
      count: 4,
    }) as unknown as DrawPalette;

    const runtime: GpuRuntime = {
      regl,
      canvas,
      texture,
      target,
      quad,
      drawScene,
      drawPalette,
      width: 2,
      height: 2,
      contextLost: false,
    };
    regl.on('lost', () => { runtime.contextLost = true; });
    regl.on('restore', () => {
      runtime.contextLost = false;
      if (runtime.width > 0 && runtime.height > 0) {
        runtime.target.resize(runtime.width, runtime.height);
      }
    });
    sharedRuntime = runtime;
    return runtime;
  } catch {
    gpuUnavailable = true;
    return null;
  }
}

/**
 * Render one style-owned GPU shader into the shared 1080p framebuffer, map its
 * luminance to the supplied three-colour palette, then composite into Canvas2D.
 */
export function renderSharedGpuLayer(
  ctx: CanvasRenderingContext2D,
  request: GpuLayerRequest
): boolean {
  const runtime = createRuntime();
  if (!runtime || runtime.contextLost) return false;

  try {
    const size = getGpuTargetSize(request.width, request.height);
    if (runtime.width !== size.width || runtime.height !== size.height) {
      runtime.canvas.width = size.width;
      runtime.canvas.height = size.height;
      runtime.target.resize(size.width, size.height);
      runtime.width = size.width;
      runtime.height = size.height;
    }
    runtime.regl.poll();
    const uniforms = createGpuUniformValues(request);
    runtime.drawScene({
      ...uniforms,
      resolution: [size.width, size.height],
    });
    runtime.drawPalette({
      background: parsePaletteHex(request.palette.background),
      foreground: parsePaletteHex(request.palette.foreground),
      accent: parsePaletteHex(request.palette.accent),
    });
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(runtime.canvas, request.x, request.y, request.width, request.height);
    ctx.restore();
    return true;
  } catch {
    return false;
  }
}
