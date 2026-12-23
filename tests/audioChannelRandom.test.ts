import assert from 'node:assert/strict';
import { createChannelRandomStreams } from '../src/audio/channelRandom';

const expected = createChannelRandomStreams('AUDIO-RNG-LOCK').sub;
const interleaved = createChannelRandomStreams('AUDIO-RNG-LOCK');
for (let i = 0; i < 500; i++) interleaved.noise.next();
assert.deepEqual(
  Array.from({ length: 32 }, () => interleaved.sub.next()),
  Array.from({ length: 32 }, () => expected.next()),
  'Noise events must not perturb the kick channel random sequence.'
);

const sameA = createChannelRandomStreams('AUDIO-RNG-LOCK').arp;
const sameB = createChannelRandomStreams('AUDIO-RNG-LOCK').arp;
assert.deepEqual(
  Array.from({ length: 16 }, () => sameA.next()),
  Array.from({ length: 16 }, () => sameB.next()),
  'The same seed must reproduce the same channel sequence.'
);
const other = createChannelRandomStreams('AUDIO-RNG-OTHER').arp;
const reference = createChannelRandomStreams('AUDIO-RNG-LOCK').arp;
assert.notDeepEqual(
  Array.from({ length: 16 }, () => other.next()),
  Array.from({ length: 16 }, () => reference.next()),
  'A different seed must change the channel sequence.'
);

process.stdout.write('Per-channel audio random stream isolation tests passed.\n');
