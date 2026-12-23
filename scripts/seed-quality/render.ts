import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FullSongBundle } from '../../src/composer/arrangement';
import { renderTimelineOffline } from '../../src/audio/render/offlineRenderer';
import { encodeWavPcm } from '../../src/audio/render/wavEncoder';
import { loadSampleBankFromDisk } from './sampleBank';
import { ensureDir, loadCorpus, readManifest, resolveRunDir, sha256Buffer, writeManifest } from './manifest';

const corpus = loadCorpus();
const runDir = resolveRunDir(process.argv[2]);
const manifest = readManifest(runDir);
const sampleBank = loadSampleBankFromDisk();
const updatedArtifacts = [];

for (const art of manifest.artifacts) {
  const song = JSON.parse(readFileSync(join(runDir, art.path), 'utf8')) as FullSongBundle;
  const barSec = (60 / song.timeline.bpm) * song.timeline.meter.beatsPerBar;
  const excerptMaxSec = barSec * corpus.conditions.excerptBars;

  const excerpt = renderTimelineOffline(song.timeline, {
    sampleRate: corpus.conditions.sampleRate,
    maxDurationSec: excerptMaxSec,
    tailSec: 1.0,
    seed: art.seed,
    sampleBank,
  });
  const excerptWav = encodeWavPcm(excerpt.left, excerpt.right, {
    sampleRate: corpus.conditions.sampleRate,
    bitDepth: corpus.conditions.bitDepth,
  });
  const excerptRel = join('audio', art.genreId, `${art.seed}.excerpt.wav`);
  ensureDir(join(runDir, excerptRel));
  writeFileSync(join(runDir, excerptRel), excerptWav);

  updatedArtifacts.push({
    ...art,
    kind: 'excerpt' as const,
    path: excerptRel,
    sha256: sha256Buffer(excerptWav),
    durationSec: excerpt.durationSec,
  });

  if (art.kind === 'full') {
    const full = renderTimelineOffline(song.timeline, {
      sampleRate: corpus.conditions.sampleRate,
      tailSec: 2.0,
      seed: art.seed,
      sampleBank,
    });
    const fullWav = encodeWavPcm(full.left, full.right, {
      sampleRate: corpus.conditions.sampleRate,
      bitDepth: corpus.conditions.bitDepth,
    });
    const fullRel = join('audio', art.genreId, `${art.seed}.full.wav`);
    ensureDir(join(runDir, fullRel));
    writeFileSync(join(runDir, fullRel), fullWav);
    updatedArtifacts.push({
      ...art,
      kind: 'full' as const,
      path: fullRel,
      sha256: sha256Buffer(fullWav),
      durationSec: full.durationSec,
    });
  }
}

writeManifest(runDir, { ...manifest, artifacts: updatedArtifacts });
process.stdout.write(`Rendered ${updatedArtifacts.length} WAV artifacts under ${runDir}/audio\n`);
