import type { ChannelId } from '../types';
import { SeededRNG } from '../utils/prng';

/** Bump when the seeded composition algorithm changes in a way that changes output. */
export const GENRE_GENERATOR_VERSION = 4;

const CHANNELS: ChannelId[] = [
  'sub', 'click', 'tone', 'noise', 'grain', 'byte', 'perc', 'lead', 'arp', 'sfx',
];

export interface GenreSeedStreams {
  identity: SeededRNG;
  tempo: SeededRNG;
  swing: SeededRNG;
  groove: Record<ChannelId, SeededRNG>;
  sound: Record<ChannelId, SeededRNG> & { drone: SeededRNG; fx: SeededRNG };
  visual: SeededRNG;
  harmony: SeededRNG;
}

/**
 * Creates stable, independent random streams for each composition domain.
 * A new random draw in one lane can no longer shift every lane generated after it.
 */
export function createGenreSeedStreams(seed: string, genre: string): GenreSeedStreams {
  const root = new SeededRNG(seed).fork(`genre-generator:v${GENRE_GENERATOR_VERSION}:${genre}`);
  const groove = Object.fromEntries(
    CHANNELS.map((channel) => [channel, root.fork(`groove:${channel}`)])
  ) as Record<ChannelId, SeededRNG>;
  const sound = Object.fromEntries([
    ...CHANNELS.map((channel) => [channel, root.fork(`sound:${channel}`)]),
    ['drone', root.fork('sound:drone')],
    ['fx', root.fork('sound:fx')],
  ]) as Record<ChannelId, SeededRNG> & { drone: SeededRNG; fx: SeededRNG };

  return {
    identity: root.fork('identity'),
    tempo: root.fork('tempo'),
    swing: root.fork('groove:swing'),
    groove,
    sound,
    visual: root.fork('visual'),
    harmony: root.fork('harmony'),
  };
}
