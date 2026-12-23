import type { BenchmarkCorpus, BenchmarkSeedSpec } from './types';

/** Validates the golden benchmark corpus manifest structure and counts. */
export function validateBenchmarkCorpus(corpus: BenchmarkCorpus): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (corpus.schemaVersion !== 1) errors.push('Expected corpus schemaVersion 1.');
  if (!corpus.genres || corpus.genres.length === 0) {
    errors.push('Corpus must contain at least one genre.');
    return { valid: false, errors };
  }

  const seenSeeds = new Set<string>();
  for (const genre of corpus.genres) {
    if (genre.seeds.length === 0) errors.push(`Genre "${genre.genreId}" has zero seeds.`);
    for (const seed of genre.seeds) {
      if (seenSeeds.has(seed)) errors.push(`Duplicate seed ID "${seed}".`);
      seenSeeds.add(seed);
    }
    for (const fullSeed of genre.fullArrangementSeeds) {
      if (!genre.seeds.includes(fullSeed)) {
        errors.push(`Full-arrangement seed "${fullSeed}" is not in "${genre.genreId}" seed list.`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/** Flattens the corpus into an ordered list of seed specifications. */
export function listBenchmarkSeeds(corpus: BenchmarkCorpus): BenchmarkSeedSpec[] {
  const out: BenchmarkSeedSpec[] = [];
  for (const genre of corpus.genres) {
    const fullSet = new Set(genre.fullArrangementSeeds);
    for (const seed of genre.seeds) {
      out.push({
        genreId: genre.genreId,
        seed,
        includeFullArrangement: fullSet.has(seed),
      });
    }
  }
  return out;
}

export function listFullArrangementSeeds(corpus: BenchmarkCorpus): BenchmarkSeedSpec[] {
  return listBenchmarkSeeds(corpus).filter((s) => s.includeFullArrangement);
}
