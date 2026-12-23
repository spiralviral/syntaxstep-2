export interface ParametricEqBand {
  frequencyHz: number;
  gainDb: number;
  q: number;
}

export interface ChannelProcessingSpec {
  channelId: string;
  gainDb: number;
  highPassHz: number;
  lowPassHz: number;
  eqLow?: ParametricEqBand;
  eqMid?: ParametricEqBand;
  eqHigh?: ParametricEqBand;
  drive: number;
  pan: number;
  delaySend: number;
  reverbSend: number;
  stereoMonoLock: boolean;
}

/** Creates a balanced default channel processing strip for a musical role. */
export function defaultChannelProcessing(partId: string): ChannelProcessingSpec {
  switch (partId) {
    case 'kick':
      return { channelId: partId, gainDb: 0, highPassHz: 26, lowPassHz: 14000, drive: 0.1, pan: 0, delaySend: 0, reverbSend: 0.02, stereoMonoLock: true };
    case 'bass':
      return { channelId: partId, gainDb: -1.5, highPassHz: 28, lowPassHz: 2400, drive: 0.15, pan: 0, delaySend: 0, reverbSend: 0, stereoMonoLock: true };
    case 'snare':
      return { channelId: partId, gainDb: -1.0, highPassHz: 130, lowPassHz: 16000, drive: 0.12, pan: 0, delaySend: 0.05, reverbSend: 0.14, stereoMonoLock: false };
    case 'hats':
      return { channelId: partId, gainDb: -5.5, highPassHz: 4200, lowPassHz: 18000, drive: 0, pan: -0.14, delaySend: 0.08, reverbSend: 0.08, stereoMonoLock: false };
    case 'chords':
      return { channelId: partId, gainDb: -6.0, highPassHz: 180, lowPassHz: 9500, drive: 0.05, pan: -0.08, delaySend: 0.15, reverbSend: 0.24, stereoMonoLock: false };
    case 'lead':
      return { channelId: partId, gainDb: -4.5, highPassHz: 220, lowPassHz: 12000, drive: 0.08, pan: 0.04, delaySend: 0.22, reverbSend: 0.22, stereoMonoLock: false };
    case 'arp':
      return { channelId: partId, gainDb: -7.0, highPassHz: 320, lowPassHz: 13000, drive: 0.04, pan: 0.24, delaySend: 0.28, reverbSend: 0.24, stereoMonoLock: false };
    default:
      return { channelId: partId, gainDb: -6.5, highPassHz: 200, lowPassHz: 14000, drive: 0, pan: 0.16, delaySend: 0.12, reverbSend: 0.18, stereoMonoLock: false };
  }
}
