import type { OrchestrationAssignment } from '../../composer/orchestration/selection';
import { defaultChannelProcessing, type ChannelProcessingSpec } from './channel';

export type MixBusId = 'drums' | 'low-end' | 'harmonic' | 'texture';

export interface MixBusSpec {
  id: MixBusId;
  gainDb: number;
  highPassHz: number;
  saturation: number;
  monoBelowHz: number;
  reverbSend: number;
}

export interface AutoMixPlan {
  genreId: string;
  buses: Record<MixBusId, MixBusSpec>;
  channels: Record<string, ChannelProcessingSpec>;
}

/**
 * Generates an initial balanced 4-bus mix architecture (drums, low-end,
 * harmonic, texture) respecting role separation and mono-locked low end.
 * User adjustments always override this generated starting point.
 */
export function computeAutoMixPlan(assignment: OrchestrationAssignment): AutoMixPlan {
  const reverbScale = assignment.profile.reverbSendScale;
  const buses: Record<MixBusId, MixBusSpec> = {
    drums: { id: 'drums', gainDb: -1.0, highPassHz: 26, saturation: 0.12, monoBelowHz: 110, reverbSend: 0.08 * reverbScale },
    'low-end': { id: 'low-end', gainDb: -1.5, highPassHz: 26, saturation: 0.1, monoBelowHz: 140, reverbSend: 0 },
    harmonic: { id: 'harmonic', gainDb: -2.0, highPassHz: 180, saturation: 0.06, monoBelowHz: 0, reverbSend: 0.24 * reverbScale },
    texture: { id: 'texture', gainDb: -4.0, highPassHz: 240, saturation: 0.04, monoBelowHz: 0, reverbSend: 0.36 * reverbScale },
  };

  const channels: Record<string, ChannelProcessingSpec> = {};
  for (const item of assignment.roles) {
    const strip = defaultChannelProcessing(item.role.partId);
    strip.pan = item.pan;
    strip.reverbSend = Number((strip.reverbSend * reverbScale).toFixed(3));
    if (item.bus === 'low-end' || item.role.partId === 'kick') {
      strip.stereoMonoLock = true;
      strip.pan = 0;
    }
    channels[item.role.partId] = strip;
  }

  return { genreId: assignment.genreId, buses, channels };
}
