import { ALL_CHANNELS } from '../data/constants';
import { GENRE_PROFILES } from '../data/genrePresets';
import type { StudioPatch } from '../types';
import { normalizePatch } from '../utils/normalizePatch';

export interface PatchSnapshot {
  format: 'SYNTAXSTEP_PATCH_SNAPSHOT';
  version: 1;
  capturedAt: string;
  sourceLabel: string;
  patch: StudioPatch;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createPatchSnapshot(
  patch: StudioPatch,
  sourceLabel = 'Current working copy'
): PatchSnapshot {
  return {
    format: 'SYNTAXSTEP_PATCH_SNAPSHOT',
    version: 1,
    capturedAt: new Date().toISOString(),
    sourceLabel,
    patch: structuredClone(patch),
  };
}

export function serializePatchSnapshot(
  patch: StudioPatch,
  sourceLabel = 'Current working copy'
): string {
  return JSON.stringify(createPatchSnapshot(patch, sourceLabel), null, 2);
}

export function parsePatchSnapshot(source: string): PatchSnapshot {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  if (!isRecord(value) || value.format !== 'SYNTAXSTEP_PATCH_SNAPSHOT' || value.version !== 1) {
    throw new Error('Unsupported file. Load a SYNTAXSTEP patch snapshot (version 1).');
  }
  if (!isRecord(value.patch)) throw new Error('The snapshot does not contain a patch.');

  const raw = value.patch;
  if (raw.harmony !== undefined) {
    const harmony = raw.harmony;
    if (
      !isRecord(harmony) ||
      harmony.version !== 1 ||
      typeof harmony.rootFrequencyHz !== 'number' ||
      !Number.isFinite(harmony.rootFrequencyHz) ||
      harmony.rootFrequencyHz <= 0 ||
      !Array.isArray(harmony.progression) ||
      (raw.stepCount !== 16 && raw.stepCount !== 32) ||
      harmony.progression.length !== raw.stepCount / 16
    ) {
      throw new Error('The snapshot contains an invalid harmony plan.');
    }
    for (const [bar, chord] of harmony.progression.entries()) {
      if (
        !isRecord(chord) ||
        chord.bar !== bar ||
        !Number.isInteger(chord.rootRatioIndex) ||
        !Array.isArray(chord.chordToneRatioIndices) ||
        chord.chordToneRatioIndices.length !== 3 ||
        new Set(chord.chordToneRatioIndices).size !== 3 ||
        !chord.chordToneRatioIndices.includes(chord.rootRatioIndex) ||
        chord.chordToneRatioIndices.some((tone) =>
          !Number.isInteger(tone) || Number(tone) < 0 ||
          !Array.isArray(raw.intervalRatios) || Number(tone) >= raw.intervalRatios.length
        ) ||
        Number(chord.rootRatioIndex) < 0 ||
        !Array.isArray(raw.intervalRatios) ||
        Number(chord.rootRatioIndex) >= raw.intervalRatios.length
      ) {
        throw new Error(`The snapshot contains an invalid harmony chord at bar ${bar + 1}.`);
      }
    }
  }
  if (
    typeof raw.seed !== 'string' ||
    !raw.seed.trim() ||
    typeof raw.genre !== 'string' ||
    !GENRE_PROFILES.some((profile) => profile.id === raw.genre) ||
    typeof raw.bpm !== 'number' ||
    !Number.isFinite(raw.bpm) ||
    raw.bpm < 40 ||
    raw.bpm > 240 ||
    (raw.stepCount !== 16 && raw.stepCount !== 32) ||
    !Array.isArray(raw.intervalRatios) ||
    !raw.intervalRatios.every((ratio) => typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0) ||
    !isRecord(raw.patterns) ||
    !isRecord(raw.synth) ||
    !isRecord(raw.visual)
  ) {
    throw new Error('The snapshot patch is missing required musical or synthesis data.');
  }

  for (const channel of ALL_CHANNELS) {
    const lane = raw.patterns[channel];
    if (!Array.isArray(lane) || lane.length !== raw.stepCount) {
      throw new Error(`The ${channel} lane must contain exactly ${raw.stepCount} steps.`);
    }
    for (const [index, cell] of lane.entries()) {
      if (
        !isRecord(cell) ||
        typeof cell.active !== 'boolean' ||
        typeof cell.velocity !== 'number' ||
        !Number.isFinite(cell.velocity) ||
        cell.velocity < 0 ||
        cell.velocity > 1 ||
        ![1, 2, 3, 4].includes(Number(cell.ratchet)) ||
        !Number.isInteger(cell.ratioIndex) ||
        Number(cell.ratioIndex) < 0
      ) {
        throw new Error(`Invalid step data in ${channel}, step ${index + 1}.`);
      }
    }
  }

  const patch = normalizePatch(raw as unknown as Partial<StudioPatch>);
  if (patch.intervalRatios.length === 0) {
    throw new Error('The snapshot has no pitch-ratio table.');
  }
  for (const channel of ALL_CHANNELS) {
    if (patch.patterns[channel].some((cell) => cell.ratioIndex >= patch.intervalRatios.length)) {
      throw new Error(`The ${channel} lane references a pitch ratio that does not exist.`);
    }
  }

  return {
    format: 'SYNTAXSTEP_PATCH_SNAPSHOT',
    version: 1,
    capturedAt: typeof value.capturedAt === 'string' && !Number.isNaN(Date.parse(value.capturedAt)) ? value.capturedAt : '',
    sourceLabel: typeof value.sourceLabel === 'string' ? value.sourceLabel : 'Imported snapshot',
    patch,
  };
}
