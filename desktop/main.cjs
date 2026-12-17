'use strict';

const { app, BrowserWindow, dialog, Menu, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { onShare, runLocal } = require('./portable.cjs');

const root = path.resolve(__dirname, '..');
const origin = 'softneer://app';
const resources = new Map([
  ['/index.html', 'text/html'], ['/styles.css', 'text/css'],
  ['/src/bearings.css', 'text/css'],
  ['/src/splines.css', 'text/css'],
  ['/src/engineering.css', 'text/css'],
  ['/src/gear-design.css', 'text/css'],
  ['/src/stepped.css', 'text/css'],
  ['/src/contact.css', 'text/css'],
  ...['engine', 'hydro', 'drivetrain', 'mechanics', 'spectrum', 'cad', 'content', 'advanced', 'transmission-tools', 'models', 'machine', 'special', 'guide', 'draw', 'joint', 'assembly', 'circuit',
    'registry', 'study', 'project', 'lab', 'start', 'worker', 'geometry', 'viewport', 'glossary', 'reference', 'workbench', 'mechanism', 'kinematic-view', 'kinematic-editor', 'duty', 'bearing-picker', 'spline-picker', 'engineering', 'thermal', 'gear-design', 'stepped', 'contact', 'system', 'stations', 'app']
    .map(name => [`/src/${name}.js`, 'text/javascript'])
]);

protocol.registerSchemesAsPrivileged([{
  scheme: 'softneer',
  privileges: { standard: true, secure: true, supportFetchAPI: true }
}]);

function resource(request) {
  const url = new URL(request.url);
  const mime = resources.get(url.pathname);
  if (request.method !== 'GET' || url.hostname !== 'app' || !mime) return new Response(null, { status: 404 });
  const filename = path.join(root, url.pathname.slice(1));
  return fs.promises.readFile(filename)
    .then(bytes => new Response(bytes, {
      headers: { 'Content-Type': `${mime}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff' }
    }))
    .catch(() => new Response(null, { status: 404 }));
}

const folder = path.dirname(app.getPath('exe'));
const files = [...resources.keys()].map(file => file.slice(1));
const hint = 'Распакуйте весь архив в новую папку на локальном диске Windows с правом записи, например C:\\Softneer.';

function stop(message, error) {
  dialog.showErrorBox('Softneer', message + '\n\n' + hint + '\n\n' + error.message);
  app.exit(1);
}

let window;
function openWindow() {
  window = new BrowserWindow({
    width: 1380, height: 880, minWidth: 720, minHeight: 570, show: false,
    backgroundColor: '#f2f6fa', title: 'Softneer', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => { window = undefined; });
  window.loadURL(origin + '/index.html').catch(error => stop('Не удалось открыть интерфейс.', error));
}

function start() {
  if (process.platform === 'win32' && app.isPackaged && (onShare(folder) || onShare(root))) {
    try {
      const code = runLocal(folder, app.getPath('temp'), files, process.argv.slice(1));
      app.exit(code);
    } catch (error) {
      stop('Не удалось подготовить локальный запуск из общей папки. Проверьте свободное место во временной папке Windows.', error);
    }
    return;
  }
  const home = process.env.SOFTNEER_PORTABLE_HOME || folder;
  delete process.env.SOFTNEER_PORTABLE_HOME;
  const data = path.join(home, 'SoftneerData');
  try {
    for (const file of files) fs.accessSync(path.join(root, file), fs.constants.R_OK);
  } catch (error) {
    stop('Файл интерфейса отсутствует или недоступен.', error);
    return;
  }
  try {
    fs.mkdirSync(data, { recursive: true });
    fs.accessSync(data, fs.constants.W_OK);
    app.setPath('userData', data);
    app.setPath('sessionData', data);
  } catch (error) {
    stop('Нет доступа к папке SoftneerData.', error);
    return;
  }
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('softneer', resource);
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    session.defaultSession.on('will-download', (_event, item) => {
      item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())) });
    });
    Menu.setApplicationMenu(null);
    openWindow();
  }).catch(error => stop('Не удалось запустить Softneer.', error));
  app.on('window-all-closed', () => app.quit());
}

start();
