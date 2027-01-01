import type { ChannelId } from '../types';
import type { ExtendedVoiceContext } from './extendedVoices';
import {
  getSynthesisRecipeDurationSamples, renderSynthesisRecipe, type SynthesisRecipe,
} from './synthesisRecipes';

/** Renders recipe voices through the exact PCM kernel used by offline export. */
export function triggerSynthesisRecipe(vc: ExtendedVoiceContext, recipe: SynthesisRecipe,
  channel: ChannelId, baseHz: number | number[], level: number, time: number, velocity: number,
  gateSec: number): void {
  const sampleRate = Math.max(8000, Math.round(vc.ctx.sampleRate));
  const frames = getSynthesisRecipeDurationSamples(recipe, gateSec, sampleRate);
  const buffer = vc.ctx.createBuffer(1, frames, sampleRate);
  const data = buffer.getChannelData(0);
  const pitches = Array.isArray(baseHz) ? baseHz : [baseHz];
  const noteScale = 1 / Math.sqrt(pitches.length);
  for (let note = 0; note < pitches.length; note++) {
    renderSynthesisRecipe(recipe, {
      sampleRate, gateSec, maxSamples: frames,
      baseHz: Math.max(20, Math.min(sampleRate * 0.22, pitches[note])),
      velocity, gain: level,
      rng: vc.rng.fork(recipe.id + ':' + Math.round(time * sampleRate) + ':' + note),
    }, (offset, sample) => { data[offset] += sample * noteScale; });
  }
  const source = vc.ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(vc.dest);
  source.start(time);
  vc.onPulse(channel, time, velocity);
}
