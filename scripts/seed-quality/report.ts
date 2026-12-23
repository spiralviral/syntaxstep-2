import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AudioQualityReport, MusicalDiagnosticsReport, ReleaseGateReport } from '../../src/benchmark/types';
import { ensureDir, resolveRunDir } from './manifest';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStaticHtmlReport(data: {
  runId: string;
  gates: ReleaseGateReport;
  audioCount: number;
  audioFailed: number;
  warningCount: number;
  genres: string[];
}): string {
  const statusLabel = data.gates.overallReleaseReady
    ? 'RELEASE READY'
    : data.gates.automatedTechnicalPassed
    ? 'AUTOMATED PASS — HUMAN REVIEW PENDING'
    : 'FAILED TECHNICAL GATES';

  const reasonsHtml = data.gates.reasons
    .map((r) => `<li>${escapeHtml(r)}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SYNTAXSTEP Seed Quality Report — ${escapeHtml(data.runId)}</title>
<style>
  body { background: #000000; color: #FFFFFF; font-family: monospace; margin: 24px; line-height: 1.5; }
  h1, h2 { border-bottom: 1px solid #FFFFFF; padding-bottom: 6px; letter-spacing: 0.08em; }
  .badge { display: inline-block; padding: 4px 10px; background: #FF0000; color: #000000; font-weight: bold; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(140px, 1fr)); gap: 12px; margin: 16px 0; }
  .card { border: 1px solid #FFFFFF; padding: 12px; }
</style>
</head>
<body>
  <h1>SYNTAXSTEP SEED QUALITY LAB</h1>
  <p>Run: <strong>${escapeHtml(data.runId)}</strong> — <span class="badge">${escapeHtml(statusLabel)}</span></p>
  <div class="grid">
    <div class="card"><div>Audio Checked</div><strong>${data.audioCount}</strong></div>
    <div class="card"><div>Technical Failures</div><strong>${data.audioFailed}</strong></div>
    <div class="card"><div>Diagnostic Warnings</div><strong>${data.warningCount}</strong></div>
    <div class="card"><div>Genres</div><strong>${escapeHtml(data.genres.join(', '))}</strong></div>
  </div>
  <h2>Gate Notes</h2>
  <ul>${reasonsHtml || '<li>All gates satisfied.</li>'}</ul>
</body>
</html>`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runDir = resolveRunDir(process.argv[2]);
  const analysisPath = join(runDir, 'analysis.json');
  if (!existsSync(analysisPath)) {
    throw new Error(`Missing ${analysisPath}. Run npm run benchmark:analyze first.`);
  }
  const parsed = JSON.parse(readFileSync(analysisPath, 'utf8')) as {
    audioReports: Array<{ genreId: string; seed: string; report: AudioQualityReport }>;
    musicalReports: MusicalDiagnosticsReport[];
    gates: ReleaseGateReport;
  };
  const html = buildStaticHtmlReport({
    runId: process.argv[2] || 'latest',
    gates: parsed.gates,
    audioCount: parsed.audioReports.length,
    audioFailed: parsed.audioReports.filter((a) => !a.report.passed).length,
    warningCount: parsed.musicalReports.reduce((sum, m) => sum + m.warnings.length, 0),
    genres: Array.from(new Set(parsed.audioReports.map((a) => a.genreId))),
  });
  const outPath = join(runDir, 'report.html');
  ensureDir(outPath);
  writeFileSync(outPath, html, 'utf8');
  process.stdout.write(`Wrote static HTML quality report -> ${outPath}\n`);
}
