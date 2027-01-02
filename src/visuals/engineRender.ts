import { AudioFrameData, StudioPatch, TrackBeatState } from '../types';
import {
  drawBarcodeMatrix, drawBytebeatBlocks, drawHexMatrixGutter, drawWaveformHorizon,
} from './barcode';
import {
  drawCornerTicks, drawFrameOverlay, drawHelixField, drawSideMeters, drawSpectrogramWaterfall, drawStepRail,
} from './modes';
import { renderExtendedStyle } from './styles';
import { renderSharedGpuLayer } from './gl/sharedGpuLayer';
import type { BeatInfo } from './styles/types';
import {
  BarcodeSlice, DustParticle, ExclusionBlock, FractureRay, XYHistoryFrame, makePalette,
} from './types';
import { drawCalibrationGrid, drawParticles, drawPhaseBar, drawVectorscope } from './vectorscope';
import { detectDrumHits } from './engineTypes';
import type { DrumHits, VisualRenderOptions } from './engineTypes';
import { advanceAudioMotion } from './audioMotion';
import { applyAudioControlRoutes } from './audioControlRouting';
import type { AudioMotionState } from './audioMotion';
import { getCompositionFrame, getCompositionProfile } from './compositionProfiles';

export interface VisualEngineRenderState {
  slices: BarcodeSlice[];
  noiseLut: Float32Array;
  exclusionBlocks: ExclusionBlock[];
  particles: DustParticle[];
  rays: FractureRay[];
  caCanvas: HTMLCanvasElement;
  caCols: number;
  specCanvas: HTMLCanvasElement;
  specCols: number;
  specBins: number;
  centroidHistory: Float32Array;
  centroidPtr: number;
  peakHoldBins: Float32Array;
  specHistoryCols: number;
  specHistoryBins: number;
  specHistory: Float32Array;
  specHistoryPtr: number;
  slitCanvas: HTMLCanvasElement;
  lifeCols: number;
  lifeRows: number;
  lifeGrid: Uint8Array;
  lifeNext: Uint8Array;
  lifeTick: number;
  tickAcc: number;
  xyTrail: XYHistoryFrame[];
  xyTrailHead: number;
  xyTrailCount: number;
  seedOffset: number;
  beatSeedShift: number;
  phase: number;
  lastStep: number;
  prevSubEnergy: number;
  energyFlux: number;
  horizontalShake: number;
  strobeGate: number;
  lastInverted: boolean;
  lastRenderTimeMs: number;
  styleMemory: unknown;
  memoryMode: string;
  synthBeats: number;
  stepAtMs: number;
  lastBeatIndex: number;
  lastBeatInfo: BeatInfo | null;
  prevHits: [number, number, number];
  audioMotion: AudioMotionState;
  syncSeed(seed: string, rule: number): void;
  syncOffscreenBuffers(rawScale: number): void;
  redrawFullAutomataBitmap(inverted: boolean): void;
  pushSpectrogramColumn(frame: AudioFrameData, inverted: boolean, beatMark: boolean): void;
  pushXYFrame(frame: AudioFrameData, maxTrail: number): void;
  handleStepEvent(step: number, frame: AudioFrameData, patch: StudioPatch, isPlaying: boolean, reducedMotion: boolean): void;
}

export function renderVisualFrame(
  state: VisualEngineRenderState,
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
    state.syncSeed(patch.seed, patch.visual.automataRule);
    const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    const rawScale = t ? Math.max(Math.hypot(t.a, t.b), Math.hypot(t.c, t.d)) : 1;
    state.syncOffscreenBuffers(rawScale);
    const { mode, inverted, exclusionFlash } = patch.visual;

    if (inverted !== state.lastInverted) {
      state.lastInverted = inverted;
      state.redrawFullAutomataBitmap(inverted);
    }

    const pal = makePalette(inverted);
    const compositionProfile = getCompositionProfile(patch.exportConfig.aspectRatio);
    const compositionFrame = getCompositionFrame(compositionProfile, width, height);
    const isPortrait = compositionProfile.layout === 'portrait';
    const s = Math.min(width, height) / 1080;

    const freezeTime = Boolean(options?.freezeTime);
    let dtScale = 0;
    if (!freezeTime) {
      const nowMs = options?.nowMs ?? performance.now();
      const rawDt = state.lastRenderTimeMs > 0 ? nowMs - state.lastRenderTimeMs : 1000 / 60;
      state.lastRenderTimeMs = nowMs;
      dtScale = Math.max(0.2, Math.min(8.0, rawDt / (1000 / 60)));
      advanceAudioMotion(state.audioMotion, frame, dtScale);

      const subDelta = Math.max(0, frame.subEnergy - state.prevSubEnergy);
      state.prevSubEnergy = frame.subEnergy;
      state.energyFlux = Math.min(1, Math.max(
        state.energyFlux * Math.pow(0.82, dtScale),
        subDelta * 4.6 + frame.clickPulse * 0.55 + frame.bytePulse * 0.65 + frame.noisePulse * 0.5,
        state.audioMotion.flux * 0.9 + state.audioMotion.movement * 0.32
      ));
      state.horizontalShake = Math.max(state.horizontalShake * Math.pow(0.72, dtScale), (frame.subPulse * 0.55 + frame.bytePulse * 0.85) * (isPlaying && !reducedMotion ? 1 : 0));
      state.strobeGate *= Math.pow(0.65, dtScale);
      const audioDrive = frame.rmsLevel * 0.022 + frame.subEnergy * 0.035 + frame.midEnergy * 0.025
        + frame.highEnergy * 0.02 + frame.subPulse * 0.045 + frame.clickPulse * 0.025
        + frame.tonePulse * 0.02 + frame.bytePulse * 0.03 + frame.noisePulse * 0.02
        + state.audioMotion.energy * 0.006 + state.audioMotion.movement * 0.008 + state.audioMotion.flux * 0.01;
      state.phase += (reducedMotion ? 0.003 : 0.003 + audioDrive) * dtScale;
    }

    // Collect ordered step transitions with optional per-step frame snapshots
    const queuedStepEvents: Array<{ step: number; timeMs?: number; frame: AudioFrameData }> = [];
    if (!freezeTime) {
      if (options?.pendingStepEvents && options.pendingStepEvents.length > 0) {
        let prevStep = state.lastStep;
        for (let i = 0; i < options.pendingStepEvents.length; i++) {
          const ev = options.pendingStepEvents[i];
          if (ev.step >= 0 && ev.step !== prevStep) {
            queuedStepEvents.push({ step: ev.step, timeMs: ev.timeMs, frame: ev.frame ?? frame });
            prevStep = ev.step;
          }
        }
        if (currentStep >= 0 && currentStep !== prevStep) {
          queuedStepEvents.push({ step: currentStep, frame });
        }
      } else if (options?.pendingSteps && options.pendingSteps.length > 0) {
        let prevStep = state.lastStep;
        for (let i = 0; i < options.pendingSteps.length; i++) {
          const st = options.pendingSteps[i];
          if (st >= 0 && st !== prevStep) {
            queuedStepEvents.push({ step: st, frame });
            prevStep = st;
          }
        }
        if (currentStep >= 0 && currentStep !== prevStep) {
          queuedStepEvents.push({ step: currentStep, frame });
        }
      } else if (currentStep !== state.lastStep && currentStep >= 0) {
        queuedStepEvents.push({ step: currentStep, frame });
      }
    }
    const isNewStep = queuedStepEvents.length > 0;
    const anyBeatStep = queuedStepEvents.some((ev) => ev.step % 4 === 0);
    if (!reducedMotion && !freezeTime) {
      state.tickAcc = Math.min(state.tickAcc + dtScale, Math.max(8, Math.ceil(dtScale) + 2));
      let firstTick = true;
      while (state.tickAcc >= 1) {
        state.tickAcc -= 1;
        const base = state.specHistoryPtr * state.specHistoryBins;
        for (let b = 0; b < state.specHistoryBins; b++) {
          state.specHistory[base + b] = frame.spectrum[Math.min(255, Math.floor((b / state.specHistoryBins) * 210))] / 255;
        }
        state.specHistoryPtr = (state.specHistoryPtr + 1) % state.specHistoryCols;
        if (mode === 'conway_matrix' && ++state.lifeTick % 3 === 0) {
          const lc = state.lifeCols;
          const lr = state.lifeRows;
          for (let r = 0; r < lr; r++) {
            for (let c = 0; c < lc; c++) {
              let n = 0;
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  if (dr || dc) n += state.lifeGrid[((r + dr + lr) % lr) * lc + ((c + dc + lc) % lc)];
                }
              }
              const idx = r * lc + c;
              const alive = state.lifeGrid[idx];
              state.lifeNext[idx] = alive ? (n === 2 || n === 3 ? 1 : 0) : n === 3 ? 1 : 0;
            }
          }
          const tmp = state.lifeGrid;
          state.lifeGrid = state.lifeNext;
          state.lifeNext = tmp;
        }
        if (mode === 'spectrogram' || mode === 'composite') {
          state.pushSpectrogramColumn(frame, inverted, firstTick && anyBeatStep);
        }
        firstTick = false;
      }
    }
    if (!reducedMotion && !freezeTime && (mode === 'vector' || mode === 'composite' || mode === 'automata')) {
      state.pushXYFrame(frame, Math.max(2, Math.round(2 + patch.visual.persistence * 4)));
    }
    for (let i = 0; i < queuedStepEvents.length; i++) {
      const ev = queuedStepEvents[i];
      const ef = ev.frame;
      state.lastStep = ev.step;
      if (isPlaying && !reducedMotion && (ef.subPulse > 0.62 || ef.bytePulse > 0.55 || ev.step % 4 === 0)) {
        state.beatSeedShift = (state.beatSeedShift + 1.618 + ef.subPulse * 3.1) % 997;
      }
      state.handleStepEvent(ev.step, ef, patch, isPlaying, reducedMotion);
    }

    if (mode !== state.memoryMode) {
      state.memoryMode = mode;
      state.styleMemory = undefined;
    }
    let routedVisual = patch.visual;
    if (mode === 'composite' && patch.visual.audioControlRoutes?.length) {
      const existing = state.styleMemory as { kind?: string; values?: Record<string, number> } | undefined;
      const routeMemory = existing?.kind === 'audio-control-routes' && existing.values
        ? existing as { kind: string; values: Record<string, number> }
        : { kind: 'audio-control-routes', values: {} as Record<string, number> };
      state.styleMemory = routeMemory;
      routedVisual = applyAudioControlRoutes(patch.visual, frame, dtScale, routeMemory.values);
    } else if (mode === 'composite') {
      state.styleMemory = undefined;
    }
    const { barcodeDensity, vectorScale, persistence, complexity, glow } = routedVisual;
    const now = options?.nowMs ?? performance.now();
    if (isNewStep) {
      const lastEv = queuedStepEvents[queuedStepEvents.length - 1];
      state.stepAtMs = lastEv.timeMs ?? now;
      for (let i = 0; i < queuedStepEvents.length; i++) {
        if (queuedStepEvents[i].step % 4 === 0) state.synthBeats++;
      }
    }
    const tr = options?.track;
    const stepFrac = isPlaying ? Math.min(1, (now - state.stepAtMs) / (15000 / patch.bpm)) : 0;
    const beatIndex = tr ? tr.beatIndex : Math.max(0, state.synthBeats - 1);
    const live = isPlaying && !freezeTime && !reducedMotion;
    const newBeat = live && beatIndex !== state.lastBeatIndex;
    if (!freezeTime) state.lastBeatIndex = beatIndex;
    let kick = false;
    let snare = false;
    let hat = false;
    if (options?.hits) {
      kick = live && options.hits.kick;
      snare = live && options.hits.snare;
      hat = live && options.hits.hat;
    } else {
      const detected = detectDrumHits(frame, state.prevHits);
      kick = live && detected.hits.kick;
      snare = live && detected.hits.snare;
      hat = live && detected.hits.hat;
      if (!freezeTime) state.prevHits = detected.nextPrev;
    }
    const beat: BeatInfo = {
      phase: tr ? tr.beatPhase : (Math.max(0, currentStep % 4) + stepFrac) / 4,
      beatInBar: tr ? Math.max(0, tr.beatInBar - 1) : beatIndex % 4,
      beatsPerBar: tr ? Math.max(1, tr.beatsPerBar) : 4,
      bar: tr ? Math.max(0, tr.barNumber - 1) : Math.floor(beatIndex / 4),
      isDrop: tr?.isDropActive ?? false,
      build: tr?.build ?? 0,
      newBeat,
      newBar: newBeat && (tr ? tr.isDownbeat : beatIndex % 4 === 0),
      kick,
      snare,
      hat,
    };
    state.lastBeatInfo = beat;
    const memory = <T,>(init: () => T): T => (state.styleMemory ??= init()) as T;

    // Solid background clear — strictly #000000 or #FFFFFF (zero grey persistence haze)
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const mx = compositionFrame.x;
    const my = compositionFrame.y;
    const w = compositionFrame.width;
    const h = compositionFrame.height;

    if (mode === 'barcode') {
      drawBarcodeMatrix({ ctx, mx, my, w, h, frame, patch, slices: state.slices, noiseLut: state.noiseLut, phase: state.phase, horizontalShake: state.horizontalShake, seedOffset: state.seedOffset, pal, density: barcodeDensity, s, complexity, fullBleedMode: true, currentStep });
      drawWaveformHorizon(ctx, mx, my + h * 0.5, w, h * (0.14 + frame.subPulse * 0.14), frame, pal.fgHigh, pal.accent, s);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(state.caCanvas, mx, my + h - Math.round(42 * s), w, Math.round(42 * s));
      ctx.imageSmoothingEnabled = true;
      drawHexMatrixGutter(ctx, mx, my, w, h, frame, currentStep, state.phase, state.energyFlux, state.seedOffset, pal, s, complexity);
    } else if (mode === 'vector') {
      drawCalibrationGrid(ctx, mx, my, w, h, frame, pal, s);
      drawParticles(ctx, state.particles, mx, my, w, h, pal, s, reducedMotion, dtScale);
      drawVectorscope(ctx, compositionFrame.focalX, compositionFrame.focalY, Math.min(w, h) * (isPortrait ? 0.35 : 0.37) * vectorScale, frame, state.phase, state.rays, state.xyTrail, state.xyTrailCount, state.xyTrailHead, pal, s, glow, complexity, dtScale);
      drawPhaseBar(ctx, mx, height - my - Math.round(22 * s), w, frame, pal, s);
      drawSideMeters(ctx, mx, my, w, h, frame, pal, s);
    } else if (mode === 'helix') {
      drawCalibrationGrid(ctx, mx, my, w, h, frame, pal, s);
      drawHelixField(ctx, mx, my, w, h, frame, patch, currentStep, state.phase, pal, s, complexity, glow);
    } else if (mode === 'automata') {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(state.caCanvas, mx, my, w, h);
      ctx.imageSmoothingEnabled = true;
      if (frame.bytePulse > 0.45) drawBytebeatBlocks(ctx, mx, my, w, h, frame, state.phase, state.energyFlux, state.seedOffset, pal, complexity);
      drawHexMatrixGutter(ctx, mx, my, w, h, frame, currentStep, state.phase, state.energyFlux, state.seedOffset, pal, s, complexity * 0.8);
      drawVectorscope(ctx, compositionFrame.focalX, compositionFrame.focalY, Math.min(w, h) * (0.21 + frame.subPulse * 0.04) * vectorScale, frame, state.phase, state.rays, state.xyTrail, state.xyTrailCount, state.xyTrailHead, pal, s, glow * 0.65, complexity * 0.7, dtScale);
    } else if (mode === 'spectrogram') {
      drawSpectrogramWaterfall(ctx, state.specCanvas, state.specCols, state.specBins, state.centroidHistory, state.centroidPtr, state.peakHoldBins, mx, my, w, h, frame, pal, s, complexity);
    } else if (mode !== 'composite' && renderExtendedStyle(mode, { beat, memory, ctx, mx, my, w, h, frame, patch, currentStep, phase: state.phase + state.audioMotion.phase * 0.7, energyFlux: state.energyFlux, seedOffset: state.seedOffset + state.beatSeedShift, pal, s, complexity, density: barcodeDensity, vectorScale, glow, isPlaying, reducedMotion, motion: state.audioMotion, choreography: tr?.choreography, composition: { profile: compositionProfile, frame: compositionFrame }, gpu: (request) => renderSharedGpuLayer(ctx, request), specHistory: state.specHistory, specHistoryCols: state.specHistoryCols, specHistoryBins: state.specHistoryBins, specHistoryPtr: state.specHistoryPtr, slitCanvas: state.slitCanvas, lifeGrid: state.lifeGrid, lifeCols: state.lifeCols, lifeRows: state.lifeRows, dtScale })) {
      // Extended style rendered cleanly
    } else {
      drawBarcodeMatrix({ ctx, mx, my, w, h, frame, patch, slices: state.slices, noiseLut: state.noiseLut, phase: state.phase, horizontalShake: state.horizontalShake, seedOffset: state.seedOffset, pal, density: barcodeDensity * 0.9, s, complexity, fullBleedMode: false, currentStep });
      if (complexity > 0.25) {
        const ribH = Math.max(14, Math.round(28 * s));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(state.caCanvas, mx, my + 1, w, ribH);
        ctx.drawImage(state.caCanvas, mx, my + h - ribH - 1, w, ribH);
        ctx.imageSmoothingEnabled = true;
      }
      // Crisp solid circular aperture (replaces slow 8.3M-pixel radial gradient & eliminates grey!)
      const cx = compositionFrame.focalX;
      const cy = compositionFrame.focalY;
      const apR = Math.min(w, h) * (0.4 + frame.subPulse * 0.03) * vectorScale;
      ctx.fillStyle = pal.bg;
      ctx.beginPath();
      ctx.arc(cx, cy, apR, 0, Math.PI * 2);
      ctx.fill();
      drawWaveformHorizon(ctx, mx, cy, w, h * (0.065 + frame.rmsLevel * 0.2), frame, pal.fg, pal.accent, s);
      drawParticles(ctx, state.particles, mx, my, w, h, pal, s, reducedMotion, dtScale);
      drawVectorscope(ctx, cx, cy, Math.min(w, h) * (isPortrait ? 0.31 : 0.32) * vectorScale, frame, state.phase, state.rays, state.xyTrail, state.xyTrailCount, state.xyTrailHead, pal, s, glow, complexity, dtScale);
      if (complexity > 0.38) {
        drawBytebeatBlocks(ctx, mx, my, w, h, frame, state.phase, state.energyFlux, state.seedOffset, pal, complexity * 0.72);
        drawHexMatrixGutter(ctx, mx, my, w, h, frame, currentStep, state.phase, state.energyFlux, state.seedOffset, pal, s, complexity * 0.65);
      }
      if (!isPortrait) drawSideMeters(ctx, mx, my, w, h, frame, pal, s);
    }

    drawStepRail(ctx, mx, my, w, h, patch.stepCount, currentStep, frame, pal, s);
    ctx.strokeStyle = state.strobeGate > 0.3 ? pal.accent : pal.fg;
    ctx.lineWidth = Math.max(1, s);
    ctx.strokeRect(mx + 0.5, my + 0.5, w - 1, h - 1);
    drawCornerTicks(ctx, mx, my, w, h, state.strobeGate > 0.3 ? pal.accent : pal.fg, s, frame.subPulse);
    if (options?.showFrameOverlay) drawFrameOverlay(ctx, mx, my, w, h, frame, patch, pal, s, options.exportLabel);

    // Pure solid black/white/red flash blocks (zero GPU readback, zero cyan/grey artifacts!)
    if (state.exclusionBlocks.length > 0 && exclusionFlash && !reducedMotion) {
      for (let i = state.exclusionBlocks.length - 1; i >= 0; i--) {
        const b = state.exclusionBlocks[i];
        if (b.kind === 'frame') {
          ctx.strokeStyle = b.isRed ? pal.accent : pal.fgHigh;
          ctx.lineWidth = Math.max(4, Math.round(14 * s));
          ctx.strokeRect(0, 0, width, height);
        } else {
          ctx.fillStyle = b.isRed ? pal.accent : pal.fgHigh;
          ctx.fillRect(b.xFrac * width, b.yFrac * height, b.wFrac * width, b.hFrac * height);
        }
        b.life -= (b.kind === 'frame' ? 0.34 : b.kind === 'slash' ? 0.28 : 0.24) * dtScale;
        if (b.life <= 0) state.exclusionBlocks.splice(i, 1);
      }
    }
}
