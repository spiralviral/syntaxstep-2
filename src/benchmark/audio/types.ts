import type { ScoreDimension } from '../types';

export type AssetStatus = 'not-rendered' | 'rendering' | 'ready' | 'failed';
export type ComparisonReviewMode = 'composition' | 'production';
export type PreviewPlaybackMode = 'excerpt-8bar' | 'full' | 'section';
export type CandidateSlot = 'A' | 'B';
export type GeneratorVersionId = 'baseline' | 'candidate';

export interface ComparisonAudioAsset {
  id: string;
  candidateId: string;
  format: 'wav';
  sampleRate: number;
  channels: number;
  bitDepth: 16 | 24;
  durationSeconds: number;
  audioBlobKey: string;
  checksum: string;
  waveformPeaks: number[];
  integratedLoudness?: number;
  truePeak?: number;
  createdAt: string;
}

export interface ComparisonCandidateState {
  candidateId: string;
  slot: CandidateSlot;
  status: AssetStatus;
  progress: number;
  error: string | null;
  asset: ComparisonAudioAsset | null;
  bpm: number;
  excerptBars: number;
  totalBars: number;
  sectionNames: Array<{ name: string; startBar: number; bars: number }>;
}

export interface HeardRange {
  startSec: number;
  endSec: number;
}

export interface ListeningCoverage {
  heardRanges: HeardRange[];
  totalPlayedSec: number;
  durationSec: number;
  coverageRatio: number;
  completed: boolean;
  replays: number;
  skipped: boolean;
}

export interface BlindAssignmentRecord {
  sessionId: string;
  seed: string;
  genreId: string;
  /** Hidden mapping — never displayed in the UI until assessment is submitted. */
  aVersion: GeneratorVersionId;
  bVersion: GeneratorVersionId;
  revealed: boolean;
}

export interface ComparisonAssessmentEntry {
  sessionId: string;
  seed: string;
  genreId: string;
  listenerId: string;
  reviewMode: ComparisonReviewMode;
  scoresA: Record<ScoreDimension, number>;
  scoresB: Record<ScoreDimension, number>;
  preference: 'A' | 'B' | 'tie';
  notes: string;
  submittedAt: string;
  listeningA: ListeningCoverage;
  listeningB: ListeningCoverage;
}

export interface ComparisonSessionRecord {
  schemaVersion: 1;
  sessionId: string;
  genreId: string;
  seed: string;
  playbackMode: PreviewPlaybackMode;
  excerptBars: number;
  reviewMode: ComparisonReviewMode;
  createdAt: string;
  updatedAt: string;
  blind: BlindAssignmentRecord;
  assetA: ComparisonAudioAsset | null;
  assetB: ComparisonAudioAsset | null;
  listeningA: ListeningCoverage;
  listeningB: ListeningCoverage;
  assessment: ComparisonAssessmentEntry | null;
}

export interface RenderProgressInfo {
  fraction: number;
  stage: string;
}
