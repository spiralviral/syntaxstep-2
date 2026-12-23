const { app, BrowserWindow, protocol, net, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_SCHEME = 'syntaxstep';
const APP_HOST = 'app';
const DEV_SERVER_URL = process.env.SYNTAXSTEP_DEV_URL || 'http://127.0.0.1:3000';

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      codeCache: true,
    },
  },
]);

app.setName('SYNTAXSTEP');
app.setPath('userData', path.join(app.getPath('appData'), 'SYNTAXSTEP'));

const useProductionRenderer = app.isPackaged || process.env.SYNTAXSTEP_SMOKE_TEST === '1';

let mainWindow = null;

function isLoopbackDevelopmentUrl(value) {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) &&
      ['127.0.0.1', 'localhost', '::1'].includes(url.hostname) &&
      url.port === '3000'
    );
  } catch {
    return false;
  }
}

function isAppUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === `${APP_SCHEME}:` && url.hostname === APP_HOST;
  } catch {
    return false;
  }
}

async function handleAppRequest(request) {
  try {
    const requestUrl = new URL(request.url);
    if (requestUrl.protocol !== `${APP_SCHEME}:` || requestUrl.hostname !== APP_HOST) {
      return new Response('Not found', { status: 404 });
    }

    const pathname = decodeURIComponent(requestUrl.pathname || '/');
    const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const distDirectory = path.resolve(app.getAppPath(), 'dist');
    let filePath = path.resolve(distDirectory, relativePath);

    if (filePath !== distDirectory && !filePath.startsWith(`${distDirectory}${path.sep}`)) {
      return new Response('Forbidden', { status: 403 });
    }

    const info = await fs.stat(filePath);
    if (info.isDirectory()) filePath = path.join(filePath, 'index.html');
    return net.fetch(pathToFileURL(filePath).toString());
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return new Response('Not found', { status: 404 });
    }
    console.error('[SYNTAXSTEP] Local asset request failed:', error);
    return new Response('Local asset could not be loaded', { status: 500 });
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow && mainWindow.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.session.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      const allowLocalDev = !useProductionRenderer && isLoopbackDevelopmentUrl(details.url);
      callback({ cancel: !allowLocalDev });
    }
  );

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowed = useProductionRenderer ? isAppUrl(url) : isLoopbackDevelopmentUrl(url);
    if (allowed) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  if (useProductionRenderer) {
    void mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/index.html`);
  } else {
    void mainWindow.loadURL(DEV_SERVER_URL);
  }
}

app.whenReady().then(() => {
  if (useProductionRenderer) {
    protocol.handle(APP_SCHEME, handleAppRequest);
  }

  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
