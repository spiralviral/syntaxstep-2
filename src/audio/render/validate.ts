import type { OfflineRenderResult } from './offlineRenderer';

export interface RenderValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
}

export interface RenderValidationReport {
  valid: boolean;
  errors: RenderValidationIssue[];
  warnings: RenderValidationIssue[];
}

/** Validates technical integrity of an offline rendered stereo PCM buffer. */
export function validateRenderedAudio(
  render: OfflineRenderResult,
  opts?: { maxTruePeakDbtp?: number; maxDcOffset?: number; minCorrelation?: number }
): RenderValidationReport {
  const errors: RenderValidationIssue[] = [];
  const warnings: RenderValidationIssue[] = [];
  const m = render.metering;
  const maxTruePeak = opts?.maxTruePeakDbtp ?? -0.5;
  const maxDc = opts?.maxDcOffset ?? 0.01;
  const minCorr = opts?.minCorrelation ?? 0.1;

  if (render.cancelled) {
    errors.push({ severity: 'error', code: 'RENDER_CANCELLED', message: 'Render was cancelled before completion.' });
  }
  if (render.left.length === 0 || render.right.length === 0) {
    errors.push({ severity: 'error', code: 'EMPTY_BUFFER', message: 'Rendered buffer has zero samples.' });
  }
  if (m.clippingSamples > 0) {
    errors.push({ severity: 'error', code: 'DIGITAL_CLIPPING', message: `Detected ${m.clippingSamples} clipped samples.` });
  }
  if (m.truePeakDbfs > maxTruePeak) {
    errors.push({ severity: 'error', code: 'TRUE_PEAK_EXCEEDED', message: `True peak ${m.truePeakDbfs} dBTP exceeds ceiling ${maxTruePeak} dBTP.` });
  }
  if (Math.abs(m.dcOffset) > maxDc) {
    errors.push({ severity: 'error', code: 'DC_OFFSET', message: `DC offset ${m.dcOffset} exceeds ${maxDc}.` });
  }
  if (m.stereoCorrelation < minCorr) {
    warnings.push({
      severity: 'warning',
      code: 'LOW_STEREO_CORRELATION',
      message: `Stereo correlation (${m.stereoCorrelation}) is below ${minCorr}.`,
    });
  }
  if (m.rmsDbfs < -55) {
    errors.push({ severity: 'error', code: 'SILENT_RENDER', message: `Rendered audio is effectively silent (${m.rmsDbfs} dBFS RMS).` });
  }

  return { valid: errors.length === 0, errors, warnings };
}
