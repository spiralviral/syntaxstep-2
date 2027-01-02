import createREGL from 'regl';
import { VERTEX_SHADER } from './gpuCompositeShaders';
import {
  GPU_PARTICLE_CLEAR_FRAGMENT_SHADER,
  GPU_PARTICLE_FRAGMENT_SHADER,
  GPU_PARTICLE_UPDATE_FRAGMENT_SHADER,
  GPU_PARTICLE_VERTEX_SHADER,
} from './gpuParticleShaders';

const GRID_SIZE = 256;
export const GPU_PARTICLE_COUNT = GRID_SIZE * GRID_SIZE;

type ReglInstance = ReturnType<typeof createREGL>;
type ReglTexture = ReturnType<ReglInstance['texture']>;
type ReglFramebuffer = ReturnType<ReglInstance['framebuffer']>;
type ReglBuffer = ReturnType<ReglInstance['buffer']>;

interface UpdateProps {
  previous: ReglTexture;
  time: number;
  dtScale: number;
  seed: number;
  bass: number;
  mid: number;
  high: number;
  complexity: number;
  density: number;
  reset: number;
}
interface RenderProps {
  state: ReglTexture;
  time: number;
  resolution: [number, number];
  pointScale: number;
}
export interface GpuParticleAgentFrame extends Omit<UpdateProps, 'previous' | 'reset'> {
  resolution: [number, number];
  pointScale: number;
  forceReset: boolean;
}
export interface GpuParticleAgentRenderer {
  render(frame: GpuParticleAgentFrame): boolean;
}

type DrawUpdate = (props: UpdateProps) => void;
type DrawParticles = (props: RenderProps) => void;
type DrawClear = () => void;

export function createParticleUvLattice(dimension = GRID_SIZE): Float32Array {
  const size = Math.max(1, Math.min(512, Math.floor(Number.isFinite(dimension) ? dimension : GRID_SIZE)));
  const coordinates = new Float32Array(size * size * 2);
  let offset = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      coordinates[offset++] = (x + 0.5) / size;
      coordinates[offset++] = (y + 0.5) / size;
    }
  }
  return coordinates;
}

/** Create a float-texture state simulation and a point-sprite renderer on the shared regl context. */
export function createGpuParticleAgentRenderer(
  regl: ReglInstance,
  quad: ReglBuffer,
  output: ReglFramebuffer,
): GpuParticleAgentRenderer | null {
  const gl = (regl as unknown as { _gl: WebGLRenderingContext })._gl;
  const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const floatTexture = isWebGL2 || Boolean(gl.getExtension('OES_texture_float'));
  const floatColorBuffer = isWebGL2
    ? Boolean(gl.getExtension('EXT_color_buffer_float'))
    : Boolean(gl.getExtension('WEBGL_color_buffer_float'));
  if (!floatTexture || !floatColorBuffer || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 1) return null;

  try {
  const textureOptions = {
    width: GRID_SIZE, height: GRID_SIZE, format: 'rgba', type: 'float',
    min: 'nearest', mag: 'nearest', wrap: 'clamp',
  };
  const stateTextureA = regl.texture(textureOptions as never);
  const stateTextureB = regl.texture(textureOptions as never);
  const stateTargetA = regl.framebuffer({ color: stateTextureA, depth: false, stencil: false } as never);
  const stateTargetB = regl.framebuffer({ color: stateTextureB, depth: false, stencil: false } as never);
  const particleUvBuffer = regl.buffer(createParticleUvLattice());
  const updateUniforms = {
    uPrevious: (_context: unknown, props: UpdateProps) => props.previous,
    uResolution: [GRID_SIZE, GRID_SIZE],
    uTime: (_context: unknown, props: UpdateProps) => props.time,
    uDtScale: (_context: unknown, props: UpdateProps) => props.dtScale,
    uSeed: (_context: unknown, props: UpdateProps) => props.seed,
    uBass: (_context: unknown, props: UpdateProps) => props.bass,
    uMid: (_context: unknown, props: UpdateProps) => props.mid,
    uHigh: (_context: unknown, props: UpdateProps) => props.high,
    uComplexity: (_context: unknown, props: UpdateProps) => props.complexity,
    uDensity: (_context: unknown, props: UpdateProps) => props.density,
    uReset: (_context: unknown, props: UpdateProps) => props.reset,
  };
  const updateConfig = {
    vert: VERTEX_SHADER, frag: GPU_PARTICLE_UPDATE_FRAGMENT_SHADER,
    attributes: { aPosition: quad }, uniforms: updateUniforms,
    primitive: 'triangle strip', count: 4,
  };
  const drawUpdateA = regl({ ...updateConfig, framebuffer: stateTargetA } as never) as unknown as DrawUpdate;
  const drawUpdateB = regl({ ...updateConfig, framebuffer: stateTargetB } as never) as unknown as DrawUpdate;
  const drawClear = regl({
    vert: VERTEX_SHADER, frag: GPU_PARTICLE_CLEAR_FRAGMENT_SHADER,
    attributes: { aPosition: quad }, framebuffer: output,
    primitive: 'triangle strip', count: 4,
  } as never) as unknown as DrawClear;
  const drawParticles = regl({
    vert: GPU_PARTICLE_VERTEX_SHADER, frag: GPU_PARTICLE_FRAGMENT_SHADER,
    attributes: { aParticleUv: { buffer: particleUvBuffer, size: 2 } },
    uniforms: {
      uState: (_context: unknown, props: RenderProps) => props.state,
      uTime: (_context: unknown, props: RenderProps) => props.time,
      uResolution: (_context: unknown, props: RenderProps) => props.resolution,
      uPointScale: (_context: unknown, props: RenderProps) => props.pointScale,
    },
    framebuffer: output, primitive: 'points', count: GPU_PARTICLE_COUNT,
    blend: { enable: true, func: { src: 'one', dst: 'one' }, equation: 'add' },
    depth: { enable: false },
  } as never) as unknown as DrawParticles;

  let currentIndex: 0 | 1 = 0;
  let initialized = false;
  let activeSeed = Number.NaN;
  return {
    render(frame): boolean {
      const reset = frame.forceReset || !initialized || frame.seed !== activeSeed;
      const nextIndex: 0 | 1 = reset ? 1 : currentIndex === 0 ? 1 : 0;
      const previous = currentIndex === 0 ? stateTextureA : stateTextureB;
      const update = nextIndex === 0 ? drawUpdateA : drawUpdateB;
      update({
        previous, time: frame.time, dtScale: Math.max(0, Math.min(8, frame.dtScale)),
        seed: frame.seed, bass: frame.bass, mid: frame.mid, high: frame.high,
        complexity: frame.complexity, density: frame.density, reset: reset ? 1 : 0,
      });
      const state = nextIndex === 0 ? stateTextureA : stateTextureB;
      drawClear();
      drawParticles({
        state, time: frame.time, resolution: frame.resolution,
        pointScale: Math.max(0.55, Math.min(2.4, frame.pointScale)),
      });
      currentIndex = nextIndex;
      activeSeed = frame.seed;
      initialized = true;
      return true;
    },
  };
  } catch {
    return null;
  }
}
