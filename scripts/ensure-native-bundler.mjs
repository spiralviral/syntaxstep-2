import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);

if (process.platform !== 'win32' || process.arch !== 'x64') {
  console.log('Native toolchain check: no Windows x64 repair is needed on this platform.');
  process.exit(0);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function readPackage(name) {
  const packagePath = path.join(root, 'node_modules', name, 'package.json');
  return JSON.parse(await readFile(packagePath, 'utf8'));
}

function isBindingInstalled(name) {
  try {
    // Some native compiler packages expose only ./package.json, not a bare entry point.
    require.resolve(name + '/package.json');
    return true;
  } catch {
    try {
      require.resolve(name);
      return true;
    } catch {
      return false;
    }
  }
}

const requirements = [
  {
    name: '@rolldown/binding-win32-x64-msvc',
    parent: await readPackage('rolldown'),
    label: 'Rolldown',
  },
  {
    name: '@typescript/typescript-win32-x64',
    parent: await readPackage('typescript'),
    label: 'TypeScript',
  },
  {
    name: 'lightningcss-win32-x64-msvc',
    parent: await readPackage('lightningcss'),
    label: 'Lightning CSS',
  },
  {
    name: '@tailwindcss/oxide-win32-x64-msvc',
    parent: await readPackage('@tailwindcss/oxide'),
    label: 'Tailwind Oxide',
  },
];

const missing = requirements.filter(({ name }) => !isBindingInstalled(name));

if (missing.length === 0) {
  console.log('Native toolchain check: Windows x64 Rolldown and TypeScript bindings are installed.');
  process.exit(0);
}

const installSpecs = missing.map(({ name, parent, label }) => {
  const version = parent.optionalDependencies?.[name];
  if (!version) {
    throw new Error(`${label} does not declare its expected Windows x64 optional binding (${name}).`);
  }
  console.warn(`${label} Windows x64 native binding is missing; repairing ${name}@${version}.`);
  return `${name}@${version}`;
});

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
    ...installSpecs,
  ],
  {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  }
);

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error('Could not restore the Windows x64 native toolchain. npm exited with status ' + result.status + '.');
}

for (const { name, label } of missing) {
  if (!isBindingInstalled(name)) {
    throw new Error(`${label} native binding is still missing after npm repair: ${name}.`);
  }
}

console.log('Native toolchain check: all required Windows x64 bindings are installed and resolvable.');
