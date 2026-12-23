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

const same = createChannelRandomStreams('AUDIO-RNG-LOCK');
const otherSeed = createChannelRandomStreams('AUDIO-RNG-OTHER');
assert.deepEqual(
  Array.from({ length: 16 }, () => same.arp.next()),
  Array.from({ length: 16 }, () => createChannelRandomStreams('AUDIO-RNG-LOCK').arp.next())
);
assert.notDeepEqual(
  Array.from({ length: 16 }, () => otherSeed.arp.next()),
  Array.from({ length: 16 }, () => createChannelRandomStreams('AUDIO-RNG-LOCK').arp.next())
);

process.stdout.write('Per-channel audio random stream isolation tests passed.\n');
