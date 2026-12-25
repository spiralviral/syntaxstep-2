import type { TrackAnalysis, TrackReactiveSettings, StudioPatch } from '../types';
import { validateStudioPatch } from './validateStudioPatch';
import type { EditorTimeline } from '../editor/types';
import { createDefaultEditorTimeline, normalizeEditorTimeline } from '../editor/timeline';

export const SCHEMATA_FORMAT = 'schemata-project';
export const SCHEMATA_VERSION = 4;

const FLOAT_FIELDS = [
  'waveformPeaks',
  'lowTimeline',
  'midTimeline',
  'highTimeline',
  'frameLow',
  'frameMid',
  'frameHigh',
  'frameFlux',
] as const;

type FloatField = typeof FLOAT_FIELDS[number];
type SerializedTrackAnalysis = Omit<TrackAnalysis, FloatField> & {
  [Key in FloatField]: string;
};

export interface EmbeddedTrackAsset {
  fileName: string;
  mimeType: string;
  byteLength: number;
  audioBase64: string;
  analysis: SerializedTrackAnalysis;
}

export interface RestoredTrackAsset {
  file: File;
  analysis: TrackAnalysis;
}

export interface SchemataProject {
  format: typeof SCHEMATA_FORMAT;
  version: 1 | 2 | 3 | typeof SCHEMATA_VERSION;
  savedAt: string;
  project: {
    patch: StudioPatch;
    customPresets: StudioPatch[];
    bpmLocked: boolean;
    trackSettings: TrackReactiveSettings;
    /** Original upload plus the saved analysis and editable tempo map. */
    trackAsset?: EmbeddedTrackAsset;
    editorTimeline?: EditorTimeline;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(source: string, allowEmpty = false): Uint8Array {
  if ((!allowEmpty && !source) || source.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(source)) {
    throw new Error('The embedded audio or analysis data is not valid base64.');
  }
  const binary = atob(source);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function encodeFloat32(values: Float32Array): string {
  return bytesToBase64(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
}

function decodeFloat32(value: string, field: string): Float32Array {
  const bytes = base64ToBytes(value, true);
  if (bytes.byteLength % Float32Array.BYTES_PER_ELEMENT !== 0) {
    throw new Error(`The embedded analysis field "${field}" is truncated.`);
  }
  const copy = bytes.slice();
  return new Float32Array(copy.buffer as ArrayBuffer);
}

function serializeTrackAnalysis(analysis: TrackAnalysis): SerializedTrackAnalysis {
  return {
    ...analysis,
    waveformPeaks: encodeFloat32(analysis.waveformPeaks),
    lowTimeline: encodeFloat32(analysis.lowTimeline),
    midTimeline: encodeFloat32(analysis.midTimeline),
    highTimeline: encodeFloat32(analysis.highTimeline),
    frameLow: encodeFloat32(analysis.frameLow),
    frameMid: encodeFloat32(analysis.frameMid),
    frameHigh: encodeFloat32(analysis.frameHigh),
    frameFlux: encodeFloat32(analysis.frameFlux),
  };
}

function deserializeTrackAnalysis(source: SerializedTrackAnalysis): TrackAnalysis {
  return {
    ...source,
    waveformPeaks: decodeFloat32(source.waveformPeaks, 'waveformPeaks'),
    lowTimeline: decodeFloat32(source.lowTimeline, 'lowTimeline'),
    midTimeline: decodeFloat32(source.midTimeline, 'midTimeline'),
    highTimeline: decodeFloat32(source.highTimeline, 'highTimeline'),
    frameLow: decodeFloat32(source.frameLow, 'frameLow'),
    frameMid: decodeFloat32(source.frameMid, 'frameMid'),
    frameHigh: decodeFloat32(source.frameHigh, 'frameHigh'),
    frameFlux: decodeFloat32(source.frameFlux, 'frameFlux'),
  };
}

/** Encode the original upload and its analyzed data into the portable project. */
export async function createEmbeddedTrackAsset(
  file: File,
  analysis: TrackAnalysis
): Promise<EmbeddedTrackAsset> {
  const audio = new Uint8Array(await file.arrayBuffer());
  return {
    fileName: file.name,
    mimeType: file.type || 'application/octet-stream',
    byteLength: audio.byteLength,
    audioBase64: bytesToBase64(audio),
    analysis: serializeTrackAnalysis(analysis),
  };
}

/** Rebuild the original File and typed analysis arrays when a project is opened. */
export function restoreEmbeddedTrackAsset(asset: EmbeddedTrackAsset): RestoredTrackAsset {
  const audio = base64ToBytes(asset.audioBase64);
  if (audio.byteLength !== asset.byteLength) {
    throw new Error('The embedded audio is incomplete. The project file may be damaged.');
  }
  const analysis = deserializeTrackAnalysis(asset.analysis);
  const audioBuffer = audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength) as ArrayBuffer;
  const file = new File([audioBuffer], asset.fileName, { type: asset.mimeType });
  return { file, analysis };
}

export function createSchemataProject(project: SchemataProject['project']): SchemataProject {
  const editorTimeline = normalizeEditorTimeline(
    project.editorTimeline ?? createDefaultEditorTimeline(project.patch.exportConfig.durationSec || 15, project.patch, Boolean(project.trackAsset)),
  );
  return {
    format: SCHEMATA_FORMAT,
    version: SCHEMATA_VERSION,
    savedAt: new Date().toISOString(),
    project: { ...project, editorTimeline },
  };
}

export function serializeSchemataProject(project: SchemataProject): string {
  return JSON.stringify(project, null, 2);
}

function validateEmbeddedTrackAsset(value: unknown): asserts value is EmbeddedTrackAsset {
  if (!isRecord(value) ||
    typeof value.fileName !== 'string' || !value.fileName ||
    typeof value.mimeType !== 'string' ||
    !Number.isInteger(value.byteLength) || Number(value.byteLength) <= 0 ||
    typeof value.audioBase64 !== 'string' || !value.audioBase64 ||
    !isRecord(value.analysis)) {
    throw new Error('The Schemata project has an invalid embedded audio asset.');
  }

  const analysis = value.analysis;
  const finite = (item: unknown) => typeof item === 'number' && Number.isFinite(item);
  if (
    typeof analysis.fileName !== 'string' ||
    !finite(analysis.durationSec) || Number(analysis.durationSec) <= 0 ||
    !finite(analysis.sampleRate) || Number(analysis.sampleRate) <= 0 ||
    !finite(analysis.channels) || Number(analysis.channels) < 1 ||
    !finite(analysis.bpm) || Number(analysis.bpm) < 40 || Number(analysis.bpm) > 240 ||
    !Array.isArray(analysis.tempoMap) || analysis.tempoMap.length === 0 ||
    !Array.isArray(analysis.beats) ||
    !Array.isArray(analysis.downbeats) ||
    !Array.isArray(analysis.onsets) ||
    !Array.isArray(analysis.drops)
  ) {
    throw new Error('The Schemata project has incomplete embedded track analysis.');
  }

  for (const field of FLOAT_FIELDS) {
    const encoded = analysis[field];
    if (typeof encoded !== 'string' || encoded.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
      throw new Error(`The Schemata project has invalid embedded analysis data: ${field}.`);
    }
  }
  for (const point of analysis.tempoMap) {
    if (!isRecord(point) || !finite(point.timeSec) || !finite(point.bpm) ||
      Number(point.timeSec) < 0 || Number(point.bpm) < 40 || Number(point.bpm) > 240) {
      throw new Error('The Schemata project has an invalid embedded tempo map.');
    }
  }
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
  // Versions 1–3 remain readable; version 4 adds an editable video timeline.
  if (parsed.version !== 1 && parsed.version !== 2 && parsed.version !== 3 && parsed.version !== SCHEMATA_VERSION) {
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

  if (project.trackAsset !== undefined) validateEmbeddedTrackAsset(project.trackAsset);
  const embeddedAnalysis = isRecord(project.trackAsset) && isRecord(project.trackAsset.analysis) ? project.trackAsset.analysis : null;
  const editorDuration = embeddedAnalysis && typeof embeddedAnalysis.durationSec === 'number' && Number.isFinite(embeddedAnalysis.durationSec)
    ? embeddedAnalysis.durationSec
    : Number((project.patch as unknown as StudioPatch).exportConfig.durationSec) || 15;
  const editorTimeline = project.editorTimeline === undefined
    ? createDefaultEditorTimeline(editorDuration, project.patch as unknown as StudioPatch, Boolean(project.trackAsset))
    : normalizeEditorTimeline(project.editorTimeline);
  return { ...parsed, version: SCHEMATA_VERSION, project: { ...project, editorTimeline } } as unknown as SchemataProject;
}
