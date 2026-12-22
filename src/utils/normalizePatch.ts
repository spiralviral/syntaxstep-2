import {
  BUILTIN_PRESETS,
  DEFAULT_EXPORT_SETTINGS,
  clonePatch,
  createEmptySteps,
} from '../data/presets';
import { StudioPatch } from '../types';

export function normalizePatch(raw: Partial<StudioPatch> | null | undefined): StudioPatch {
  const base = clonePatch(BUILTIN_PRESETS[0]);
  if (!raw || !raw.patterns || !raw.synth || !raw.visual) return base;
  return {
    ...base,
    ...raw,
    seed: raw.seed || base.seed,
    patterns: {
      sub: raw.patterns.sub ?? base.patterns.sub,
      click: raw.patterns.click ?? base.patterns.click,
      tone: raw.patterns.tone ?? base.patterns.tone,
      noise: raw.patterns.noise ?? base.patterns.noise,
      grain: raw.patterns.grain ?? createEmptySteps(),
      byte: raw.patterns.byte ?? createEmptySteps(),
    },
    synth: {
      sub: { ...base.synth.sub, ...raw.synth.sub },
      click: { ...base.synth.click, ...raw.synth.click },
      tone: { ...base.synth.tone, ...raw.synth.tone },
      noise: { ...base.synth.noise, ...raw.synth.noise },
      grain: { ...base.synth.grain, ...raw.synth.grain },
      byte: { ...base.synth.byte, ...raw.synth.byte },
      drone: { ...base.synth.drone, ...raw.synth.drone },
      fx: { ...base.synth.fx, ...raw.synth.fx },
    },
    visual: { ...base.visual, ...raw.visual },
    exportConfig: { ...DEFAULT_EXPORT_SETTINGS, ...raw.exportConfig },
  };
}
