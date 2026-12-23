import type { SeededRNG } from '../../utils/prng';
import { ticksPerBar } from '../context';
import type { GrooveBlueprint } from '../groove/types';
import { getActiveChordAtTick } from '../harmony/context';
import { quantizeMidiToScale, stepAlongScale } from '../harmony/scales';
import type { HarmonicContext } from '../harmony/types';
import { clampToRegister, nearestOctaveMidi, pitchClass } from '../pitch';
import { getCompositionProfile } from '../profiles';
import type { Articulation, MeterSpec, NoteEvent } from '../types';

export interface BassGenerationOptions {
  meter?: MeterSpec;
  register?: [number, number];
  totalBars?: number;
}

function mapBassArticulation(art: string): Articulation {
  if (art === 'accent') return 'accent';
  if (art === 'slide') return 'slide';
  if (art === 'sidechained') return 'staccato';
  return 'normal';
}

/**
 * Generates a chord-aware bassline driven by Phase 2's `groove.roles.bassPulse`
 * rhythm and Phase 3's shared `HarmonicContext`.
 */
export function generateBassline(
  genreId: string,
  harmony: HarmonicContext,
  groove: GrooveBlueprint,
  rng: SeededRNG,
  opts?: BassGenerationOptions
): NoteEvent[] {
  const comp = getCompositionProfile(genreId);
  const meter = opts?.meter ?? groove.meter;
  const barTicks = ticksPerBar(meter);
  const totalBars = opts?.totalBars ?? groove.barsPerPhrase;
  const totalTicks = totalBars * barTicks;
  const register: [number, number] = opts?.register ?? comp.bass.register;

  const tonicBass = clampToRegister(harmony.tonicMidi, register);
  const pulses = groove.roles.bassPulse.filter((ev) => ev.tick >= 0 && ev.tick < totalTicks);
  const isPedalStyle = harmony.behaviour === 'pedal-tonic' || genreId === 'psytrance';
  const notes: NoteEvent[] = [];

  for (let i = 0; i < pulses.length; i++) {
    const pulse = pulses[i];
    const nextPulse = i < pulses.length - 1 ? pulses[i + 1] : null;
    const { chord } = getActiveChordAtTick(harmony, pulse.tick, barTicks);
    const nextChord = nextPulse ? getActiveChordAtTick(harmony, nextPulse.tick, barTicks).chord : null;

    const tickInBar = ((pulse.tick % barTicks) + barTicks) % barTicks;
    const isPhraseBoundary =
      i === 0 || i === pulses.length - 1 || tickInBar === 0;
    const isChordChange = nextChord !== null && nextChord.id !== chord.id;

    const chordRootBass = clampToRegister(chord.rootMidi, register);
    const fifthBass = clampToRegister(chordRootBass + 7, register);

    let pitchMidi = isPedalStyle ? tonicBass : chordRootBass;

    if (isPedalStyle) {
      // Psytrance / pedal-tonic: hold root anchor with rare octave or upper-neighbor lift
      if (!isPhraseBoundary && rng.chance(0.08)) {
        const octUp = pitchMidi + 12;
        pitchMidi = octUp <= register[1] ? octUp : pitchMidi;
      } else if (isChordChange && rng.chance(0.35)) {
        pitchMidi = quantizeMidiToScale(
          nearestOctaveMidi(pitchClass(chord.rootMidi), tonicBass, register),
          harmony.tonicMidi,
          harmony.scale
        );
      }
    } else if (isPhraseBoundary) {
      // Anchor strongly on chord root (or tonic at end of phrase)
      pitchMidi = i === pulses.length - 1 ? tonicBass : chordRootBass;
    } else if (isChordChange && rng.chance(comp.bass.passingNotes)) {
      // Passing approach note leading smoothly toward the upcoming chord root
      const nextRoot = clampToRegister(nextChord!.rootMidi, register);
      const dir = nextRoot >= chordRootBass ? 1 : -1;
      pitchMidi = stepAlongScale(nextRoot, harmony.tonicMidi, harmony.scale, -dir, register);
    } else if (genreId === 'house') {
      pitchMidi = rng.chance(0.28) ? fifthBass : chordRootBass;
    } else if (genreId === 'hip-hop') {
      const octUp = chordRootBass + 12;
      if (octUp <= register[1] && rng.chance(0.22)) pitchMidi = octUp;
      else if (rng.chance(0.22)) pitchMidi = fifthBass;
    } else if (genreId === 'ukg') {
      if (rng.chance(0.25)) pitchMidi = fifthBass;
      else if (rng.chance(0.18)) {
        pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, rng.pick([2, -1]), register);
      }
    } else if (genreId === 'dnb' || genreId === 'neurofunk') {
      if (rng.chance(0.2)) {
        pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, rng.pick([-1, 1, 2]), register);
      }
    } else if (genreId === 'g-funk') {
      const octave = chordRootBass + 12;
      if (octave <= register[1] && rng.chance(0.2)) pitchMidi = octave;
      else if (rng.chance(0.36)) pitchMidi = fifthBass;
      else if (rng.chance(0.18)) pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, 2, register);
    } else if (['trap', 'drill', 'phonk', 'hyperpop'].includes(genreId)) {
      const octave = chordRootBass + 12;
      if (pulse.articulation === 'slide' && rng.chance(0.7)) {
        pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, rng.pick([-2, -1, 1]), register);
      } else if (octave <= register[1] && rng.chance(0.16)) {
        pitchMidi = octave;
      } else if (rng.chance(0.24)) {
        pitchMidi = fifthBass;
      }
    } else if (genreId === 'synthpop') {
      const third = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, 2, register);
      pitchMidi = rng.chance(0.28) ? fifthBass : rng.chance(0.22) ? third : chordRootBass;
    } else if (['left-field-house', 'lofi', 'breakbeat', 'vaporwave'].includes(genreId)) {
      pitchMidi = rng.chance(0.22) ? fifthBass : chordRootBass;
      if (!isPhraseBoundary && rng.chance(0.12)) {
        pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, rng.chance(0.5) ? 1 : -1, register);
      }
    } else if (genreId === 'acid-electro') {
      // Keep the acid sequence in the lead/arp; anchor the low end to harmony.
      pitchMidi = rng.chance(0.14) ? fifthBass : chordRootBass;
    } else if (genreId === 'acid-house') {
      const acidSteps = [1, 3, 5, 6, 8, 10, 11];
      const degreeMove = rng.pick(acidSteps) % 7;
      pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, degreeMove, register);
    } else if (genreId === 'breakcore') {
      // Let the break edits carry the instability; keep bass harmony anchored
      // so rapid drum variation does not turn the low end into random pitches.
      if (pulse.articulation === 'slide' && rng.chance(0.08)) {
        pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, rng.pick([-1, 1]), register);
      } else if (rng.chance(0.12)) {
        pitchMidi = fifthBass;
      }
    } else if (['experimental-hip-hop', 'industrial-hip-hop', 'noise', 'braindance'].includes(genreId)) {
      if (pulse.articulation === 'slide' || rng.chance(comp.bass.passingNotes * 0.6)) {
        pitchMidi = stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, rng.pick([-2, -1, 1, 2]), register);
      } else if (rng.chance(0.34)) {
        pitchMidi = fifthBass;
      }
    } else if (comp.bass.style === 'wobble') {
      pitchMidi = rng.chance(0.3) ? fifthBass : chordRootBass;
    } else if (rng.chance(comp.bass.passingNotes * 0.7)) {
      pitchMidi = rng.chance(0.5) ? fifthBass : stepAlongScale(chordRootBass, harmony.tonicMidi, harmony.scale, 1, register);
    }

    const durationTicks = Math.max(
      12,
      Math.min(
        pulse.durationTicks ?? 24,
        nextPulse ? Math.max(12, nextPulse.tick - pulse.tick - 1) : totalTicks - pulse.tick
      )
    );

    notes.push({
      startTick: pulse.tick,
      durationTicks,
      pitchMidi: clampToRegister(quantizeMidiToScale(pitchMidi, harmony.tonicMidi, harmony.scale), register),
      velocity: Number(Math.max(0.1, Math.min(1, pulse.velocity)).toFixed(3)),
      articulation: mapBassArticulation(pulse.articulation),
    });
  }

  return notes;
}
