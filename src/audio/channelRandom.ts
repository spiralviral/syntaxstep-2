import type { ChannelId } from '../types';
import { ALL_CHANNELS } from '../data/constants';
import { SeededRNG } from '../utils/prng';

/** Independent random streams prevent one instrument lane shifting another lane's sequence. */
export function createChannelRandomStreams(seed: string): Record<ChannelId, SeededRNG> {
  const root = new SeededRNG(seed).fork('audio-channel-streams:v1');
  return Object.fromEntries(
    ALL_CHANNELS.map((channel) => [channel, root.fork(`channel:${channel}`)])
  ) as Record<ChannelId, SeededRNG>;
}
