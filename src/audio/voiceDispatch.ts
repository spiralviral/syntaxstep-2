import { ChannelId } from '../types';
import { channelInput, getFx } from './fxBus';
import { triggerBass, triggerBassPitch } from './bass';
import { INSTRUMENTS, playInstrument, playInstrumentPitches, triggerAltKit } from './instruments';
import { triggerArpPitch, triggerLeadPitch } from './pitchedVoices';
import { midiToHz } from '../composer/pitch';
import { getSynthesisRecipe } from './synthesisRecipes';
import { triggerSynthesisRecipe } from './liveRecipeVoice';
import {
  ExtendedVoiceContext,
  triggerArp,
  triggerKitDrum,
  triggerLead,
  triggerPerc,
  triggerSfx,
} from './extendedVoices';
import {
  VoiceContext,
  triggerBytebeat,
  triggerClick,
  triggerGrain,
  triggerNoise,
  triggerSub,
  triggerTone,
} from './voices';

export function dispatchChannelVoice(
  vc: VoiceContext,
  evc: ExtendedVoiceContext,
  channel: ChannelId,
  time: number,
  velocity: number,
  ratioIndex = 0
): void {
  // Route this hit through its channel's effects chain
  const input = channelInput(vc.ctx, vc.dest, vc.patch, channel);
  vc = { ...vc, dest: input };
  evc = Object.assign(Object.create(evc), { dest: input }) as ExtendedVoiceContext;
  const kit = vc.patch.kit ?? 'synth';
  if (channel === 'perc' || channel === 'lead' || channel === 'arp' || channel === 'grain') {
    const lane = vc.patch.synth[channel];
    const recipe = lane.instrument ? getSynthesisRecipe(lane.instrument) : undefined;
    if (recipe) {
      const voice = vc.patch.synth;
      const hz = channel === 'perc' ? voice.perc.freqHz : channel === 'grain' ? voice.grain.baseFreqHz : voice[channel].baseFreqHz;
      const fx = getFx(vc.patch, channel);
      const ratio = vc.patch.intervalRatios[ratioIndex % vc.patch.intervalRatios.length] || 1;
      triggerSynthesisRecipe(evc, recipe, channel, hz * Math.pow(2, fx.tune / 12) * ratio,
        lane.level, time, velocity, Math.min(recipe.maxGateSec, recipe.envelope.decay * fx.decay));
      return;
    }
    const inst = lane.instrument ? INSTRUMENTS[lane.instrument] : undefined;
    if (inst) {
      const voice = vc.patch.synth;
      const hz = channel === 'perc' ? voice.perc.freqHz : channel === 'grain' ? voice.grain.baseFreqHz : voice[channel].baseFreqHz;
      const fx = getFx(vc.patch, channel);
      const shaped = { ...inst, a: (inst.a ?? 0.004) * fx.attack, d: inst.d * fx.decay };
      playInstrument(evc, shaped, channel, hz * 2 ** (fx.tune / 12), lane.level, time, velocity, ratioIndex);
      return;
    }
  }
  if ((kit === 'break' || kit === 'hard') && (channel === 'sub' || channel === 'click' || channel === 'tone' || channel === 'noise')) {
    triggerAltKit(evc, kit, channel, time, velocity, ratioIndex);
    return;
  }
  if (
    kit !== 'synth' &&
    (channel === 'sub' || channel === 'click' || channel === 'tone' || channel === 'noise')
  ) {
    triggerKitDrum(evc, kit, channel, time, velocity, ratioIndex);
    return;
  }

  const bass = channel === 'byte' ? vc.patch.synth.byte.bass : undefined;
  if (bass) {
    triggerBass(evc, bass, time, velocity, ratioIndex);
    return;
  }

  switch (channel) {
    case 'sub':
      triggerSub(vc, time, velocity, ratioIndex);
      break;
    case 'click':
      triggerClick(vc, time, velocity);
      break;
    case 'tone':
      triggerTone(vc, time, velocity, ratioIndex);
      break;
    case 'noise':
      triggerNoise(vc, time, velocity);
      break;
    case 'grain':
      triggerGrain(vc, time, velocity, ratioIndex);
      break;
    case 'byte':
      triggerBytebeat(vc, time, velocity);
      break;
    case 'perc':
      triggerPerc(evc, time, velocity, ratioIndex);
      break;
    case 'lead':
      triggerLead(evc, time, velocity, ratioIndex);
      break;
    case 'arp':
      triggerArp(evc, time, velocity, ratioIndex);
      break;
    case 'sfx':
      triggerSfx(evc, time, velocity);
      break;
  }
}

/**
 * Pitch-aware playback entrypoint for Phase 3 compositions. Accepts one or more
 * explicit MIDI pitches (preserving full chord voicings and note durations) and
 * routes through the existing per-channel effects bus without discarding legacy
 * ratio-based playback.
 */
export function dispatchPitchedEvent(
  vc: VoiceContext,
  evc: ExtendedVoiceContext,
  channel: ChannelId,
  time: number,
  velocity: number,
  pitchesMidi: number[],
  durationSec: number,
  instrumentOverride?: string,
  cents = 0
): void {
  if (pitchesMidi.length === 0) return;
  const input = channelInput(vc.ctx, vc.dest, vc.patch, channel);
  const routedEvc = Object.assign(Object.create(evc), { dest: input }) as ExtendedVoiceContext;
  const freqsHz = pitchesMidi.map((midi) => midiToHz(midi, cents));

  if (channel === 'byte') {
    const spec = vc.patch.synth.byte.bass ?? {
      type: 'sub' as const,
      rootHz: freqsHz[0],
      gate: 2,
      slide: false,
      cutoff: 420,
    };
    triggerBassPitch(routedEvc, spec, time, velocity, freqsHz[0], durationSec);
    return;
  }

  if (channel === 'perc' || channel === 'lead' || channel === 'arp' || channel === 'grain') {
    const instKey = instrumentOverride ?? vc.patch.synth[channel].instrument;
    const recipe = instKey ? getSynthesisRecipe(instKey) : undefined;
    if (recipe) {
      const fx = getFx(vc.patch, channel);
      triggerSynthesisRecipe(routedEvc, recipe, channel, freqsHz, vc.patch.synth[channel].level,
        time, velocity, Math.min(recipe.maxGateSec, durationSec * fx.decay));
      return;
    }
    const inst = instKey ? INSTRUMENTS[instKey] : undefined;
    if (inst) {
      const fx = getFx(vc.patch, channel);
      const shaped = { ...inst, a: (inst.a ?? 0.004) * fx.attack, d: Math.max(0.05, durationSec * fx.decay) };
      playInstrumentPitches(
        routedEvc,
        shaped,
        channel,
        freqsHz,
        vc.patch.synth[channel].level,
        time,
        velocity,
        durationSec
      );
      return;
    }
  }

  if (channel === 'lead') {
    triggerLeadPitch(routedEvc, time, velocity, freqsHz[0], durationSec);
    return;
  }
  if (channel === 'arp') {
    triggerArpPitch(routedEvc, time, velocity, freqsHz[0], durationSec);
    return;
  }

  dispatchChannelVoice(vc, evc, channel, time, velocity, 0);
}

