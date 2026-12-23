import { rm } from 'node:fs/promises';

await Promise.all(
  ['dist', 'release'].map((entry) => rm(entry, { recursive: true, force: true }))
);
console.log('Removed dist/ and release/.');
