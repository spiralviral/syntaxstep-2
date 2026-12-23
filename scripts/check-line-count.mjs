import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const LIMIT = 500;
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.css', '.scss', '.html', '.json', '.yml', '.yaml']);
const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', '.vite', 'build']);
const IGNORED_FILES = new Set(['package-lock.json']);
const root = process.cwd();
const oversized = [];

async function inspect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) await inspect(join(directory, entry.name));
      continue;
    }
    if (!entry.isFile() || IGNORED_FILES.has(entry.name)) continue;
    const file = join(directory, entry.name);
    const extension = entry.name.slice(entry.name.lastIndexOf('.'));
    if (!EXTENSIONS.has(extension)) continue;
    const content = await readFile(file, 'utf8');
    const lines = content.split(/\r?\n/);
    if (lines.at(-1) === '') lines.pop();
    if (lines.length > LIMIT) oversized.push({ file: relative(root, file), lines: lines.length });
  }
}

await inspect(root);
if (oversized.length > 0) {
  for (const item of oversized) process.stderr.write(`FAIL ${item.file}: ${item.lines} lines (limit ${LIMIT})\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Line-count check passed: every source/config file is at or below ${LIMIT} lines.\n`);
}
