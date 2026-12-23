import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

interface GenreCorpus {
  id: string;
  startingPresetId: string;
  seedIds: string[];
  fullArrangementSeedIds: string[];
}

interface SeedCorpus {
  schemaVersion: number;
  corpusId: string;
  baseline: {
    commit: string;
    status: string;
    audioCaptured: boolean;
  };
  generation: {
    genreLock: boolean;
    bpmLock: boolean;
    kitLock: string;
  };
  excerpts: {
    grooveBars: number;
    fullArrangementSeedsPerGenre: number;
    fullArrangementSelection: string;
  };
  genres: GenreCorpus[];
}

const corpus = JSON.parse(
  readFileSync('benchmarks/seed-quality/corpus.seed-lab.v1.json', 'utf8')
) as SeedCorpus;

assert.equal(corpus.schemaVersion, 1);
assert.equal(corpus.corpusId, 'syntaxstep-seed-quality-v2-34genre');
assert.equal(corpus.baseline.commit, 'e621fbfed0d94205e1fa7b45bccd0b9adf66f587');
assert.equal(corpus.baseline.status, 'pending-audio-capture');
assert.equal(corpus.baseline.audioCaptured, false);
assert.equal(corpus.generation.genreLock, true);
assert.equal(corpus.generation.bpmLock, false);
assert.equal(corpus.excerpts.grooveBars, 8);
assert.equal(corpus.excerpts.fullArrangementSeedsPerGenre, 2);
assert.equal(corpus.excerpts.fullArrangementSelection, 'first-and-eleventh-seeds-in-each-genre');

const expectedGenres = ['two-step','juke','ukg','bass-music','breaks','breakbeat','hip-hop','g-funk','trap','drill','dnb','braindance','neurofunk','breakcore','techno','psytrance','darkpsy','psycore','forest-psy','trance','house','electronic','dubstep','phonk','vaporwave','lofi','noise','acid-house','synthpop','hyperpop','experimental-hip-hop','industrial-hip-hop','acid-electro','lofi-house'];
assert.deepEqual(corpus.genres.map((genre) => genre.id), expectedGenres);

const allSeeds = corpus.genres.flatMap((genre) => genre.seedIds);
assert.equal(allSeeds.length, 680);
assert.equal(new Set(allSeeds).size, 680, 'Seed IDs must be unique.');

for (const genre of corpus.genres) {
  assert.equal(genre.startingPresetId, `${genre.id}-01`);
  assert.equal(genre.seedIds.length, 20);
  assert.equal(genre.fullArrangementSeedIds.length, 2);
  assert.deepEqual(
    genre.fullArrangementSeedIds,
    [genre.seedIds[0], genre.seedIds[10]],
    `${genre.id} full-arrangement seeds must be seeds 001 and 011.`
  );
  for (const seedId of genre.seedIds) {
    assert.match(seedId, /^P0-[A-Z]+-\d{3}$/);
  }
}

process.stdout.write(
  'Seed quality corpus manifest passed (680 seeds, 34 genres). Audio baseline remains uncaptured.\n'
);
