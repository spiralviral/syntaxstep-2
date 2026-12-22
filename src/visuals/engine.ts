import { AudioFrameData, StudioPatch } from '../types';
import { SeededRNG, evolveCellularRow, seedCellularRow } from '../utils/prng';
import { buildNoiseLut, generateBarcodeSlices } from './noise';
import type { BeatInfo } from './styles/types';
import {
  BarcodeSlice,
  DustParticle,
  ExclusionBlock,
  FractureRay,
  XYHistoryFrame,
} from './types';

import { renderVisualFrame } from './engineRender';
import type { DrumHits, VisualRenderOptions } from './engineTypes';
export type { DrumHits, VisualRenderOptions } from './engineTypes';

const XY_MAX_TRAIL = 6;
const XY_STRIDE = 6;
const XY_SAMPLE_LEN = Math.floor(1024 / XY_STRIDE);

export const HIT_LEVEL_THRESHOLD = 0.3;
export const HIT_DELTA_THRESHOLD = 0.12;

export function detectDrumHits(
  frame: Pick<AudioFrameData, 'subPulse' | 'clickPulse' | 'grainPulse'>,
  prev: [number, number, number]
): { hits: DrumHits; nextPrev: [number, number, number] } {
  const levels: [number, number, number] = [frame.subPulse, frame.clickPulse, frame.grainPulse];
  return {
    hits: {
      kick: levels[0] > HIT_LEVEL_THRESHOLD && levels[0] - prev[0] > HIT_DELTA_THRESHOLD,
      snare: levels[1] > HIT_LEVEL_THRESHOLD && levels[1] - prev[1] > HIT_DELTA_THRESHOLD,
      hat: levels[2] > HIT_LEVEL_THRESHOLD && levels[2] - prev[2] > HIT_DELTA_THRESHOLD,
    },
    nextPrev: levels,
  };
}

export class SyntaxstepVisualEngine {
  private slices: BarcodeSlice[] = [];
  private noiseLut: Float32Array = new Float32Array(0);
  private exclusionBlocks: ExclusionBlock[] = [];
  private particles: DustParticle[] = [];
  private rays: FractureRay[] = [];
  private caHistory: Uint8Array[] = [];
  private caCols = 128;
  private caRule = 110;
  private caCanvas: HTMLCanvasElement;
  private caCtx: CanvasRenderingContext2D | null;
  private specCanvas: HTMLCanvasElement;
  private specCtx: CanvasRenderingContext2D | null;
  private specCols = 180;
  private specBins = 80;
  private centroidHistory = new Float32Array(180);
  private centroidPtr = 0;
  private peakHoldBins = new Float32Array(80);
  private specHistoryCols = 96;
  private specHistoryBins = 48;
  private specHistory = new Float32Array(96 * 48);
  private specHistoryPtr = 0;
  private bufferScale = 1;
  private slitCanvas: HTMLCanvasElement;
  private slitCtx: CanvasRenderingContext2D | null;
  private lifeCols = 64;
  private lifeRows = 36;
  private lifeGrid = new Uint8Array(64 * 36);
  private lifeNext = new Uint8Array(64 * 36);
  private lifeTick = 0;
  private tickAcc = 0;

  // Pre-allocated zero-GC ring buffer for XY vectorscope trails
  private xyTrail: XYHistoryFrame[];
  private xyTrailHead = 0;
  private xyTrailCount = 0;

  private seedOffset = 0;
  private beatSeedShift = 0;
  private lastSeed = '';
  private rng = new SeededRNG('init').fork('visual');
  private phase = 0;
  private lastStep = -1;
  private prevSubEnergy = 0;
  private energyFlux = 0;
  private horizontalShake = 0;
  private strobeGate = 0;
  private lastInverted = false;
  private lastRenderTimeMs = 0;

  constructor(initialSeed = 'MH-2005-D47A', rule = 110) {
    this.caCanvas = document.createElement('canvas');
    this.caCanvas.width = this.caCols;
    this.caCanvas.height = 84;
    this.caCtx = this.caCanvas.getContext('2d');
    if (this.caCtx) this.caCtx.imageSmoothingEnabled = false;

    this.specCanvas = document.createElement('canvas');
    this.specCanvas.width = this.specCols;
    this.specCanvas.height = this.specBins;
    this.specCtx = this.specCanvas.getContext('2d');
    if (this.specCtx) this.specCtx.imageSmoothingEnabled = false;

    this.slitCanvas = document.createElement('canvas');
    this.slitCanvas.width = 256;
    this.slitCanvas.height = 144;
    this.slitCtx = this.slitCanvas.getContext('2d');
    if (this.slitCtx) this.slitCtx.imageSmoothingEnabled = false;

    this.xyTrail = Array.from({ length: XY_MAX_TRAIL }, () => ({
      left: new Float32Array(XY_SAMPLE_LEN),
      right: new Float32Array(XY_SAMPLE_LEN),
    }));

    this.syncSeed(initialSeed, rule);
  }

  private styleMemory: unknown;
  private memoryMode = '';
  private synthBeats = 0;
  private stepAtMs = 0;
  private lastBeatIndex = -1;
  private lastBeatInfo: BeatInfo | null = null;
  private prevHits: [number, number, number] = [0, 0, 0];

  public getLastBeatInfo(): BeatInfo | null {
    return this.lastBeatInfo;
  }

  public getPhase(): number {
    return this.phase;
  }

  public syncSeed(seed: string, rule: number): void {
    if (seed === this.lastSeed && rule === this.caRule && this.slices.length > 0) return;
    this.lastSeed = seed;
    this.styleMemory = undefined;
    this.synthBeats = 0;
    this.lastBeatIndex = -1;
    this.prevHits = [0, 0, 0];
    this.caRule = rule;
    this.rng = new SeededRNG(seed).fork('visual');
    this.seedOffset = this.rng.range(0, 1000);
    this.exclusionBlocks = [];
    this.particles = [];
    this.rays = [];
    this.xyTrailHead = 0;
    this.xyTrailCount = 0;
    this.peakHoldBins.fill(0);
    this.centroidHistory.fill(0.3);
    this.noiseLut = buildNoiseLut(this.rng);
    this.slices = generateBarcodeSlices(this.rng);
    this.specHistory.fill(0);
    this.specHistoryPtr = 0;
    this.centroidPtr = 0;
    this.lifeTick = 0;
    this.tickAcc = 0;
    for (let i = 0; i < this.lifeGrid.length; i++) this.lifeGrid[i] = this.rng.chance(0.28) ? 1 : 0;
    this.resetAutomata();
    this.specCtx?.clearRect(0, 0, this.specCanvas.width, this.specCanvas.height);
    this.slitCtx?.clearRect(0, 0, this.slitCanvas.width, this.slitCanvas.height);
  }

  private syncOffscreenBuffers(rawScale: number): void {
    const nextScale = Math.max(1, Math.min(2, Math.ceil(rawScale - 1e-3)));
    if (nextScale === this.bufferScale) return;

    // Preserve spectrogram and slit-scan bitmaps across scale changes
    const specCopy = document.createElement('canvas');
    specCopy.width = this.specCanvas.width;
    specCopy.height = this.specCanvas.height;
    specCopy.getContext('2d')?.drawImage(this.specCanvas, 0, 0);

    const slitCopy = document.createElement('canvas');
    slitCopy.width = this.slitCanvas.width;
    slitCopy.height = this.slitCanvas.height;
    slitCopy.getContext('2d')?.drawImage(this.slitCanvas, 0, 0);

    this.bufferScale = nextScale;

    this.caCanvas.width = this.caCols * nextScale;
    this.caCanvas.height = 84 * nextScale;
    this.caCtx = this.caCanvas.getContext('2d');
    if (this.caCtx) this.caCtx.imageSmoothingEnabled = false;
    this.redrawFullAutomataBitmap(this.lastInverted);

    this.specCanvas.width = this.specCols * nextScale;
    this.specCanvas.height = this.specBins * nextScale;
    this.specCtx = this.specCanvas.getContext('2d');
    if (this.specCtx) {
      this.specCtx.imageSmoothingEnabled = false;
      this.specCtx.drawImage(specCopy, 0, 0, this.specCanvas.width, this.specCanvas.height);
    }

    this.slitCanvas.width = 256 * nextScale;
    this.slitCanvas.height = 144 * nextScale;
    this.slitCtx = this.slitCanvas.getContext('2d');
    if (this.slitCtx) {
      this.slitCtx.imageSmoothingEnabled = false;
      this.slitCtx.drawImage(slitCopy, 0, 0, this.slitCanvas.width, this.slitCanvas.height);
    }
  }

  public resetLoop(seed: string, rule: number): void {
    this.phase = 0;
    this.lastStep = -1;
    this.xyTrailHead = 0;
    this.xyTrailCount = 0;
    this.rays = [];
    this.lastSeed = '';
    this.prevSubEnergy = 0;
    this.energyFlux = 0;
    this.horizontalShake = 0;
    this.strobeGate = 0;
    this.lastRenderTimeMs = 0;
    this.tickAcc = 0;
    this.lifeTick = 0;
    this.specHistoryPtr = 0;
    this.centroidPtr = 0;
    this.syncSeed(seed, rule);
  }

  private resetAutomata(): void {
    const row0 = seedCellularRow(this.caCols, this.rng.fork('ca'), 0.24);
    this.caHistory = [row0];
    for (let r = 1; r < 84; r++) {
      this.caHistory.push(evolveCellularRow(this.caHistory[r - 1], this.caRule));
    }
    this.redrawFullAutomataBitmap(this.lastInverted);
  }

  private redrawFullAutomataBitmap(inverted: boolean): void {
    const c = this.caCtx;
    if (!c) return;
    const bs = this.bufferScale;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, this.caCanvas.width, this.caCanvas.height);
    c.fillStyle = inverted ? '#000000' : '#ffffff';
    for (let r = 0; r < this.caHistory.length; r++) {
      const row = this.caHistory[r];
      for (let x = 0; x < this.caCols; x++) {
        if (row[x]) c.fillRect(x * bs, r * bs, bs, bs);
      }
    }
  }

  private pushAutomataRowBitmap(row: Uint8Array, inverted: boolean, accentHot: boolean): void {
    const c = this.caCtx;
    if (!c) return;
    const bs = this.bufferScale;
    const cw = this.caCols * bs;
    const shiftH = 83 * bs;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.caCanvas, 0, bs, cw, shiftH, 0, 0, cw, shiftH);
    c.clearRect(0, shiftH, cw, bs);
    c.fillStyle = accentHot ? '#ff0000' : inverted ? '#000000' : '#ffffff';
    for (let x = 0; x < this.caCols; x++) {
      if (row[x]) c.fillRect(x * bs, shiftH, bs, bs);
    }
  }

  private pushSpectrogramColumn(frame: AudioFrameData, inverted: boolean, beatMark: boolean): void {
    const c = this.specCtx;
    if (!c) return;
    const bs = this.bufferScale;
    const sh = this.specBins * bs;
    const shiftW = (this.specCols - 1) * bs;
    c.imageSmoothingEnabled = false;
    c.drawImage(
      this.specCanvas,
      bs,
      0,
      shiftW,
      sh,
      0,
      0,
      shiftW,
      sh
    );
    c.clearRect(shiftW, 0, bs, sh);
    if (beatMark) {
      c.fillStyle = '#ff0000';
      c.fillRect(shiftW, 0, bs, 4 * bs);
      c.fillRect(shiftW, sh - 4 * bs, bs, 4 * bs);
    }
    for (let b = 0; b < this.specBins; b++) {
      const v = frame.spectrum[Math.min(255, Math.floor((b / this.specBins) * 210))] / 255;
      this.peakHoldBins[b] = Math.max(v, this.peakHoldBins[b] * 0.96);
      if (v < 0.14) continue;
      c.fillStyle = v > 0.64 ? '#ff0000' : inverted ? '#000000' : '#ffffff';
      c.fillRect(shiftW, (this.specBins - 1 - b) * bs, bs, bs);
    }
    this.centroidHistory[this.centroidPtr] = frame.spectralCentroid;
    this.centroidPtr = (this.centroidPtr + 1) % this.specCols;
  }

  private pushXYFrame(frame: AudioFrameData, maxTrail: number): void {
    const slot = this.xyTrail[this.xyTrailHead];
    const left = frame.leftTime;
    const right = frame.rightTime;
    const count = Math.min(slot.left.length, Math.floor(left.length / XY_STRIDE));
    for (let i = 0; i < count; i++) {
      const idx = i * XY_STRIDE;
      slot.left[i] = left[idx];
      slot.right[i] = right[idx];
    }
    this.xyTrailHead = (this.xyTrailHead + 1) % XY_MAX_TRAIL;
    this.xyTrailCount = Math.min(maxTrail, this.xyTrailCount + 1);
  }

  private handleStepEvent(
    step: number,
    frame: AudioFrameData,
    patch: StudioPatch,
    isPlaying: boolean,
    reducedMotion: boolean
  ): void {
    const { exclusionFlash, inverted, complexity } = patch.visual;
    const prevRow = this.caHistory[this.caHistory.length - 1] ?? new Uint8Array(this.caCols);
    const nextRow = evolveCellularRow(prevRow, this.caRule);

    if (isPlaying) {
      if (frame.subPulse > 0.45) {
        const mid = Math.floor(this.caCols / 2);
        const span = Math.round(2 + complexity * 6);
        for (let s = -span; s <= span; s += 2) {
          nextRow[(mid + s + this.caCols) % this.caCols] = 1;
        }
      }
      if (frame.clickPulse > 0.35 || frame.noisePulse > 0.35) {
        const bursts = Math.round(2 + complexity * 7);
        for (let b = 0; b < bursts; b++) nextRow[Math.floor(this.rng.next() * this.caCols)] ^= 1;
      }
      if (frame.bytePulse > 0.35) {
        const start = Math.floor(this.rng.next() * (this.caCols - 16));
        for (let k = start; k < start + 16; k++) nextRow[k] ^= 1;
      }
    }

    this.caHistory.push(nextRow);
    if (this.caHistory.length > 84) this.caHistory.shift();
    this.pushAutomataRowBitmap(nextRow, inverted, frame.bytePulse > 0.45 || frame.clickPulse > 0.65);

    if (isPlaying && !reducedMotion && (frame.clickPulse > 0.3 || frame.tonePulse > 0.4 || frame.bytePulse > 0.4)) {
      const count = frame.bytePulse > 0.5 ? 5 : 2;
      for (let r = 0; r < count; r++) {
        this.rays.push({
          angle: (step / patch.stepCount) * Math.PI * 2 + this.rng.range(-0.18, 0.18),
          len: 0.25 + this.rng.next() * 0.55 + frame.highEnergy * 0.3,
          life: 1.0,
          accent: frame.bytePulse > 0.5 || (step % 8 === 0 && r === 0),
        });
      }
      if (this.rays.length > 24) this.rays.splice(0, this.rays.length - 24);
    }

    if (exclusionFlash && isPlaying && !reducedMotion) {
      const isHeavy = frame.bytePulse > 0.45 || frame.noisePulse > 0.52 || (step % 8 === 0 && frame.subPulse > 0.55);
      if (isHeavy || frame.clickPulse > 0.55 || step % 4 === 0) {
        const count = isHeavy ? Math.round(1 + complexity * 2) : 1;
        for (let k = 0; k < count; k++) {
          const roll = this.rng.next();
          const isRed = roll > 0.72 || frame.bytePulse > 0.6;
          const kind: ExclusionBlock['kind'] = roll < 0.16 && isHeavy ? 'frame' : roll < 0.58 ? 'slash' : 'block';
          if (kind === 'frame') {
            this.exclusionBlocks.push({ xFrac: 0, yFrac: 0, wFrac: 1, hFrac: 1, life: 0.5, kind, isRed });
            this.strobeGate = 1;
          } else if (kind === 'slash') {
            const vertical = this.rng.next() > 0.42;
            this.exclusionBlocks.push({
              xFrac: vertical ? this.rng.next() * 0.96 : 0,
              yFrac: vertical ? 0 : this.rng.next() * 0.94,
              wFrac: vertical ? 0.004 + this.rng.next() * 0.032 : 1,
              hFrac: vertical ? 1 : 0.005 + this.rng.next() * 0.038,
              life: 0.65,
              kind,
              isRed,
            });
          } else {
            this.exclusionBlocks.push({
              xFrac: this.rng.next() * 0.82,
              yFrac: this.rng.next() * 0.82,
              wFrac: 0.1 + this.rng.next() * 0.36,
              hFrac: 0.025 + this.rng.next() * 0.14,
              life: 0.6,
              kind,
              isRed,
            });
          }
        }
        if (this.exclusionBlocks.length > 8) this.exclusionBlocks.splice(0, this.exclusionBlocks.length - 8);
      }
    }

    if (isPlaying && !reducedMotion && (frame.grainPulse > 0.22 || frame.clickPulse > 0.35 || frame.subPulse > 0.55)) {
      const spawnCount = Math.round((2 + complexity * 6) * Math.max(0.4, frame.grainPulse + frame.clickPulse * 0.5));
      for (let p = 0; p < spawnCount; p++) {
        const ang = this.rng.next() * Math.PI * 2;
        const spd = 0.003 + this.rng.next() * 0.014;
        this.particles.push({
          x: 0.5 + Math.cos(ang) * (0.04 + frame.subPulse * 0.08),
          y: 0.5 + Math.sin(ang) * (0.04 + frame.subPulse * 0.08),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 1.5 + this.rng.next() * 4,
          life: 1.0,
          isRed: frame.subPulse > 0.65 || this.rng.chance(0.28),
        });
      }
      if (this.particles.length > 100) this.particles.splice(0, this.particles.length - 100);
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    frame: AudioFrameData,
    patch: StudioPatch,
    currentStep: number,
    isPlaying: boolean,
    reducedMotion: boolean,
    options?: VisualRenderOptions
  ): void {
    renderVisualFrame(
      this as unknown as VisualEngineRenderState,
      ctx,
      width,
      height,
      frame,
      patch,
      currentStep,
      isPlaying,
      reducedMotion,
      options
    );
  }
}
