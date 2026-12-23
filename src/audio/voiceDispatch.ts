import { ChannelId } from '../types';
import { channelInput, getFx } from './fxBus';
import { triggerBass } from './bass';
import { INSTRUMENTS, playInstrument, triggerAltKit } from './instruments';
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
