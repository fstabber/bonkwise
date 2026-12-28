import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { PICTURES, findGame, loadGame } from '../src/core/assets.ts';
import { focus } from '../src/core/focus.ts';
import { readHud } from '../src/core/hud.ts';
import type { Picture } from '../src/core/picture.ts';
import { learn } from '../src/core/reader.ts';
import { DXT5, unpack } from '../src/core/unity.ts';
import { must } from '../src/core/util.ts';
import { badgesFor, readAs } from './expect.ts';
import { microwave, screens, writeGame } from './fake.ts';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bonkwise-'));
test.after(() => fs.rmSync(home, { recursive: true, force: true }));
const steam = path.join(home, process.platform === 'win32' ? 'Steam' : '.local/share/Steam');
const library = path.join(home, 'games');
const install = path.join(library, 'steamapps', 'common', 'Megabonk');
const data = writeGame(install);
const game = loadGame(data);
learn(game);

test('takes the icons and letters out of the game files', () => {
  const { icons, fonts, ttf } = game;
  const wanted = Object.values(PICTURES).map((names) => Object.keys(names).length);
  assert.deepEqual([icons.w.length, icons.t.length, icons.i.length], wanted);
  assert.deepEqual([fonts.alagard.length, fonts.pixter.length], [74, 66]);
  const E = must(
    fonts.alagard.find((g) => g.c === 'E'),
    'the letter E',
  );
  assert.ok(E.top === 1 && Math.abs(E.h - 1) < 0.05, 'sizes are in capital heights');
  assert.ok(ttf.length > 1000);
});

test('finds the game in the given folder or in any Steam library', (t) => {
  assert.equal(findGame(install), data);
  assert.equal(findGame(data), data);
  fs.mkdirSync(path.join(steam, 'steamapps'), { recursive: true });
  const folder = library.replaceAll('\\', '\\\\');
  const list = `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${folder}"\n\t}\n}\n`;
  fs.writeFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), list);
  for (const name of ['HOME', 'USERPROFILE', 'ProgramFiles(x86)']) {
    const before = process.env[name];
    process.env[name] = home;
    t.after(() => {
      if (before === undefined) Reflect.deleteProperty(process.env, name);
      else process.env[name] = before;
    });
  }
  assert.equal(findGame(), data);
  assert.equal(
    findGame(path.join(home, 'nothing')),
    data,
    'a wrong folder is no reason to give up',
  );
});

test('says so when the files are not what it expects', () => {
  const odd = path.join(home, 'odd');
  fs.mkdirSync(odd);
  const file = path.join(odd, 'sharedassets1.assets');
  fs.writeFileSync(file, Buffer.alloc(100));
  assert.throws(() => loadGame(odd), /unknown format/);
  fs.copyFileSync(path.join(data, 'sharedassets0.assets'), file);
  assert.throws(() => loadGame(odd), /somewhere else/);
});

test('unpacks compressed icons', () => {
  // solid; red, blue and the two mixes
  const b = Buffer.alloc(16);
  b[0] = 255;
  b.writeUInt16LE(0xf800, 8);
  b.writeUInt16LE(0x001f, 10);
  b.writeUInt32LE(0b11100100, 12);
  const row = [...unpack(b, 4, 4, DXT5).subarray(0, 16)];
  assert.deepEqual(row, [255, 0, 0, 255, 0, 0, 255, 255, 170, 0, 85, 255, 85, 0, 170, 255]);
});

for (const width of [1920, 2560, 3840]) {
  const shown = screens(width);
  /** The big badge and where it is, in layout units. */
  const best = (im: Picture) => {
    const { t, y } = must(
      badgesFor(im).cards.find((c) => c.best),
      'the best badge',
    );
    return [t, Math.round((y / width) * 2000)];
  };

  test(`reads and rates the stand-in at ${width} pixels wide`, () => {
    const { offers } = readAs(shown['fake-level'], 'level');
    const card = { k: 't', rarity: 'Common', lvl: 2 };
    assert.deepEqual(offers, [
      { ...card, n: 'Knockback Tome', stats: [{ k: 'kb', from: 1.2, to: 1.3 }] },
      {
        ...card,
        n: 'Quantity Tome',
        rarity: 'New',
        lvl: null,
        stats: [{ k: 'proj', from: 0, to: 1 }],
      },
      { ...card, n: 'Silver Tome', stats: [{ k: 'silver', from: 1.1, to: 1.2 }] },
    ]);
    const { price, gold, items } = readAs(shown['fake-microwave'], 'microwave');
    assert.deepEqual([price, gold, items], [87, 450, ['Key', 'Moldy Cheese', 'Golden Shield']]);
    assert.deepEqual(best(shown['fake-level']), ['Take', 544]);
    assert.deepEqual(best(shown['fake-microwave']), ['Clone', 400]);
  });
  test(`a misread letter does not make it another tome at ${width} pixels wide`, () => {
    const [first] = readAs(shown['fake-misread'], 'level').offers;
    assert.deepEqual(first && [first.n, first.k === 't' && first.stats], [
      'HP Tome',
      [{ k: 'hp', from: 0, to: 25 }],
    ]);
  });
  test(`reads the stand-in while playing at ${width} pixels wide`, () => {
    const im = shown['fake-playing'];
    const hud = must(readHud(im, im), 'a run');
    const { goal, below, ...numbers } = hud;
    assert.deepEqual(numbers, { time: 100, left: 499, gold: 99, price: 72, level: 6, hp: 0.49 });
    assert.match(goal, /Boss Portal$/);
    assert.ok(Math.abs(below - 348) < 4);
    assert.equal(focus(hud, null).t, 'Open a chest');
  });
}

test('any number of items in the microwave', () => {
  const all = Object.values(PICTURES.i).slice(40);
  for (let n = 1; n <= 16; n++) {
    const { items } = readAs(microwave(1920, all.slice(0, n), '87'), 'microwave');
    assert.deepEqual(items, all.slice(0, n), `${n} items`);
  }
});
