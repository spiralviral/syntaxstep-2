import { SeededRNG } from '../utils/prng';

/**
 * Builds a deterministic stereo room impulse. The same seed, sample rate and
 * duration always produce identical samples, including on a fresh AudioContext.
 */
export function createRoomImpulseSamples(
  sampleRate: number,
  durationSeconds = 2,
  seed = 'syntaxstep:room-ir:v1'
): [Float32Array, Float32Array] {
  const length = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const channels: [Float32Array, Float32Array] = [
    new Float32Array(length),
    new Float32Array(length),
  ];

  for (let channel = 0; channel < 2; channel++) {
    const rng = new SeededRNG(seed).fork(`channel:${channel}`);
    const samples = channels[channel];
    for (let i = 0; i < length; i++) {
      const envelope = (1 - i / length) ** 3;
      samples[i] = (rng.next() * 2 - 1) * envelope;
    }
  }
  return channels;
}
