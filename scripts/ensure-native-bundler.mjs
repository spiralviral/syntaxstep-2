import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const bindingName = '@rolldown/binding-win32-x64-msvc';

if (process.platform !== 'win32' || process.arch !== 'x64') {
  console.log('Native bundler check: no Windows x64 repair is needed on this platform.');
  process.exit(0);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rolldownPackagePath = path.join(root, 'node_modules', 'rolldown', 'package.json');
const rolldownPackage = JSON.parse(await readFile(rolldownPackagePath, 'utf8'));
const bindingVersion = rolldownPackage.optionalDependencies?.[bindingName];

if (!bindingVersion) {
  console.log('Native bundler check: this Rolldown version does not declare the Windows x64 binding.');
  process.exit(0);
}

try {
  require.resolve(bindingName);
  console.log('Native bundler check: Windows x64 binding is already installed.');
  process.exit(0);
} catch {
  console.warn('Windows x64 Rolldown binding is missing after npm install; repairing the optional dependency.');
}

const result = spawnSync(
  'npm.cmd',
  [
    'install',
    '--no-save',
    '--package-lock=false',
    '--include=optional',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    bindingName + '@' + bindingVersion,
  ],
  {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  }
);

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error('Could not restore the Windows Rolldown native binding. npm exited with status ' + result.status + '.');
}

require.resolve(bindingName);
console.log('Native bundler check: Windows x64 binding installed and resolved.');
