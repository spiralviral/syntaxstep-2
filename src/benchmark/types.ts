import type { AudioMeteringReport } from '../audio/processing/metering';

export type ScoreDimension =
  | 'groove'
  | 'arrangement'
  | 'harmony'
  | 'melody'
  | 'transitions'
  | 'genreIdentity'
  | 'soundDesign'
  | 'production';

export const SCORE_DIMENSIONS: ScoreDimension[] = [
  'groove',
  'arrangement',
  'harmony',
  'melody',
  'transitions',
  'genreIdentity',
  'soundDesign',
  'production',
];

export interface BenchmarkGenreSpec {
  genreId: string;
  label: string;
  prefix: string;
  seeds: string[];
  fullArrangementSeeds: string[];
}

export interface BenchmarkCorpus {
  schemaVersion: 1;
  corpusId: string;
  baselineCommit: string;
  conditions: {
    genreLocked: boolean;
    bpmLocked: boolean;
    kitLockPreserved: boolean;
    excerptBars: number;
    fullArrangementPerGenre: number;
    sampleRate: number;
    bitDepth: 16 | 24;
    truePeakCeilingDbtp: number;
  };
  genres: BenchmarkGenreSpec[];
}

export interface BenchmarkSeedSpec {
  genreId: string;
  seed: string;
  includeFullArrangement: boolean;
}

export interface BenchmarkRunArtifact {
  genreId: string;
  seed: string;
  kind: 'excerpt' | 'full';
  path: string;
  sha256: string;
  durationSec: number;
  bpm: number;
  kit: string;
}

export interface BenchmarkManifest {
  schemaVersion: 1;
  runId: string;
  corpusId: string;
  generatorVersion: string;
  commit: string;
  createdAt: string;
  sampleRate: number;
  bitDepth: 16 | 24;
  artifacts: BenchmarkRunArtifact[];
}

export interface AudioQualityReport {
  passed: boolean;
  failures: string[];
  warnings: string[];
  metering: AudioMeteringReport;
  nonFiniteSamples: number;
  integratedLufs: number;
  loudnessRangeLu: number;
  monoLossDb: number;
  longestSilenceSec: number;
}

export interface MusicalDiagnosticWarning {
  category: 'rhythm' | 'harmony' | 'motif' | 'arrangement';
  code: string;
  message: string;
}

/** Structural diagnostic summary only — never pretends to score subjective taste. */
export interface MusicalDiagnosticsReport {
  genreId: string;
  seed: string;
  warnings: MusicalDiagnosticWarning[];
  metrics: {
    kickPerBar: number;
    snarePerBar: number;
    uniqueBarRatio: number;
    outOfScaleNotes: number;
    avgVoiceLeadingCost: number;
    bassChordToneRatio: number;
    arpChordToneRatio: number;
    motifNotes: number;
    sectionCount: number;
    energyRange: number;
    secondPeakDeveloped: boolean;
  };
}

export interface BlindScoreEntry {
  seed: string;
  genreId: string;
  listenerId: string;
  scores: Record<ScoreDimension, number>;
  overall: number;
  comments: string;
}

export interface BlindAbPair {
  pairId: string;
  seed: string;
  genreId: string;
  trackA: { label: 'A'; refPath: string };
  trackB: { label: 'B'; refPath: string };
  /** Hidden mapping revealed strictly after the assessment is recorded. */
  secret: {
    aIsCandidate: boolean;
    baselineRunId: string;
    candidateRunId: string;
  };
}

export interface BlindAbVerdict {
  pairId: string;
  choice: 'A' | 'B' | 'tie';
  listenerId: string;
  notes?: string;
}

export interface GenreScoreSummary {
  genreId: string;
  count: number;
  uniqueSeedCount: number;
  seedsAtOrAbove3_5: number;
  medians: Record<ScoreDimension, number>;
}

export interface ComparisonReport {
  baselineRunId: string;
  candidateRunId: string;
  totalPairs: number;
  candidateWins: number;
  candidateLosses: number;
  ties: number;
  winRate: number;
  byGenre: Record<string, { wins: number; losses: number; ties: number; winRate: number; meets60PctGate: boolean }>;
  improvedSeeds: string[];
  regressedSeeds: string[];
}

export interface ReleaseGateReport {
  automatedTechnicalPassed: boolean;
  humanReviewCompleted: boolean;
  humanTargetsPassed: boolean;
  overallReleaseReady: boolean;
  reasons: string[];
}
