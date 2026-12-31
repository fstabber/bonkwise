import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { create } from '../src/core/advisor.ts';
import { newRun } from '../src/core/engine.ts';
import { parseRun } from '../src/core/saved.ts';
import { loadSettings, saveSettings } from '../src/settings.ts';

const run = { S: newRun('Fox', 12), last: { Firestaff: { dmg: 2.5 } } };

test('a saved run comes back as it was', () => {
  assert.deepEqual(parseRun(JSON.stringify(run)), run);
  assert.deepEqual(parseRun(JSON.stringify(create())), create());
});
test('a run saved by version 1.0.0 still works', () => {
  const old = { v: 1, tab: 'level', offers: [null, null, null], refresh: 0 };
  const known = [...run.S.known, 'Beer', 'Snek']; // it kept items in this list too
  const saved = JSON.stringify({ ...run, S: { ...run.S, ...old, known } });
  assert.deepEqual(parseRun(saved), run);
});
test('a run that makes no sense is dropped', () => {
  const S = JSON.stringify(run.S);
  const broken = [
    '',
    '{',
    'null',
    '[]',
    '{}',
    '{"S":{},"last":{}}',
    `{"S":${S.replace('Firestaff', 'Fire Stick')},"last":{}}`,
    `{"S":${S.replace('"lvl":12', '"lvl":"12"')},"last":{}}`,
    `{"S":${S.replace('"tomes":[]', '"tomes":[{"n":"Luck Tome"}]')},"last":{}}`,
    `{"S":${S.replace('"hp":100', '"hp":null')},"last":{}}`,
  ];
  for (const json of broken) assert.deepEqual(parseRun(json), create(), json.slice(0, 80));
});

test('settings are kept, and wrong ones get their default', (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bonkwise-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'settings.json');
  const defaults = { mode: 'auto', focus: 'on', progress: 'on', game: '' };
  assert.deepEqual(loadSettings(file), defaults);
  const mine = { mode: 'hurt', focus: 'off', progress: 'off', game: '/games/Megabonk' } as const;
  saveSettings(file, mine);
  assert.deepEqual(loadSettings(file), mine);
  fs.writeFileSync(file, '{"mode":"easy","focus":"off","progress":"maybe","game":7}');
  assert.deepEqual(loadSettings(file), { ...defaults, focus: 'off' });
  fs.writeFileSync(file, 'nothing useful');
  assert.deepEqual(loadSettings(file), defaults);
});
