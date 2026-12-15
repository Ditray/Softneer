'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

// Parallels exposes the same share as a UNC path, a drive letter and C:\Mac.
function sharedPath(name) {
  const file = name.replaceAll('/', '\\');
  if (/^\\\\[?]\\UNC\\/i.test(file)) return true;
  const normalized = file.replace(/^\\\\[?]\\/, '');
  return normalized.startsWith('\\\\') || /^[a-z]:\\Mac\\(?:Home|AllFiles)(?:\\|$)/i.test(normalized);
}

function onShare(name) {
  if (sharedPath(name)) return true;
  try { return sharedPath(fs.realpathSync.native(name)); }
  catch { return false; }
}

// Copy the packaged runtime only. Never copy a profile, a user project or a
// symlink from the writable portable directory into the executable directory.
const runtime = [
  'Softneer.exe', 'chrome_100_percent.pak', 'chrome_200_percent.pak', 'd3dcompiler_47.dll',
  'dxcompiler.dll', 'dxil.dll', 'ffmpeg.dll', 'icudtl.dat', 'resources.pak',
  'snapshot_blob.bin', 'v8_context_snapshot.bin', 'vk_swiftshader.dll',
  'vk_swiftshader_icd.json', 'vulkan-1.dll', 'version', 'LICENSE', 'LICENSES.chromium.html'
];

function copyRuntime(source, target, files) {
  const copy = relative => {
    const from = path.join(source, relative);
    if (!fs.lstatSync(from).isFile()) throw new Error(relative);
    fs.copyFileSync(from, path.join(target, relative), fs.constants.COPYFILE_EXCL);
  };
  for (const dir of ['locales', 'resources', 'resources/app', 'resources/app/desktop', 'resources/app/src']) {
    if (!fs.lstatSync(path.join(source, dir)).isDirectory()) throw new Error(dir);
    fs.mkdirSync(path.join(target, dir));
  }
  runtime.forEach(copy);
  for (const locale of fs.readdirSync(path.join(source, 'locales'))) {
    if (/^[A-Za-z0-9-]+\.pak$/.test(locale)) copy('locales/' + locale);
  }
  for (const name of ['package.json', 'desktop/main.cjs', 'desktop/portable.cjs', ...files]) {
    copy('resources/app/' + name);
  }
}

function runLocal(source, temp, files, args) {
  if (onShare(temp)) throw new Error('Временная папка Windows расположена на сетевом диске.');
  const stage = fs.mkdtempSync(path.join(temp, 'Softneer-'));
  try {
    copyRuntime(source, stage, files);
    // Keep the original data directory and origin. Wait here, before Electron
    // starts any sandboxed subprocesses from the network share.
    const child = spawnSync(path.join(stage, 'Softneer.exe'), args, {
      cwd: stage, stdio: 'inherit',
      env: { ...process.env, SOFTNEER_PORTABLE_HOME: source }
    });
    if (child.error) throw child.error;
    return child.status ?? 1;
  } finally {
    try { fs.rmSync(stage, { recursive: true, maxRetries: 8, retryDelay: 100 }); }
    catch (error) { console.error('Softneer cleanup', error.message); }
  }
}

module.exports = { sharedPath, onShare, runLocal };
