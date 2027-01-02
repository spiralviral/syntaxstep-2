import createREGL from 'regl';
import { VERTEX_SHADER, SCENE_FRAGMENT_SHADER, PALETTE_FRAGMENT_SHADER } from './gpuCompositeShaders';
import { MARBLE_FRAGMENT_SHADER } from './marbledInkShader';
import { FIELDPLAY_FRAGMENT_SHADER } from './fieldplayParticleShader';
import { PHYSARUM_FRAGMENT_SHADER } from './physarumShader';
import { REACTION_DIFFUSION_FRAGMENT_SHADER } from './reactionDiffusionShader';
import { PARTICLE_BODY_FRAGMENT_SHADER } from './particleBodyShader';
import { TESSERACT_FRAGMENT_SHADER } from './tesseractShader';
import { FEEDBACK_TUNNEL_FRAGMENT_SHADER } from './feedbackTunnelShader';
import { SIGNAL_CORRUPT_FRAGMENT_SHADER } from './signalCorruptShader';
import { TRUE_DATAMOSH_FRAGMENT_SHADER } from './trueDatamoshShader';
import { TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER } from './trueDatamoshMotionShader';
import { PARTICLE_LIFE_FRAGMENT_SHADER } from './particleLifeShader';
import { createGpuParticleAgentRenderer, type GpuParticleAgentRenderer } from './gpuParticleAgents';

export const GPU_MAX_EDGE = 1920;
export const GPU_MAX_PIXELS = 1920 * 1080;
export const GPU_MAX_EDGE_4K = 3840;
export const GPU_MAX_PIXELS_4K = 3840 * 2160;

export interface GpuPalette {
  background: string;
  foreground: string;
  accent: string;
}

interface GpuBaseRequest {
  x: number; y: number; width: number; height: number;
  time: number; bass: number; mid: number; high: number; build: number;
  complexity: number; density: number; seed: number; palette: GpuPalette;
}
export interface CurlFlowGpuRequest extends GpuBaseRequest { shader: 'curl-flow'; }
export interface MarbledInkGpuRequest extends GpuBaseRequest {
  shader: 'marbled-ink';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
}
export interface FieldplayGpuRequest extends GpuBaseRequest {
  shader: 'fieldplay-particles';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
}
export interface PhysarumGpuRequest extends GpuBaseRequest {
  shader: 'physarum';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
  foodPeaks: [number, number, number, number];
}
export interface ReactionDiffusionGpuRequest extends GpuBaseRequest {
  shader: 'reaction-diffusion';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number; hat: number;
}
export interface ParticleBodyGpuRequest extends GpuBaseRequest {
  shader: 'particle-body';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
}
export interface TesseractGpuRequest extends GpuBaseRequest {
  shader: 'tesseract-depth';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
}
export interface FeedbackTunnelGpuRequest extends GpuBaseRequest {
  shader: 'feedback-tunnel';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
}
export interface SignalCorruptGpuRequest extends GpuBaseRequest {
  shader: 'signal-corrupt';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
  source: HTMLCanvasElement;
  sourceRect: [number, number, number, number];
}
export interface TrueDatamoshGpuRequest extends GpuBaseRequest {
  shader: 'true-datamosh';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
  source: HTMLCanvasElement; sourceRect: [number, number, number, number];
}
export interface GpuParticleAgentsRequest extends GpuBaseRequest {
  shader: 'gpu-particle-agents';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
  pointScale: number;
}
export interface ParticleLifeGpuRequest extends GpuBaseRequest {
  shader: 'particle-life';
  dtScale: number; eventSeed: number; kick: number; snare: number; drop: number;
}
export type GpuLayerRequest = CurlFlowGpuRequest | MarbledInkGpuRequest | FieldplayGpuRequest | PhysarumGpuRequest | ReactionDiffusionGpuRequest | ParticleBodyGpuRequest | TesseractGpuRequest | FeedbackTunnelGpuRequest | SignalCorruptGpuRequest | TrueDatamoshGpuRequest | ParticleLifeGpuRequest | GpuParticleAgentsRequest;

export interface GpuTargetSize { width: number; height: number; scale: number; }
export interface GpuUniformValues {
  time: number; bass: number; mid: number; high: number; build: number;
  complexity: number; density: number; seed: number; dtScale: number;
  eventSeed: number; kick: number; snare: number; drop: number;
}
interface SceneProps extends GpuUniformValues { resolution: [number, number]; }
interface MarbleProps extends GpuUniformValues {
  resolution: [number, number]; previous: ReglTexture; reset: number;
}
interface PhysarumProps extends MarbleProps { foodPeaks: [number, number, number, number]; }
interface ReactionProps extends MarbleProps { hat: number; }
interface SignalProps extends GpuUniformValues { resolution: [number, number]; source: ReglTexture; }
interface DatamoshProps extends MarbleProps { source: ReglTexture; motion: ReglTexture; blockCount: [number, number]; }
interface DatamoshMotionProps extends GpuUniformValues {
  source: ReglTexture; previousSource: ReglTexture; blockCount: [number, number];
}
interface PaletteProps {
  scene: ReglTexture; mode: number;
  background: [number, number, number];
  foreground: [number, number, number];
  accent: [number, number, number];
}

type ReglInstance = ReturnType<typeof createREGL>;
type ReglTexture = ReturnType<ReglInstance['texture']>;
type ReglFramebuffer = ReturnType<ReglInstance['framebuffer']>;
type ReglBuffer = ReturnType<ReglInstance['buffer']>;
type DrawScene = (props: SceneProps) => void;
type DrawMarble = (props: MarbleProps) => void;
type DrawField = (props: MarbleProps) => void;
type DrawPhysarum = (props: PhysarumProps) => void;
type DrawReaction = (props: ReactionProps) => void;
type DrawBody = (props: MarbleProps) => void;
type DrawTesseract = (props: MarbleProps) => void;
type DrawTunnel = (props: MarbleProps) => void;
type DrawSignal = (props: SignalProps) => void;
type DrawDatamosh = (props: DatamoshProps) => void;
type DrawDatamoshMotion = (props: DatamoshMotionProps) => void;
type DrawLife = (props: MarbleProps) => void;
type DrawPalette = (props: PaletteProps) => void;

interface GpuRuntime {
  regl: ReglInstance; canvas: HTMLCanvasElement; texture: ReglTexture;
  particleAgents: GpuParticleAgentRenderer | null;
  sourceCanvas: HTMLCanvasElement; sourceContext: CanvasRenderingContext2D;
  sourceTexture: ReglTexture; previousSourceTexture: ReglTexture;
  datamoshMotionTexture: ReglTexture; datamoshMotionTarget: ReglFramebuffer;
  target: ReglFramebuffer; simulationTexture: ReglTexture;
  simulationTarget: ReglFramebuffer; quad: ReglBuffer;
  drawScene: DrawScene; drawMarbleA: DrawMarble; drawMarbleB: DrawMarble;
  drawFieldA: DrawField; drawFieldB: DrawField;
  drawPhysarumA: DrawPhysarum; drawPhysarumB: DrawPhysarum;
  drawReactionA: DrawReaction; drawReactionB: DrawReaction;
  drawBodyA: DrawBody; drawBodyB: DrawBody;
  drawTesseractA: DrawTesseract; drawTesseractB: DrawTesseract;
  drawTunnelA: DrawTunnel; drawTunnelB: DrawTunnel;
  drawSignal: DrawSignal; drawDatamoshMotion: DrawDatamoshMotion;
  drawDatamoshA: DrawDatamosh; drawDatamoshB: DrawDatamosh;
  drawLifeA: DrawLife; drawLifeB: DrawLife;
  drawPalette: DrawPalette; width: number; height: number; contextLost: boolean;
  marbleIndex: 0 | 1; activeShader: GpuLayerRequest['shader'] | null;
  activeSeed: number; resetMarble: boolean;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}
function finite(value: number): number { return Number.isFinite(value) ? value : 0; }

/** Preserve aspect ratio within the selected render target budget. */
export function getGpuTargetSize(
  width: number, height: number, pixelBudget = GPU_MAX_PIXELS, maxEdge = GPU_MAX_EDGE,
): GpuTargetSize {
  const sw = Math.max(1, Math.round(Number.isFinite(width) ? width : 1));
  const sh = Math.max(1, Math.round(Number.isFinite(height) ? height : 1));
  const safeBudget = Math.max(1, Number.isFinite(pixelBudget) ? pixelBudget : GPU_MAX_PIXELS);
  const safeEdge = Math.max(1, Number.isFinite(maxEdge) ? maxEdge : GPU_MAX_EDGE);
  const scale = Math.min(1, safeEdge / Math.max(sw, sh), Math.sqrt(safeBudget / (sw * sh)));
  let targetWidth = Math.max(1, Math.floor(sw * scale));
  let targetHeight = Math.max(1, Math.floor(sh * scale));
  while (targetWidth * targetHeight > safeBudget) {
    if (targetWidth >= targetHeight) targetWidth--;
    else targetHeight--;
  }
  return { width: targetWidth, height: targetHeight, scale };
}

/** Normalize GPU inputs before they cross the Canvas2D/WebGL boundary. */
export function createGpuUniformValues(request: GpuLayerRequest): GpuUniformValues {
  const stateful = request.shader === 'marbled-ink' || request.shader === 'fieldplay-particles' || request.shader === 'physarum' || request.shader === 'reaction-diffusion' || request.shader === 'particle-body' || request.shader === 'tesseract-depth' || request.shader === 'feedback-tunnel' || request.shader === 'signal-corrupt' || request.shader === 'true-datamosh' || request.shader === 'particle-life' || request.shader === 'gpu-particle-agents' ? request : null;
  return {
    time: finite(request.time), bass: clamp01(request.bass), mid: clamp01(request.mid),
    high: clamp01(request.high), build: clamp01(request.build),
    complexity: Math.max(0, Math.min(1.8, finite(request.complexity))),
    density: clamp01(request.density),
    seed: (Math.abs(finite(request.seed)) % 10000) / 10000,
    dtScale: stateful ? Math.max(0, Math.min(8, finite(stateful.dtScale))) : 0,
    eventSeed: stateful ? (Math.abs(finite(stateful.eventSeed)) % 10000) / 10000 : 0,
    kick: stateful ? clamp01(stateful.kick) : 0,
    snare: stateful ? clamp01(stateful.snare) : 0,
    drop: stateful ? clamp01(stateful.drop) : 0,
  };
}

export function parsePaletteHex(value: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(value);
  if (!match) return [0, 0, 0];
  const packed = Number.parseInt(match[1], 16);
  return [((packed >> 16) & 255) / 255, ((packed >> 8) & 255) / 255, (packed & 255) / 255];
}

let sharedRuntime: GpuRuntime | null = null;
let gpuUnavailable = false;

function createRuntime(): GpuRuntime | null {
  if (sharedRuntime) return sharedRuntime;
  if (gpuUnavailable || typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    const sourceCanvas = document.createElement('canvas');
    canvas.width = 2; canvas.height = 2; sourceCanvas.width = 2; sourceCanvas.height = 2;
    const sourceContext = sourceCanvas.getContext('2d');
    if (!sourceContext) throw new Error('2D source canvas unavailable');
    const regl = createREGL({ canvas, attributes: {
      alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true,
    } });
    const quad = regl.buffer([[-1, -1], [1, -1], [-1, 1], [1, 1]]);
    const texture = regl.texture({ width: 2, height: 2, format: 'rgba', min: 'linear', mag: 'linear' });
    const target = regl.framebuffer({ color: texture, depth: false, stencil: false });
    const simulationTexture = regl.texture({ width: 2, height: 2, format: 'rgba', min: 'linear', mag: 'linear' });
    const simulationTarget = regl.framebuffer({ color: simulationTexture, depth: false, stencil: false });
    const sourceTexture = regl.texture({ width: 2, height: 2, format: 'rgba', min: 'linear', mag: 'linear' });
    const previousSourceTexture = regl.texture({ width: 2, height: 2, format: 'rgba', min: 'linear', mag: 'linear' });
    // RGBA8 motion storage: the shader midpoint-encodes signed block offsets before quantization.
    const datamoshMotionTexture = regl.texture({ width: 2, height: 2, format: 'rgba', min: 'nearest', mag: 'nearest' });
    const datamoshMotionTarget = regl.framebuffer({ color: datamoshMotionTexture, depth: false, stencil: false });
    const particleAgents = createGpuParticleAgentRenderer(regl, quad, target);
    const drawScene = regl({
      vert: VERTEX_SHADER, frag: SCENE_FRAGMENT_SHADER, attributes: { aPosition: quad },
      uniforms: {
        uResolution: (_c, p: SceneProps) => p.resolution, uTime: (_c, p: SceneProps) => p.time,
        uBass: (_c, p: SceneProps) => p.bass, uMid: (_c, p: SceneProps) => p.mid,
        uHigh: (_c, p: SceneProps) => p.high, uBuild: (_c, p: SceneProps) => p.build,
        uComplexity: (_c, p: SceneProps) => p.complexity, uDensity: (_c, p: SceneProps) => p.density,
        uSeed: (_c, p: SceneProps) => p.seed,
      },
      framebuffer: target, primitive: 'triangle strip', count: 4,
    }) as unknown as DrawScene;
    const marbleConfig = {
      vert: VERTEX_SHADER, frag: MARBLE_FRAGMENT_SHADER, attributes: { aPosition: quad },
      uniforms: {
        uPrevious: (_c: unknown, p: MarbleProps) => p.previous,
        uResolution: (_c: unknown, p: MarbleProps) => p.resolution,
        uTime: (_c: unknown, p: MarbleProps) => p.time,
        uBass: (_c: unknown, p: MarbleProps) => p.bass,
        uMid: (_c: unknown, p: MarbleProps) => p.mid,
        uHigh: (_c: unknown, p: MarbleProps) => p.high,
        uBuild: (_c: unknown, p: MarbleProps) => p.build,
        uComplexity: (_c: unknown, p: MarbleProps) => p.complexity,
        uDensity: (_c: unknown, p: MarbleProps) => p.density,
        uSeed: (_c: unknown, p: MarbleProps) => p.seed,
        uDtScale: (_c: unknown, p: MarbleProps) => p.dtScale,
        uEventSeed: (_c: unknown, p: MarbleProps) => p.eventSeed,
        uKick: (_c: unknown, p: MarbleProps) => p.kick,
        uSnare: (_c: unknown, p: MarbleProps) => p.snare,
        uDrop: (_c: unknown, p: MarbleProps) => p.drop,
        uReset: (_c: unknown, p: MarbleProps) => p.reset,
      },
      primitive: 'triangle strip', count: 4,
    };
    const drawMarbleA = regl({ ...marbleConfig, framebuffer: target } as never) as unknown as DrawMarble;
    const drawMarbleB = regl({ ...marbleConfig, framebuffer: simulationTarget } as never) as unknown as DrawMarble;
    const fieldConfig = { ...marbleConfig, frag: FIELDPLAY_FRAGMENT_SHADER };
    const drawFieldA = regl({ ...fieldConfig, framebuffer: target } as never) as unknown as DrawField;
    const drawFieldB = regl({ ...fieldConfig, framebuffer: simulationTarget } as never) as unknown as DrawField;
    const physarumConfig = {
      ...marbleConfig, frag: PHYSARUM_FRAGMENT_SHADER,
      uniforms: { ...marbleConfig.uniforms, uFoodPeaks: (_c: unknown, p: PhysarumProps) => p.foodPeaks },
    };
    const drawPhysarumA = regl({ ...physarumConfig, framebuffer: target } as never) as unknown as DrawPhysarum;
    const drawPhysarumB = regl({ ...physarumConfig, framebuffer: simulationTarget } as never) as unknown as DrawPhysarum;
    const reactionConfig = {
      ...marbleConfig, frag: REACTION_DIFFUSION_FRAGMENT_SHADER,
      uniforms: { ...marbleConfig.uniforms, uHat: (_c: unknown, p: ReactionProps) => p.hat },
    };
    const drawReactionA = regl({ ...reactionConfig, framebuffer: target } as never) as unknown as DrawReaction;
    const drawReactionB = regl({ ...reactionConfig, framebuffer: simulationTarget } as never) as unknown as DrawReaction;
    const bodyConfig = { ...marbleConfig, frag: PARTICLE_BODY_FRAGMENT_SHADER };
    const drawBodyA = regl({ ...bodyConfig, framebuffer: target } as never) as unknown as DrawBody;
    const drawBodyB = regl({ ...bodyConfig, framebuffer: simulationTarget } as never) as unknown as DrawBody;
    const tesseractConfig = { ...marbleConfig, frag: TESSERACT_FRAGMENT_SHADER };
    const drawTesseractA = regl({ ...tesseractConfig, framebuffer: target } as never) as unknown as DrawTesseract;
    const drawTesseractB = regl({ ...tesseractConfig, framebuffer: simulationTarget } as never) as unknown as DrawTesseract;
    const tunnelConfig = { ...marbleConfig, frag: FEEDBACK_TUNNEL_FRAGMENT_SHADER };
    const signalConfig = {
      vert: VERTEX_SHADER, frag: SIGNAL_CORRUPT_FRAGMENT_SHADER, attributes: { aPosition: quad },
      uniforms: {
        uResolution: (_c: unknown, p: SignalProps) => p.resolution,
        uSource: (_c: unknown, p: SignalProps) => p.source,
        uTime: (_c: unknown, p: SignalProps) => p.time,
        uBass: (_c: unknown, p: SignalProps) => p.bass,
        uMid: (_c: unknown, p: SignalProps) => p.mid,
        uHigh: (_c: unknown, p: SignalProps) => p.high,
        uBuild: (_c: unknown, p: SignalProps) => p.build,
        uComplexity: (_c: unknown, p: SignalProps) => p.complexity,
        uDensity: (_c: unknown, p: SignalProps) => p.density,
        uSeed: (_c: unknown, p: SignalProps) => p.seed,
        uDtScale: (_c: unknown, p: SignalProps) => p.dtScale,
        uEventSeed: (_c: unknown, p: SignalProps) => p.eventSeed,
        uKick: (_c: unknown, p: SignalProps) => p.kick,
        uSnare: (_c: unknown, p: SignalProps) => p.snare,
        uDrop: (_c: unknown, p: SignalProps) => p.drop,
      },
      framebuffer: target, primitive: 'triangle strip', count: 4,
    };
    const drawSignal = regl(signalConfig as never) as unknown as DrawSignal;
    const datamoshMotion = regl({
      vert: VERTEX_SHADER, frag: TRUE_DATAMOSH_MOTION_FRAGMENT_SHADER,
      attributes: { aPosition: quad },
      uniforms: {
        uSource: (_c: unknown, p: DatamoshMotionProps) => p.source,
        uPreviousSource: (_c: unknown, p: DatamoshMotionProps) => p.previousSource,
        uBlockCount: (_c: unknown, p: DatamoshMotionProps) => p.blockCount,
        uBass: (_c: unknown, p: DatamoshMotionProps) => p.bass,
        uBuild: (_c: unknown, p: DatamoshMotionProps) => p.build,
      },
      framebuffer: datamoshMotionTarget, primitive: 'triangle strip', count: 4,
    }) as unknown as DrawDatamoshMotion;
    const datamoshConfig = { ...marbleConfig, frag: TRUE_DATAMOSH_FRAGMENT_SHADER, uniforms: {
      ...marbleConfig.uniforms,
      uSource: (_c: unknown, p: DatamoshProps) => p.source,
      uMotion: (_c: unknown, p: DatamoshProps) => p.motion,
      uBlockCount: (_c: unknown, p: DatamoshProps) => p.blockCount,
    } };
    const drawDatamoshA = regl({ ...datamoshConfig, framebuffer: target } as never) as unknown as DrawDatamosh;
    const drawDatamoshB = regl({ ...datamoshConfig, framebuffer: simulationTarget } as never) as unknown as DrawDatamosh;
    const lifeConfig = { ...marbleConfig, frag: PARTICLE_LIFE_FRAGMENT_SHADER };
    const drawLifeA = regl({ ...lifeConfig, framebuffer: target } as never) as unknown as DrawLife;
    const drawLifeB = regl({ ...lifeConfig, framebuffer: simulationTarget } as never) as unknown as DrawLife;
    const drawTunnelA = regl({ ...tunnelConfig, framebuffer: target } as never) as unknown as DrawTunnel;
    const drawTunnelB = regl({ ...tunnelConfig, framebuffer: simulationTarget } as never) as unknown as DrawTunnel;
    const drawPalette = regl({
      vert: VERTEX_SHADER, frag: PALETTE_FRAGMENT_SHADER, attributes: { aPosition: quad },
      uniforms: {
        uScene: (_c, p: PaletteProps) => p.scene,
        uBackground: (_c, p: PaletteProps) => p.background,
        uForeground: (_c, p: PaletteProps) => p.foreground,
        uAccent: (_c, p: PaletteProps) => p.accent,
        uMode: (_c, p: PaletteProps) => p.mode,
      },
      primitive: 'triangle strip', count: 4,
    }) as unknown as DrawPalette;
    const runtime: GpuRuntime = {
      regl, canvas, texture, target, simulationTexture, simulationTarget, sourceCanvas, sourceContext,
      sourceTexture, previousSourceTexture, datamoshMotionTexture, datamoshMotionTarget, particleAgents, quad,
      drawScene, drawMarbleA, drawMarbleB, drawFieldA, drawFieldB, drawPhysarumA, drawPhysarumB, drawReactionA, drawReactionB, drawBodyA, drawBodyB, drawTesseractA, drawTesseractB, drawTunnelA, drawTunnelB, drawSignal, drawDatamoshMotion: datamoshMotion, drawDatamoshA, drawDatamoshB, drawLifeA, drawLifeB, drawPalette, width: 2, height: 2,
      contextLost: false, marbleIndex: 0, activeShader: null,
      activeSeed: Number.NaN, resetMarble: true,
    };
    regl.on('lost', () => { runtime.contextLost = true; });
    regl.on('restore', () => {
      runtime.contextLost = false; runtime.resetMarble = true;
      if (runtime.width > 0 && runtime.height > 0) {
        runtime.target.resize(runtime.width, runtime.height);
        runtime.simulationTarget.resize(runtime.width, runtime.height);
      }
    });
    sharedRuntime = runtime;
    return runtime;
  } catch {
    gpuUnavailable = true;
    return null;
  }
}

export function getGpuPaletteMode(shader: GpuLayerRequest['shader']): number {
  return shader === 'signal-corrupt' || shader === 'true-datamosh' ? 2 : shader === 'reaction-diffusion' ? 1 : 0;
}

function drawPalette(runtime: GpuRuntime, scene: ReglTexture, palette: GpuPalette, mode = 0): void {
  runtime.drawPalette({
    scene, mode, background: parsePaletteHex(palette.background),
    foreground: parsePaletteHex(palette.foreground), accent: parsePaletteHex(palette.accent),
  });
}

/** Render with one shared context and bounded ping-pong targets for persistent marbling. */
export function renderSharedGpuLayer(ctx: CanvasRenderingContext2D, request: GpuLayerRequest): boolean {
  const runtime = createRuntime();
  if (!runtime || runtime.contextLost) return false;
  try {
    const isDatamoshRequest = request.shader === 'true-datamosh';
    const maxTextureSize = runtime.regl.limits.maxTextureSize;
    const size = isDatamoshRequest
      ? getGpuTargetSize(request.width, request.height, GPU_MAX_PIXELS_4K, Math.min(GPU_MAX_EDGE_4K, maxTextureSize))
      : getGpuTargetSize(request.width, request.height);
    if (runtime.width !== size.width || runtime.height !== size.height) {
      runtime.canvas.width = size.width; runtime.canvas.height = size.height;
      runtime.sourceCanvas.width = size.width; runtime.sourceCanvas.height = size.height;
      runtime.sourceTexture.resize(size.width, size.height);
      runtime.previousSourceTexture.resize(size.width, size.height);
      runtime.target.resize(size.width, size.height);
      runtime.simulationTarget.resize(size.width, size.height);
      runtime.width = size.width; runtime.height = size.height; runtime.resetMarble = true;
    }
    runtime.regl.poll();
    const uniforms = createGpuUniformValues(request);
    let output = runtime.texture;
    if (request.shader === 'gpu-particle-agents') {
      const rendered = runtime.particleAgents?.render({
        time: uniforms.time, dtScale: uniforms.dtScale, seed: uniforms.seed,
        bass: uniforms.bass, mid: uniforms.mid, high: uniforms.high,
        complexity: uniforms.complexity, density: uniforms.density,
        resolution: [size.width, size.height], pointScale: request.pointScale,
        forceReset: runtime.resetMarble || runtime.activeShader !== request.shader || runtime.activeSeed !== request.seed,
      }) ?? false;
      if (!rendered) return false;
      output = runtime.texture;
      runtime.activeShader = request.shader; runtime.activeSeed = request.seed; runtime.resetMarble = false;
    } else if (request.shader === 'curl-flow') {
      runtime.drawScene({ ...uniforms, resolution: [size.width, size.height] });
      runtime.activeShader = request.shader; runtime.activeSeed = request.seed;
    } else if (request.shader === 'signal-corrupt') {
      const [sx, sy, sw, sh] = request.sourceRect;
      runtime.sourceContext.clearRect(0, 0, size.width, size.height);
      runtime.sourceContext.drawImage(request.source, sx, sy, sw, sh, 0, 0, size.width, size.height);
      runtime.sourceTexture.subimage(runtime.sourceCanvas, 0, 0);
      runtime.drawSignal({ ...uniforms, resolution: [size.width, size.height], source: runtime.sourceTexture });
      output = runtime.texture;
      runtime.activeShader = request.shader; runtime.activeSeed = request.seed;
    } else {
      const isDatamosh = request.shader === 'true-datamosh';
      if (isDatamosh) {
        const [sx, sy, sw, sh] = request.sourceRect;
        runtime.sourceContext.clearRect(0, 0, size.width, size.height);
        runtime.sourceContext.drawImage(request.source, sx, sy, sw, sh, 0, 0, size.width, size.height);
        runtime.sourceTexture.subimage(runtime.sourceCanvas, 0, 0);
      }
      const reset = runtime.resetMarble || runtime.activeShader !== request.shader || runtime.activeSeed !== request.seed;
      if (isDatamosh && reset) runtime.previousSourceTexture.subimage(runtime.sourceCanvas, 0, 0);
      const nextIndex: 0 | 1 = reset ? 0 : runtime.marbleIndex === 0 ? 1 : 0;
      const previous = nextIndex === 0 ? runtime.simulationTexture : runtime.texture;
      const props: MarbleProps = {
        ...uniforms, resolution: [size.width, size.height], previous, reset: reset ? 1 : 0,
      };
      if (request.shader === 'marbled-ink') {
        if (nextIndex === 0) { runtime.drawMarbleA(props); output = runtime.texture; }
        else { runtime.drawMarbleB(props); output = runtime.simulationTexture; }
      } else if (request.shader === 'fieldplay-particles') {
        if (nextIndex === 0) { runtime.drawFieldA(props); output = runtime.texture; }
        else { runtime.drawFieldB(props); output = runtime.simulationTexture; }
      } else if (request.shader === 'physarum') {
        const physarumProps: PhysarumProps = { ...props, foodPeaks: request.foodPeaks };
        if (nextIndex === 0) { runtime.drawPhysarumA(physarumProps); output = runtime.texture; }
        else { runtime.drawPhysarumB(physarumProps); output = runtime.simulationTexture; }
      } else if (request.shader === 'reaction-diffusion') {
        const reactionProps: ReactionProps = { ...props, hat: request.hat };
        if (nextIndex === 0) { runtime.drawReactionA(reactionProps); output = runtime.texture; }
        else { runtime.drawReactionB(reactionProps); output = runtime.simulationTexture; }
      } else if (request.shader === 'particle-body') {
        if (nextIndex === 0) { runtime.drawBodyA(props); output = runtime.texture; }
        else { runtime.drawBodyB(props); output = runtime.simulationTexture; }
      } else if (request.shader === 'tesseract-depth') {
        if (nextIndex === 0) { runtime.drawTesseractA(props); output = runtime.texture; }
        else { runtime.drawTesseractB(props); output = runtime.simulationTexture; }
      } else if (request.shader === 'true-datamosh') {
        const blockCount: [number, number] = [
          Math.round(16 + uniforms.complexity * 10 + uniforms.density * 7),
          Math.round(11 + uniforms.density * 13 + uniforms.complexity * 3),
        ];
        runtime.datamoshMotionTarget.resize(blockCount[0], blockCount[1]);
        runtime.drawDatamoshMotion({
          ...uniforms, source: runtime.sourceTexture, previousSource: runtime.previousSourceTexture, blockCount,
        });
        const datamoshProps: DatamoshProps = {
          ...props, source: runtime.sourceTexture, motion: runtime.datamoshMotionTexture, blockCount,
        };
        if (nextIndex === 0) { runtime.drawDatamoshA(datamoshProps); output = runtime.texture; }
        else { runtime.drawDatamoshB(datamoshProps); output = runtime.simulationTexture; }
      } else if (request.shader === 'particle-life') {
        if (nextIndex === 0) { runtime.drawLifeA(props); output = runtime.texture; }
        else { runtime.drawLifeB(props); output = runtime.simulationTexture; }
      } else {
        if (nextIndex === 0) { runtime.drawTunnelA(props); output = runtime.texture; }
        else { runtime.drawTunnelB(props); output = runtime.simulationTexture; }
      }
      runtime.marbleIndex = nextIndex; runtime.activeShader = request.shader;
      runtime.activeSeed = request.seed; runtime.resetMarble = false;
      if (isDatamosh) runtime.previousSourceTexture.subimage(runtime.sourceCanvas, 0, 0);
    }
    drawPalette(runtime, output, request.palette, getGpuPaletteMode(request.shader));
    ctx.save(); ctx.imageSmoothingEnabled = true;
    ctx.drawImage(runtime.canvas, request.x, request.y, request.width, request.height);
    ctx.restore();
    return true;
  } catch {
    runtime.resetMarble = true;
    return false;
  }
}
