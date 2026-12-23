import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const externalRequests = [];
let desktopApp;

try {
  desktopApp = await electron.launch({
    args: [root],
    env: {
      ...process.env,
      SYNTAXSTEP_SMOKE_TEST: '1',
    },
    timeout: 45000,
  });

  const window = await desktopApp.firstWindow();
  window.on('request', (request) => {
    if (/^(?:https?:|wss?:)/i.test(request.url())) {
      externalRequests.push(request.url());
    }
  });

  await window.waitForLoadState('domcontentloaded');
  await window.locator('#root > *').first().waitFor({ state: 'visible', timeout: 45000 });

  const state = await window.evaluate(() => ({
    protocol: window.location.protocol,
    title: document.title,
    isDesktop: window.syntaxstepDesktop?.isDesktop === true,
    hasStageNavigation: /Stage/.test(document.body.innerText),
  }));

  assert.equal(state.protocol, 'syntaxstep:', 'The production renderer must load from the local secure app protocol.');
  assert.equal(state.isDesktop, true, 'The isolated desktop preload must be available.');
  assert.match(state.title, /SYNTAXSTEP/i, 'The production application title must load.');
  assert.equal(state.hasStageNavigation, true, 'The real studio UI must render.');

  await window.waitForTimeout(750);
  assert.deepEqual(externalRequests, [], 'The production renderer must not request remote HTTP or WebSocket resources.');

  console.log('Desktop smoke test passed: bundled renderer launched without Vite, loaded from syntaxstep://, and made no remote requests.');
} finally {
  if (desktopApp) await desktopApp.close();
}
