import { ChannelId } from '../types';
import { triggerBass } from './bass';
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
  const kit = vc.patch.kit ?? 'synth';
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
