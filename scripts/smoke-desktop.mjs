import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const executablePath = process.env.SYNTAXSTEP_EXE || path.join(root, 'release', 'win-unpacked', 'SYNTAXSTEP.exe');
const persistenceKey = 'syntaxstep_desktop_smoke_persistence';
const persistenceValue = 'local-profile-survives-relaunch';
const externalRequests = [];

await stat(executablePath);

async function launchPackagedApp() {
  const app = await electron.launch({
    executablePath,
    args: [],
    timeout: 45000,
  });
  const window = await app.firstWindow();
  window.on('request', (request) => {
    if (/^(?:https?:|wss?:)/i.test(request.url())) {
      externalRequests.push(request.url());
    }
  });
  await window.waitForLoadState('domcontentloaded');
  await window.locator('#root > *').first().waitFor({ state: 'visible', timeout: 45000 });
  return { app, window };
}

let app;
try {
  const first = await launchPackagedApp();
  app = first.app;

  const state = await first.window.evaluate(() => ({
    protocol: window.location.protocol,
    title: document.title,
    isDesktop: window.syntaxstepDesktop?.isDesktop === true,
    isSecureContext: window.isSecureContext,
    hasVideoStudioSwitcher: /VIDEO STUDIO/.test(document.body.innerText),
    hasOpfs: typeof navigator.storage?.getDirectory === 'function',
  }));

  assert.equal(state.protocol, 'syntaxstep:', 'The installed renderer must load from the local secure app protocol.');
  assert.equal(state.isDesktop, true, 'The isolated desktop preload must be available.');
  assert.equal(state.isSecureContext, true, 'The local app origin must be a secure context.');
  assert.equal(state.hasOpfs, true, 'OPFS must be available for large local video exports.');
  assert.match(state.title, /SYNTAXSTEP/i, 'The production application title must load.');
  assert.equal(state.hasVideoStudioSwitcher, true, 'The default Video Studio UI must render.');

  const opfsWriteWorked = await first.window.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const fileName = 'syntaxstep-desktop-smoke.tmp';
    const file = await root.getFileHandle(fileName, { create: true });
    const writer = await file.createWritable();
    await writer.write('local-opfs-ok');
    await writer.close();
    const contents = await (await file.getFile()).text();
    await root.removeEntry(fileName);
    return contents === 'local-opfs-ok';
  });
  assert.equal(opfsWriteWorked, true, 'OPFS must support an actual local write/read/delete cycle.');

  await first.window.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: persistenceKey,
    value: persistenceValue,
  });
  await first.window.waitForTimeout(750);
  assert.deepEqual(externalRequests, [], 'The packaged renderer must not request remote HTTP or WebSocket resources.');
  await first.app.close();
  app = undefined;

  const second = await launchPackagedApp();
  app = second.app;
  const persisted = await second.window.evaluate((key) => localStorage.getItem(key), persistenceKey);
  assert.equal(persisted, persistenceValue, 'Local project/session storage must survive closing and relaunching the app.');
  await second.window.evaluate((key) => localStorage.removeItem(key), persistenceKey);
  await second.app.close();
  app = undefined;
  assert.deepEqual(externalRequests, [], 'The packaged renderer must not request remote HTTP or WebSocket resources after relaunch.');

  console.log('Windows desktop smoke test passed: packaged EXE launched without Vite, secure local assets loaded, OPFS writes worked, local storage survived relaunch, and no remote requests occurred.');
} finally {
  if (app) await app.close();
}
