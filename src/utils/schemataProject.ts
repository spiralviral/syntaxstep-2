import type { StudioPatch, TrackReactiveSettings } from '../types';
import { validateStudioPatch } from './validateStudioPatch';

export const SCHEMATA_FORMAT = 'schemata-project';
export const SCHEMATA_VERSION = 1;

export interface SchemataProject {
  format: typeof SCHEMATA_FORMAT;
  version: typeof SCHEMATA_VERSION;
  savedAt: string;
  project: {
    patch: StudioPatch;
    customPresets: StudioPatch[];
    bpmLocked: boolean;
    trackSettings: TrackReactiveSettings;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createSchemataProject(project: SchemataProject['project']): SchemataProject {
  return {
    format: SCHEMATA_FORMAT,
    version: SCHEMATA_VERSION,
    savedAt: new Date().toISOString(),
    project,
  };
}

export function serializeSchemataProject(project: SchemataProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseSchemataProject(source: string): SchemataProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error('This .schemata file is not valid JSON.');
  }
  if (!isRecord(parsed)) {
    throw new Error('This file does not contain a Schemata project.');
  }
  if (parsed.format !== SCHEMATA_FORMAT) {
    throw new Error('This file is not a Schemata project (.schemata).');
  }
  if (parsed.version !== SCHEMATA_VERSION) {
    throw new Error(`Unsupported Schemata project version: ${String(parsed.version)}.`);
  }

  const project = parsed.project;
  if (
    !isRecord(project) ||
    !isRecord(project.patch) ||
    !isRecord(project.patch.patterns) ||
    !isRecord(project.patch.synth) ||
    !isRecord(project.patch.visual) ||
    !Array.isArray(project.customPresets) ||
    typeof project.bpmLocked !== 'boolean' ||
    !isRecord(project.trackSettings)
  ) {
    throw new Error('The Schemata project is missing required studio data.');
  }

  if (typeof parsed.savedAt !== 'string' || Number.isNaN(Date.parse(parsed.savedAt))) {
    throw new Error('The Schemata project has an invalid savedAt timestamp.');
  }

  validateStudioPatch(project.patch, 'project.patch');
  project.customPresets.forEach((preset, index) => {
    validateStudioPatch(preset, `project.customPresets[${index}]`);
  });

  const settings = project.trackSettings;
  const inRange = (value: unknown, min: number, max: number) =>
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  if (
    !inRange(settings.gain, 0, 1.5) ||
    !inRange(settings.sensitivity, 0.4, 2.2) ||
    typeof settings.loopEnabled !== 'boolean' ||
    ![0.5, 1, 2].includes(settings.bpmMultiplier as number) ||
    (settings.beatsPerBar !== undefined &&
      (!Number.isInteger(settings.beatsPerBar) || Number(settings.beatsPerBar) < 2 || Number(settings.beatsPerBar) > 8)) ||
    (settings.tempoMode !== undefined && !['pending', 'flat', 'dynamic'].includes(String(settings.tempoMode))) ||
    (settings.flatBpm !== undefined && !inRange(settings.flatBpm, 40, 240))
  ) {
    throw new Error('The Schemata project has invalid track-reactive settings.');
  }

  return parsed as unknown as SchemataProject;
}
