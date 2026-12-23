import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(absolute));
    else if (entry.isFile()) files.push(absolute);
  }
  return files;
}

try {
  await stat(path.join(dist, 'index.html'));
} catch {
  console.error('Offline build check failed: dist/index.html is missing. Run npm run build first.');
  process.exit(1);
}

const files = await walk(dist);
const html = await readFile(path.join(dist, 'index.html'), 'utf8');
const failures = [];

if (/(?:src|href)\\s*=\\s*["'](?:https?:)?\\/\\//i.test(html)) {
  failures.push('The production HTML references a remote script, stylesheet, or asset.');
}

const assetAttributes = [...html.matchAll(/(?:src|href)\\s*=\\s*["']([^"']+)["']/gi)];
for (const match of assetAttributes) {
  const value = match[1];
  if (/^(?:https?:)?\\/\\//i.test(value)) continue;
  if (/^(?:data:|blob:|#|mailto:)/i.test(value)) continue;
  const pathname = new URL(value, 'file:///syntaxstep/index.html').pathname;
  const target = path.resolve(dist, `.${decodeURIComponent(pathname)}`);
  if (target !== dist && !target.startsWith(`${dist}${path.sep}`)) {
    failures.push(`An HTML asset escapes the dist directory: ${value}`);
    continue;
  }
  try {
    await stat(target);
  } catch {
    failures.push(`A referenced production asset is missing: ${value}`);
  }
}

for (const file of files) {
  const extension = path.extname(file).toLowerCase();
  if (extension === '.css') {
    const css = await readFile(file, 'utf8');
    if (/@import\\s+(?:url\\()?\\s*["']?https?:/i.test(css) || /url\\(\\s*["']?https?:/i.test(css)) {
      failures.push(`A stylesheet still imports a remote resource: ${path.relative(dist, file)}`);
    }
  }

  if (extension === '.js' || extension === '.mjs') {
    const source = await readFile(file, 'utf8');
    const remoteCalls = [
      /\\bfetch\\s*\\(\\s*['\x22`]https?:\\/\\//i,
      /\\bnew\\s+WebSocket\\s*\\(\\s*['\x22`]wss?:\\/\\//i,
      /\\bnew\\s+EventSource\\s*\\(\\s*['\x22`]https?:\\/\\//i,
    ];
    if (remoteCalls.some((pattern) => pattern.test(source))) {
      failures.push(`A bundled script contains a hard-coded remote network request: ${path.relative(dist, file)}`);
    }
  }
}

if (failures.length) {
  console.error('Offline build check failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Offline build check passed: ${files.length} production assets, no remote HTML/CSS assets or hard-coded remote fetches.`);
