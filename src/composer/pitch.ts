export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function midiToHz(midi: number, cents = 0): number {
  return 440 * Math.pow(2, (midi - 69 + cents / 100) / 12);
}

export function hzToMidi(hz: number): number {
  if (!Number.isFinite(hz) || hz <= 0) return 60;
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiToName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function pitchClass(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12;
}

export function centsToRatio(cents: number): number {
  return Math.pow(2, cents / 1200);
}

/** Shifts a pitch by whole octaves so it lands cleanly inside [minMidi, maxMidi]. */
export function clampToRegister(midi: number, register: [number, number]): number {
  const [minMidi, maxMidi] = register;
  let value = Math.round(midi);
  while (value < minMidi) value += 12;
  while (value > maxMidi) value -= 12;
  if (value < minMidi) return minMidi;
  if (value > maxMidi) return maxMidi;
  return value;
}

/** Moves `targetPc` (0..11) to the octave closest to `referenceMidi` within `register`. */
export function nearestOctaveMidi(
  targetPc: number,
  referenceMidi: number,
  register: [number, number]
): number {
  const [minMidi, maxMidi] = register;
  const pc = ((targetPc % 12) + 12) % 12;
  let best = clampToRegister(pc + Math.floor(referenceMidi / 12) * 12, register);
  let bestDist = Math.abs(best - referenceMidi);
  for (let oct = 0; oct <= 10; oct++) {
    const candidate = oct * 12 + pc;
    if (candidate < minMidi || candidate > maxMidi) continue;
    const dist = Math.abs(candidate - referenceMidi);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}
