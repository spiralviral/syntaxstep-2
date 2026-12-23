import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteCli = require.resolve('vite/bin/vite.js');
const electronBinary = require('electron');
const devUrl = 'http://127.0.0.1:3000';

const vite = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', '3000', '--strictPort'], {
  cwd: root,
  stdio: 'inherit',
});
let electron = null;
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (electron && !electron.killed) electron.kill();
  if (!vite.killed) vite.kill();
  process.exitCode = code;
}

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
vite.on('error', (error) => {
  console.error('Could not start the local Vite server:', error);
  stop(1);
});
vite.on('exit', (code) => {
  if (!stopping) stop(code ?? 1);
});

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (vite.exitCode !== null) throw new Error('Vite exited before becoming ready.');
    try {
      const response = await fetch(devUrl);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // The development server is still starting.
    }
    await delay(250);
  }

  if (!ready) throw new Error('Vite did not become ready at http://127.0.0.1:3000.');
  electron = spawn(electronBinary, ['.'], {
    cwd: root,
    env: { ...process.env, SYNTAXSTEP_DEV_URL: devUrl },
    stdio: 'inherit',
  });
  electron.on('error', (error) => {
    console.error('Could not launch the Electron desktop window:', error);
    stop(1);
  });
  electron.on('exit', (code) => stop(code ?? 0));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  stop(1);
}
