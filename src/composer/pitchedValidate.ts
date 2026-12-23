import { ticksPerBar } from './context';
import { chordMatchesQuality, chordPitchClasses } from './harmony/chords';
import { getActiveChordAtTick } from './harmony/context';
import { isMidiInScale } from './harmony/scales';
import type { HarmonicContext } from './harmony/types';
import { totalVoiceLeadingCost } from './harmony/voicing';
import type { RichMusicalMotif } from './melody/motifs';
import { pitchClass } from './pitch';
import { detectRoutingConflicts, type PartRoutingEntry } from './routing';
import type { NoteEvent } from './types';

export interface PitchedValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface PitchedValidationReport {
  valid: boolean;
  errors: PitchedValidationIssue[];
  warnings: PitchedValidationIssue[];
  stats: {
    chords: number;
    avgVoiceLeadingCost: number;
    bassNotes: number;
    bassChordToneRatio: number;
    melodyNotes: number;
    melodyScaleRatio: number;
    arpNotes: number;
    arpChordToneRatio: number;
    outOfScaleNotes: number;
  };
}

export interface PitchedValidationInput {
  harmony: HarmonicContext;
  bassNotes: NoteEvent[];
  melodyNotes: NoteEvent[];
  arpNotes: NoteEvent[];
  motif: RichMusicalMotif;
  routing: PartRoutingEntry[];
  bassRegister: [number, number];
  melodyRegister: [number, number];
  arpRegister: [number, number];
  barTicks?: number;
  maxAvgVoiceMove?: number;
}

/**
 * Validates Phase 3 harmonic, voicing, bass, melodic, arpeggio, and routing
 * integrity. Automated checks confirm constraints, not subjective taste.
 */
export function validatePitchedComposition(input: PitchedValidationInput): PitchedValidationReport {
  const { harmony, bassNotes, melodyNotes, arpNotes, routing } = input;
  const barTicks = input.barTicks ?? ticksPerBar({ beatsPerBar: 4, beatUnit: 4 });
  const maxAvgVoiceMove = input.maxAvgVoiceMove ?? 6.5;
  const errors: PitchedValidationIssue[] = [];
  const warnings: PitchedValidationIssue[] = [];

  // 1. Chord quality & voicing integrity
  for (let i = 0; i < harmony.progression.length; i++) {
    const ch = harmony.progression[i];
    const voiced = harmony.voicings[i];
    if (!voiced || voiced.pitches.length === 0) {
      errors.push({ severity: 'error', code: 'EMPTY_VOICING', message: `Chord ${ch.id} has no voiced pitches.` });
      continue;
    }
    if (!chordMatchesQuality(ch.rootMidi, ch.quality, voiced.pitches)) {
      errors.push({
        severity: 'error',
        code: 'CHORD_QUALITY_MISMATCH',
        message: `Chord ${ch.id} (${ch.symbol}) voicing does not contain all pitch classes for "${ch.quality}".`,
      });
    }
    const low = Math.min(...voiced.pitches);
    if (low < 45) {
      warnings.push({
        severity: 'warning',
        code: 'MUDDY_CHORD_REGISTER',
        message: `Chord ${ch.id} dips to MIDI ${low}.`,
      });
    }
  }

  // 2. Voice leading cost
  const avgVoiceLeadingCost = totalVoiceLeadingCost(harmony.voicings);
  if (avgVoiceLeadingCost > maxAvgVoiceMove) {
    warnings.push({
      severity: 'warning',
      code: 'LARGE_VOICE_LEADING',
      message: `Average voice leading move ${avgVoiceLeadingCost} semitones exceeds ${maxAvgVoiceMove}.`,
    });
  }

  // 3. Bass harmony & register
  let outOfScaleNotes = 0;
  let bassChordTones = 0;
  for (const n of bassNotes) {
    if (!isMidiInScale(n.pitchMidi, harmony.tonicMidi, harmony.scale)) {
      outOfScaleNotes++;
      errors.push({ severity: 'error', code: 'BASS_OUT_OF_SCALE', message: `Bass MIDI ${n.pitchMidi} outside ${harmony.mode}.` });
    }
    if (n.pitchMidi < input.bassRegister[0] || n.pitchMidi > input.bassRegister[1]) {
      errors.push({ severity: 'error', code: 'BASS_REGISTER', message: `Bass MIDI ${n.pitchMidi} outside register [${input.bassRegister[0]}, ${input.bassRegister[1]}].` });
    }
    const { chord } = getActiveChordAtTick(harmony, n.startTick, barTicks);
    const pcs = chordPitchClasses(chord.rootMidi, chord.quality);
    const pc = pitchClass(n.pitchMidi);
    if (pcs.has(pc) || pc === pitchClass(harmony.tonicMidi)) bassChordTones++;
  }
  const bassChordToneRatio = bassNotes.length > 0 ? bassChordTones / bassNotes.length : 1;
  if (bassNotes.length > 0 && bassChordToneRatio < 0.6) {
    errors.push({
      severity: 'error',
      code: 'BASS_HARMONY_WEAK',
      message: `Only ${(bassChordToneRatio * 100).toFixed(0)}% of bass notes relate to active chord tones or tonic.`,
    });
  }

  // 4. Melody scale integrity, register, and motif identity
  let melodyInScale = 0;
  for (const n of melodyNotes) {
    if (isMidiInScale(n.pitchMidi, harmony.tonicMidi, harmony.scale)) melodyInScale++;
    else {
      outOfScaleNotes++;
      errors.push({ severity: 'error', code: 'MELODY_OUT_OF_SCALE', message: `Melody MIDI ${n.pitchMidi} outside ${harmony.mode}.` });
    }
    if (n.pitchMidi < input.melodyRegister[0] || n.pitchMidi > input.melodyRegister[1]) {
      errors.push({ severity: 'error', code: 'MELODY_REGISTER', message: `Melody MIDI ${n.pitchMidi} outside register [${input.melodyRegister[0]}, ${input.melodyRegister[1]}].` });
    }
  }
  if (input.motif.notes.length < 2) {
    errors.push({ severity: 'error', code: 'MOTIF_TOO_SHORT', message: 'Lead motif must contain at least 2 notes.' });
  }
  if (melodyNotes.length > 0) {
    const finalNote = melodyNotes[melodyNotes.length - 1];
    const { chord } = getActiveChordAtTick(harmony, finalNote.startTick, barTicks);
    const pcs = chordPitchClasses(chord.rootMidi, chord.quality);
    if (!pcs.has(pitchClass(finalNote.pitchMidi)) && pitchClass(finalNote.pitchMidi) !== pitchClass(harmony.tonicMidi)) {
      warnings.push({
        severity: 'warning',
        code: 'UNRESOLVED_MELODY_END',
        message: 'Final melody note does not land on a chord tone or tonic.',
      });
    }
  }

  // 5. Arpeggio chord-tone integrity & register
  let arpChordTones = 0;
  for (const n of arpNotes) {
    if (!isMidiInScale(n.pitchMidi, harmony.tonicMidi, harmony.scale)) {
      outOfScaleNotes++;
      errors.push({ severity: 'error', code: 'ARP_OUT_OF_SCALE', message: `Arp MIDI ${n.pitchMidi} outside ${harmony.mode}.` });
    }
    if (n.pitchMidi < input.arpRegister[0] || n.pitchMidi > input.arpRegister[1]) {
      errors.push({ severity: 'error', code: 'ARP_REGISTER', message: `Arp MIDI ${n.pitchMidi} outside register [${input.arpRegister[0]}, ${input.arpRegister[1]}].` });
    }
    const { chord } = getActiveChordAtTick(harmony, n.startTick, barTicks);
    if (chordPitchClasses(chord.rootMidi, chord.quality).has(pitchClass(n.pitchMidi))) {
      arpChordTones++;
    }
  }
  const arpChordToneRatio = arpNotes.length > 0 ? arpChordTones / arpNotes.length : 1;
  if (arpNotes.length > 0 && arpChordToneRatio < 0.99) {
    errors.push({
      severity: 'error',
      code: 'ARP_NON_CHORD_TONE',
      message: `Arpeggio contains notes outside active chord tones (${(arpChordToneRatio * 100).toFixed(0)}% match).`,
    });
  }

  // 6. Routing conflicts
  const conflicts = detectRoutingConflicts(routing);
  for (const conflict of conflicts) {
    errors.push({ severity: 'error', code: 'ROUTING_CONFLICT', message: conflict.message });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      chords: harmony.progression.length,
      avgVoiceLeadingCost,
      bassNotes: bassNotes.length,
      bassChordToneRatio: Number(bassChordToneRatio.toFixed(3)),
      melodyNotes: melodyNotes.length,
      melodyScaleRatio: Number((melodyNotes.length > 0 ? melodyInScale / melodyNotes.length : 1).toFixed(3)),
      arpNotes: arpNotes.length,
      arpChordToneRatio: Number(arpChordToneRatio.toFixed(3)),
      outOfScaleNotes,
    },
  };
}
