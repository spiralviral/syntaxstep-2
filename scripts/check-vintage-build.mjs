import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const assetDir = join(process.cwd(), 'dist', 'assets');
const files = await readdir(assetDir);
const cssFiles = files.filter((file) => file.endsWith('.css'));
if (cssFiles.length === 0) {
  throw new Error('No production CSS bundle found in dist/assets.');
}

const css = (await Promise.all(cssFiles.map((file) => readFile(join(assetDir, file), 'utf8')))).join('\n');
const required = [
  '.vintage-console',
  '.vintage-rack-section',
  '.vintage-knob--bakelite',
  '.vintage-toggle__lever',
  '.vintage-push__cap',
  '.vintage-fader__input',
  '.vintage-vu',
  '.vintage-led-meter',
  '.vintage-toggle__status-lamp',
  '.vintage-matrix-summary',
];
const missing = required.filter((selector) => !css.includes(selector));
if (missing.length > 0) {
  throw new Error(`Vintage controls missing from production CSS: ${missing.join(', ')}`);
}

process.stdout.write(`Production CSS contains all ${required.length} vintage hardware selectors.\n`);
