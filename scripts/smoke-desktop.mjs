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
  const app = await electron.launch({ executablePath, args: [], timeout: 45000 });
  const window = await app.firstWindow();
  window.on('request', (request) => {
    if (/^(?:https?:|wss?:)/i.test(request.url())) externalRequests.push(request.url());
  });
  await window.waitForLoadState('domcontentloaded');
  await window.locator('#root > *').first().waitFor({ state: 'visible', timeout: 45000 });
  return { app, window };
}

async function inspectExportedMp4(window) {
  const panel = window.locator('.vintage-export-panel');
  await panel.getByRole('button', { name: '1080p', exact: true }).click();
  await panel.getByRole('button', { name: '30', exact: true }).click();
  await panel.getByRole('button', { name: '8s', exact: true }).click();
  await panel.getByRole('button', { name: 'Export 30fps', exact: true }).click();
  await panel.getByText(/^Capture pass/).waitFor({ state: 'visible', timeout: 15000 });
  await panel.getByText(/^Ready ·/).waitFor({ state: 'visible', timeout: 240000 });
  const result = await window.evaluate(async () => {
    const link = document.querySelector('.vintage-export-panel a[download$=".mp4"]');
    if (!(link instanceof HTMLAnchorElement) || !link.href) throw new Error('MP4 download link was not created.');
    const response = await fetch(link.href);
    if (!response.ok) throw new Error(`Could not read MP4 blob: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const boxes = (start, end) => {
      const found = [];
      let offset = start;
      while (offset + 8 <= end) {
        const size32 = view.getUint32(offset);
        const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
        let size = size32, header = 8;
        if (size32 === 1) { size = Number(view.getBigUint64(offset + 8)); header = 16; }
        else if (size32 === 0) size = end - offset;
        if (size < header || offset + size > end) throw new Error(`Invalid MP4 box: ${type}`);
        found.push({ type, payload: offset + header, end: offset + size });
        offset += size;
      }
      return found;
    };
    const top = boxes(0, bytes.length);
    const moov = top.find((box) => box.type === 'moov');
    if (!top.some((box) => box.type === 'ftyp') || !top.some((box) => box.type === 'mdat') || !moov) {
      throw new Error('MP4 is missing ftyp, moov or mdat.');
    }
    const handlers = boxes(moov.payload, moov.end).filter((box) => box.type === 'trak')
      .map((track) => boxes(track.payload, track.end).find((box) => box.type === 'mdia'))
      .filter(Boolean).map((media) => boxes(media.payload, media.end).find((box) => box.type === 'hdlr'))
      .filter(Boolean).map((handler) => String.fromCharCode(...bytes.subarray(handler.payload + 8, handler.payload + 12)));
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const metadata = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Exported MP4 did not decode its first video frame.')), 20000);
      video.onloadeddata = () => {
        clearTimeout(timeout);
        resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration, readyState: video.readyState });
      };
      video.onerror = () => { clearTimeout(timeout); reject(new Error('Chromium could not decode the exported MP4.')); };
      video.src = link.href;
      video.load();
    });
    video.pause();
    video.removeAttribute('src');
    video.load();
    return { bytes: bytes.length, handlers, metadata, readyText: document.querySelector('.vintage-export-panel')?.innerText ?? '' };
  });
  assert.ok(result.bytes > 4096, 'MP4 must contain encoded media data.');
  assert.ok(result.handlers.includes('vide'), 'MP4 must contain a video track.');
  assert.ok(result.handlers.includes('soun'), 'MP4 must contain a real audio track.');
  assert.deepEqual([result.metadata.width, result.metadata.height], [1920, 1080]);
  assert.ok(result.metadata.duration >= 7.9 && result.metadata.duration <= 8.1, 'MP4 duration must be 8 seconds.');
  assert.match(result.readyText, /(AAC|Opus)/i, 'The UI must report its encoded audio codec.');
  return result;
}

let app;
try {
  const first = await launchPackagedApp();
  app = first.app;
  const state = await first.window.evaluate(() => ({
    protocol: location.protocol,
    title: document.title,
    desktop: window.syntaxstepDesktop?.isDesktop === true,
    secure: isSecureContext,
    hasVideoStudio: /VIDEO STUDIO/.test(document.body.innerText),
    hasOpfs: typeof navigator.storage?.getDirectory === 'function',
  }));
  assert.equal(state.protocol, 'syntaxstep:');
  assert.equal(state.desktop, true);
  assert.equal(state.secure, true);
  assert.equal(state.hasOpfs, true);
  assert.match(state.title, /SYNTAXSTEP/i);
  assert.equal(state.hasVideoStudio, true);
  const opfs = await first.window.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const name = 'syntaxstep-desktop-smoke.tmp';
    const handle = await root.getFileHandle(name, { create: true });
    const writer = await handle.createWritable();
    await writer.write('local-opfs-ok');
    await writer.close();
    const valid = await (await handle.getFile()).text() === 'local-opfs-ok';
    await root.removeEntry(name);
    return valid;
  });
  assert.equal(opfs, true, 'OPFS write/read/delete must work.');
  await first.window.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: persistenceKey, value: persistenceValue });
  await first.window.waitForTimeout(750);
  assert.deepEqual(externalRequests, []);
  await first.app.close();
  app = undefined;

  const second = await launchPackagedApp();
  app = second.app;
  assert.equal(await second.window.evaluate((key) => localStorage.getItem(key), persistenceKey), persistenceValue,
    'Local storage must survive app relaunch.');
  await second.window.evaluate((key) => localStorage.removeItem(key), persistenceKey);
  const mp4 = await inspectExportedMp4(second.window);
  assert.deepEqual(externalRequests, [], 'Packaged export must make no remote requests.');
  await second.app.close();
  app = undefined;
  console.log(`Windows desktop release smoke passed: secure launch, OPFS, relaunch persistence, offline operation, and real MP4 (${(mp4.bytes / 1048576).toFixed(1)} MB; ${mp4.metadata.width}x${mp4.metadata.height}; ${mp4.metadata.duration.toFixed(2)}s; ${mp4.handlers.join('+')} tracks).`);
} finally {
  if (app) await app.close();
}
