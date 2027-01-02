import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const LIMIT = 500;
const REVIEW_THRESHOLD = 400;
const REPORT_LIMIT = 10;
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.scss', '.html', '.json', '.yml', '.yaml']);
const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', '.vite', 'build']);
const GENERATED_LINE_HEAVY_MANIFESTS = new Set([
  'benchmarks/seed-quality/corpus.v1.json',
  'benchmarks/seed-quality/corpus.seed-lab.v1.json',
]);
const root = process.cwd();
const inspected = [];

async function inspect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) await inspect(join(directory, entry.name));
      continue;
    }
    if (!entry.isFile()) continue;
    if (/^package-lock(?:\..+)?\.json$/i.test(entry.name)) continue;
    const file = join(directory, entry.name);
    const extension = entry.name.slice(entry.name.lastIndexOf('.'));
    if (!EXTENSIONS.has(extension)) continue;
    const relativePath = relative(root, file).split(sep).join('/');
    if (GENERATED_LINE_HEAVY_MANIFESTS.has(relativePath)) continue;
    const content = await readFile(file, 'utf8');
    const lines = content.split(/\r?\n/);
    if (lines.at(-1) === '') lines.pop();
    inspected.push({ file: relativePath, lines: lines.length });
  }
}

function printLargestFiles() {
  const largest = [...inspected]
    .sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file))
    .slice(0, REPORT_LIMIT);
  const review = largest.filter((item) => item.lines >= REVIEW_THRESHOLD);

  if (review.length === 0) return;
  process.stdout.write('Largest files to keep an eye on:\n');
  for (const item of review) {
    process.stdout.write(`  ${item.lines}/${LIMIT}  ${item.file}\n`);
  }
}

await inspect(root);
inspected.sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));

const oversized = inspected.filter((item) => item.lines > LIMIT);
if (oversized.length > 0) {
  for (const item of oversized) {
    process.stderr.write(`FAIL ${item.file}: ${item.lines} lines (limit ${LIMIT})\n`);
  }
  process.stderr.write(`Inspected ${inspected.length} source/config files.\n`);
  printLargestFiles();
  process.exitCode = 1;
} else {
  const largest = inspected[0];
  const maximum = largest ? `${largest.lines} lines in ${largest.file}` : 'no eligible files';
  process.stdout.write(`Line-count check passed: ${inspected.length} source/config files; largest is ${maximum} (limit ${LIMIT}).\n`);
  printLargestFiles();
}
