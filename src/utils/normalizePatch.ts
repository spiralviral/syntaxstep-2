import {
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_EXTENDED_SYNTH,
  clonePatch,
  createEmptySteps,
} from '../data/constants';
import { StudioPatch } from '../types';
import { BUILTIN_PRESETS } from '../data/presets';

export function normalizePatch(raw: Partial<StudioPatch> | null | undefined): StudioPatch {
  const base = clonePatch(BUILTIN_PRESETS[0]);
  if (!raw || !raw.patterns || !raw.synth || !raw.visual) return base;
  return {
    ...base,
    ...raw,
    kit: raw.kit ?? base.kit ?? 'synth',
    seed: raw.seed || base.seed,
    patterns: {
      sub: raw.patterns.sub ?? base.patterns.sub,
      click: raw.patterns.click ?? base.patterns.click,
      tone: raw.patterns.tone ?? base.patterns.tone,
      noise: raw.patterns.noise ?? base.patterns.noise,
      grain: raw.patterns.grain ?? createEmptySteps(),
      byte: raw.patterns.byte ?? createEmptySteps(),
      perc: raw.patterns.perc ?? createEmptySteps(),
      lead: raw.patterns.lead ?? createEmptySteps(),
      arp: raw.patterns.arp ?? createEmptySteps(),
      sfx: raw.patterns.sfx ?? createEmptySteps(),
    },
    synth: {
      sub: { ...base.synth.sub, ...raw.synth.sub },
      click: { ...base.synth.click, ...raw.synth.click },
      tone: { ...base.synth.tone, ...raw.synth.tone },
      noise: { ...base.synth.noise, ...raw.synth.noise },
      grain: { ...base.synth.grain, ...raw.synth.grain },
      byte: { ...base.synth.byte, ...raw.synth.byte },
      perc: { ...DEFAULT_EXTENDED_SYNTH.perc, ...base.synth.perc, ...raw.synth.perc },
      lead: { ...DEFAULT_EXTENDED_SYNTH.lead, ...base.synth.lead, ...raw.synth.lead },
      arp: { ...DEFAULT_EXTENDED_SYNTH.arp, ...base.synth.arp, ...raw.synth.arp },
      sfx: { ...DEFAULT_EXTENDED_SYNTH.sfx, ...base.synth.sfx, ...raw.synth.sfx },
      drone: { ...base.synth.drone, ...raw.synth.drone },
      fx: { ...base.synth.fx, ...raw.synth.fx },
    },
    visual: { ...base.visual, ...raw.visual },
    exportConfig: { ...DEFAULT_EXPORT_SETTINGS, ...raw.exportConfig },
  };
}
