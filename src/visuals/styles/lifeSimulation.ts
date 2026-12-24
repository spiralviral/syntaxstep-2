import type { StyleRenderCtx } from './types';
import { drawLifePixelFrame, type LifePixelSurface } from './lifeSimulationPixelScene';

export const LIFE_SIMULATION_DURATION_SEC = 55;

export const LIFE_SIMULATION_STAGES = [
  { start: 0, end: 6, title: 'CELLULAR ORIGINS', subtitle: 'MEMBRANE · CHROMOSOME · REPLICATION' },
  { start: 6, end: 12, title: 'MITOCHONDRIAL ENDOSYMBIOSIS', subtitle: 'ARCHAEAL-RELATED HOST + BACTERIAL PARTNER' },
  { start: 12, end: 18, title: 'MULTICELLULAR ORGANISATION', subtitle: 'ADHESION · POLARITY · CELL SPECIALISATION' },
  { start: 18, end: 24, title: 'THE CHORDATE BODY PLAN', subtitle: 'DORSAL NEURAL TUBE · NOTOCHORD · SOMITES' },
  { start: 24, end: 32, title: 'LOBE FIN TO TETRAPOD LIMB', subtitle: 'HUMERUS · RADIUS / ULNA · DISTAL DIGITS' },
  { start: 32, end: 40, title: 'THE AMNIOTE DIVERGENCE', subtitle: 'AMNION · CHORION · SYNAPSID / SAUROPSID' },
  { start: 40, end: 48, title: 'MAMMAL / PRIMATE / HOMININ', subtitle: 'JAW · GRASPING HAND · BIPEDAL PELVIS' },
  { start: 48, end: 55, title: 'HOMO SAPIENS', subtitle: 'A RECENT TIP IN A BRANCHING HISTORY' },
] as const;

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

export function getLifeSimulationStage(timeSec: number) {
  const t = Number.isFinite(timeSec) ? clamp(timeSec, 0, LIFE_SIMULATION_DURATION_SEC) : 0;
  const found = LIFE_SIMULATION_STAGES.findIndex((item) => t < item.end);
  const index = found < 0 ? LIFE_SIMULATION_STAGES.length - 1 : found;
  const stage = LIFE_SIMULATION_STAGES[index];
  return {
    index,
    start: stage.start,
    end: stage.end,
    progress: clamp((t - stage.start) / (stage.end - stage.start)),
    title: stage.title,
    subtitle: stage.subtitle,
  };
}

export function getLifeSimulationCamera(timeSec: number) {
  const t = Number.isFinite(timeSec) ? clamp(timeSec, 0, LIFE_SIMULATION_DURATION_SEC) : 0;
  const stage = getLifeSimulationStage(t);
  const next = Math.min(stage.index + 1, LIFE_SIMULATION_STAGES.length - 1);
  const progress = stage.index === 7 ? smooth((t - 48) / 7) : stage.progress;
  const x = mix(stage.index, next, progress);
  return {
    x: mix(x, 4.12, smooth((t - 43) / 12)),
    y: 0.5,
    scale: mix(1, 0.72, Math.pow(t / LIFE_SIMULATION_DURATION_SEC, 0.9)),
  };
}

interface LifeMemory {
  elapsedSec: number;
  surface: LifePixelSurface;
}

export function drawLifeSimulation(rc: StyleRenderCtx): void {
  const state = rc.memory<LifeMemory>(() => ({
    elapsedSec: 0,
    surface: { canvas: null, ctx: null, width: 0, height: 0 },
  }));
  if (rc.previewTimeSec !== undefined) {
    state.elapsedSec = clamp(rc.previewTimeSec, 0, LIFE_SIMULATION_DURATION_SEC);
  } else if (rc.isPlaying && rc.dtScale > 0) {
    state.elapsedSec = Math.min(LIFE_SIMULATION_DURATION_SEC, state.elapsedSec + rc.dtScale / 60);
  }
  const stage = getLifeSimulationStage(state.elapsedSec);
  const camera = getLifeSimulationCamera(state.elapsedSec);
  drawLifePixelFrame(rc, state.surface, state.elapsedSec, stage, camera.scale);
}
