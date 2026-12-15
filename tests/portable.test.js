'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sharedPath, runLocal } = require('../desktop/portable.cjs');

test('network launcher detects the shared Parallels desktop and UNC paths', () => {
  for (const dir of [
    'C:/Mac/Home/Desktop/Softneer',
    'c:/mac/allfiles/Проект 1/Softneer',
    '//Mac/Home/Downloads/Softneer', '//server/folder/Softneer',
    '//?/UNC/Mac/Home/Desktop/Softneer', '//?/C:/Mac/Home/Softneer'
  ]) assert.equal(sharedPath(dir), true, dir);
});

test('direct startup stays enabled for folders on local Windows drives', () => {
  for (const dir of ['C:/Softneer', 'D:/Мои проекты/Softneer', '//?/C:/Softneer',
    'C:/Users/Example/AppData/Local/Temp/Softneer-a', 'C:/Mac/Homestead'
  ]) assert.equal(sharedPath(dir), false, dir);
});

test('an incomplete app never starts and only its temporary folder is removed', t => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'softneer-test-'));
  t.after(() => fs.rmSync(parent, {recursive:true, force:true}));
  const home = path.join(parent, 'Softneer');
  const data = path.join(home, 'SoftneerData');
  fs.mkdirSync(data, {recursive:true});
  fs.writeFileSync(path.join(data, 'marker'), 'untouched');
  assert.throws(() => runLocal(home, parent, [], []), /locales/);
  assert.deepEqual(fs.readdirSync(parent), ['Softneer']);
  assert.equal(fs.readFileSync(path.join(data, 'marker'), 'utf8'), 'untouched');
});
