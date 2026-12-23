import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { applySeedToPatch, clonePatch, GENRE_PRESETS } from '../src/data/presets';
import { ALL_CHANNELS } from '../src/data/constants';

interface CorpusGenre {
  id: string;
  startingPresetId: string;
  seedIds: string[];
}

const corpus = JSON.parse(
  readFileSync(resolve(process.cwd(), 'benchmarks/seed-quality/corpus.seed-lab.v1.json'), 'utf8')
) as { genres: CorpusGenre[] };

const report: Array<{ genre: string; seeds: number; distinct: number; kickRange: [number, number]; hatRange: [number, number] }> = [];

for (const entry of corpus.genres) {
  const startingPreset = GENRE_PRESETS.find((preset) => preset.id === entry.startingPresetId);
  assert.ok(startingPreset, `Missing benchmark starting preset ${entry.startingPresetId}`);

  const generated = entry.seedIds.map((seed) =>
    applySeedToPatch(clonePatch(startingPreset), seed, false, true)
  );
  const signatures = new Set<string>();
  const kickCounts: number[] = [];
  const hatCounts: number[] = [];

  for (const patch of generated) {
    assert.equal(patch.genre, entry.id);
    assert.equal(patch.seed, entry.seedIds[generated.indexOf(patch)]);
    assert.equal(patch.stepCount, 32, `${entry.id} benchmark must use a two-bar phrase cycle`);
    for (const channel of ALL_CHANNELS) {
      assert.equal(patch.patterns[channel].length, 32, `${entry.id}/${channel} pattern length`);
      for (const cell of patch.patterns[channel]) {
        assert.ok(cell.velocity >= 0.18 && cell.velocity <= 1, `${entry.id}/${channel} velocity range`);
        assert.ok(cell.ratioIndex >= 0 && cell.ratioIndex < patch.intervalRatios.length);
      }
    }

    const kickCount = patch.patterns.sub.filter((cell) => cell.active).length;
    const hatCount = patch.patterns.tone.filter((cell) => cell.active).length;
    assert.ok(kickCount >= 2 && kickCount <= 12, `${entry.id} has unreasonable two-bar kick density: ${kickCount}`);
    assert.ok(hatCount >= 4 && hatCount <= 24, `${entry.id} has unreasonable two-bar hat density: ${hatCount}`);
    kickCounts.push(kickCount);
    hatCounts.push(hatCount);

    // Ignore velocity-only differences: uniqueness requires audible event/pitch/ratchet changes.
    const signature = ['sub', 'click', 'tone', 'noise', 'byte', 'perc', 'lead', 'arp', 'sfx', 'grain']
      .map((channel) => patch.patterns[channel as keyof typeof patch.patterns]
        .map((cell, step) => cell.active ? `${step}:${cell.ratioIndex}:${cell.ratchet}` : '')
        .filter(Boolean).join(','))
      .join('|');
    signatures.add(signature);
  }

  const distinct = signatures.size;
  assert.ok(
    distinct >= Math.min(16, entry.seedIds.length),
    `${entry.id} only produced ${distinct}/${entry.seedIds.length} structurally distinct seed grooves.`
  );
  report.push({
    genre: entry.id,
    seeds: generated.length,
    distinct,
    kickRange: [Math.min(...kickCounts), Math.max(...kickCounts)],
    hatRange: [Math.min(...hatCounts), Math.max(...hatCounts)],
  });
}

process.stdout.write(`Seed corpus groove structure check passed: ${JSON.stringify(report)}\n`);
