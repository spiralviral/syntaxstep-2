export type ExportStage =
  | 'codec-selection'
  | 'storage-preflight'
  | 'opfs-file-creation'
  | 'output-setup'
  | 'audio-codec-selection'
  | 'audio-decoding'
  | 'output-start'
  | 'audio-writing'
  | 'video-frame-writing'
  | 'finalization'
  | 'file-materialization';

export interface ExportStorageSnapshot {
  usageBytes: number | null;
  quotaBytes: number | null;
  availableBytes: number | null;
  usageDetails: Record<string, number> | null;
}

export interface ExportMemorySnapshot {
  usedHeapBytes: number | null;
  totalHeapBytes: number | null;
  heapLimitBytes: number | null;
}

export interface ExportWriteStats {
  writeCount: number;
  bytesWrittenAcrossChunks: number;
  highestByteOffset: number;
  lastWriteStart: number | null;
  lastWriteEnd: number | null;
}

export interface ExportFailureDiagnostics {
  stage: ExportStage;
  elapsedMs: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  estimatedOutputBytes: number | null;
  audioInputBytes: number;
  videoCodec: string | null;
  audioCodec: string | null;
  totalFrames: number;
  completedFrames: number;
  writeStats: ExportWriteStats;
  preflightStorage: ExportStorageSnapshot | null;
  failureStorage: ExportStorageSnapshot | null;
  initialMemory: ExportMemorySnapshot;
  failureMemory: ExportMemorySnapshot;
}

export interface ExportDiagnosticContext extends Omit<
  ExportFailureDiagnostics,
  'elapsedMs' | 'failureStorage' | 'failureMemory'
> {
  startedAtMs: number;
}

interface StorageEstimateLike {
  usage?: number;
  quota?: number;
  usageDetails?: Record<string, number>;
}

type StorageEstimateReader = () => Promise<StorageEstimateLike>;

export function createExportWriteStats(): ExportWriteStats {
  return {
    writeCount: 0,
    bytesWrittenAcrossChunks: 0,
    highestByteOffset: 0,
    lastWriteStart: null,
    lastWriteEnd: null,
  };
}

/** Track encoded output byte ranges without retaining or copying media chunks. */
export function recordExportWrite(stats: ExportWriteStats, start: number, end: number): void {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return;
  stats.writeCount++;
  stats.bytesWrittenAcrossChunks += end - start;
  stats.highestByteOffset = Math.max(stats.highestByteOffset, end);
  stats.lastWriteStart = start;
  stats.lastWriteEnd = end;
}

/** Storage telemetry is best-effort and must never prevent an otherwise valid export. */
export async function captureExportStorageSnapshot(
  readEstimate?: StorageEstimateReader
): Promise<ExportStorageSnapshot | null> {
  if (!readEstimate) return null;
  try {
    const estimate = await readEstimate();
    const usageBytes = typeof estimate.usage === 'number' && Number.isFinite(estimate.usage)
      ? estimate.usage : null;
    const quotaBytes = typeof estimate.quota === 'number' && Number.isFinite(estimate.quota)
      ? estimate.quota : null;
    const usageDetails = estimate.usageDetails
      ? Object.fromEntries(Object.entries(estimate.usageDetails).filter(([, value]) =>
        typeof value === 'number' && Number.isFinite(value)))
      : null;
    return {
      usageBytes,
      quotaBytes,
      availableBytes: usageBytes !== null && quotaBytes !== null
        ? Math.max(0, quotaBytes - usageBytes) : null,
      usageDetails,
    };
  } catch {
    return null;
  }
}

/** Chromium exposes performance.memory; unsupported browsers report null values. */
export function captureExportMemorySnapshot(perf?: Performance): ExportMemorySnapshot {
  const memory = perf
    ? (perf as Performance & { memory?: {
      usedJSHeapSize?: number;
      totalJSHeapSize?: number;
      jsHeapSizeLimit?: number;
    } }).memory
    : undefined;
  return {
    usedHeapBytes: typeof memory?.usedJSHeapSize === 'number' ? memory.usedJSHeapSize : null,
    totalHeapBytes: typeof memory?.totalJSHeapSize === 'number' ? memory.totalJSHeapSize : null,
    heapLimitBytes: typeof memory?.jsHeapSizeLimit === 'number' ? memory.jsHeapSizeLimit : null,
  };
}

export function createExportDiagnosticContext(input: {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  audioInputBytes: number;
}): ExportDiagnosticContext {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    stage: 'codec-selection',
    startedAtMs: now,
    width: input.width,
    height: input.height,
    fps: input.fps,
    durationSec: input.durationSec,
    estimatedOutputBytes: null,
    audioInputBytes: input.audioInputBytes,
    videoCodec: null,
    audioCodec: null,
    totalFrames: 0,
    completedFrames: 0,
    writeStats: createExportWriteStats(),
    preflightStorage: null,
    initialMemory: captureExportMemorySnapshot(
      typeof performance !== 'undefined' ? performance : undefined
    ),
  };
}

export class ExportDiagnosticError extends Error {
  readonly diagnostics: ExportFailureDiagnostics;

  constructor(message: string, diagnostics: ExportFailureDiagnostics) {
    super(message);
    this.name = 'ExportDiagnosticError';
    this.diagnostics = diagnostics;
  }
}

/** Capture failure telemetry before aborting the stream or deleting its temporary file. */
export async function createExportDiagnosticError(
  error: unknown,
  context: ExportDiagnosticContext,
  readEstimate?: StorageEstimateReader
): Promise<ExportDiagnosticError> {
  const failureStorage = await captureExportStorageSnapshot(readEstimate);
  const failureMemory = captureExportMemorySnapshot(
    typeof performance !== 'undefined' ? performance : undefined
  );
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { startedAtMs, ...snapshot } = context;
  const message = error instanceof Error ? error.message : String(error);
  return new ExportDiagnosticError(message, {
    ...snapshot,
    elapsedMs: Math.max(0, now - startedAtMs),
    failureStorage,
    failureMemory,
  });
}

function formatBytes(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'n/a';
  if (value >= 1024 ** 3) return (value / 1024 ** 3).toFixed(2) + ' GiB';
  if (value >= 1024 ** 2) return (value / 1024 ** 2).toFixed(1) + ' MiB';
  if (value >= 1024) return (value / 1024).toFixed(1) + ' KiB';
  return Math.round(value) + ' B';
}

function formatStorage(snapshot: ExportStorageSnapshot | null): string {
  if (!snapshot) return 'unavailable';
  return 'usage=' + formatBytes(snapshot.usageBytes) +
    ', quota=' + formatBytes(snapshot.quotaBytes) +
    ', available=' + formatBytes(snapshot.availableBytes);
}

function formatMemory(snapshot: ExportMemorySnapshot): string {
  return 'used=' + formatBytes(snapshot.usedHeapBytes) +
    ', total=' + formatBytes(snapshot.totalHeapBytes) +
    ', limit=' + formatBytes(snapshot.heapLimitBytes);
}

/** Add actionable export telemetry to the error shown in the Studio UI. */
export function formatExportDiagnosticError(error: ExportDiagnosticError): string {
  const d = error.diagnostics;
  const lastWrite = d.writeStats.lastWriteStart === null
    ? 'n/a'
    : formatBytes(d.writeStats.lastWriteStart) + '-' + formatBytes(d.writeStats.lastWriteEnd);
  const writes = d.writeStats.writeCount + ' writes; high-water=' +
    formatBytes(d.writeStats.highestByteOffset) + '; chunk-bytes=' +
    formatBytes(d.writeStats.bytesWrittenAcrossChunks) + '; last=' + lastWrite;
  return error.message +
    '\nExport diagnostics: stage=' + d.stage +
    '; elapsed=' + (d.elapsedMs / 1000).toFixed(1) + 's' +
    '; frames=' + d.completedFrames + '/' + d.totalFrames +
    '; profile=' + d.width + 'x' + d.height + '@' + d.fps +
    '; duration=' + d.durationSec.toFixed(1) + 's' +
    '; estimated-output=' + formatBytes(d.estimatedOutputBytes) +
    '; audio-input=' + formatBytes(d.audioInputBytes) +
    '; ' + writes +
    '; storage-preflight={' + formatStorage(d.preflightStorage) + '}' +
    '; storage-at-failure={' + formatStorage(d.failureStorage) + '}' +
    '; JS-heap-initial={' + formatMemory(d.initialMemory) + '}' +
    '; JS-heap-at-failure={' + formatMemory(d.failureMemory) + '}' +
    '; codecs=video:' + (d.videoCodec ?? 'n/a') + ',audio:' + (d.audioCodec ?? 'n/a');
}
