'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { files, screens, microwave } = require('./fake.js'), { findGame, loadGame, unpack, KIND } = require('../src/core/assets.js'), { learn, read, readHud } = require('../src/core/reader.js'), { look } = require('../src/core/look.js'), { create } = require('../src/core/advisor.js'), { focus } = require('../src/core/focus.js');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bonkwise-')), steam = process.platform === 'win32' ? path.join(home, 'Steam') : path.join(home, '.local/share/Steam'), library = path.join(home, 'games'), install = path.join(library, 'steamapps', 'common', 'Megabonk');
test.after(() => fs.rmSync(home, { recursive: true, force: true }));
const data = files(install), game = loadGame(data); learn(game);

test('takes the icons and letters out of the game files', () => {
  assert.deepStrictEqual([game.icons.length, game.fonts.alagard.length, game.fonts.pixter.length], [KIND.size, 74, 66]);
  const E = game.fonts.alagard.find(g => g.c === 'E'); assert.ok(E.top === 1 && Math.abs(E.h - 1) < .05, 'sizes are in capital heights'); assert.ok(game.ttf.length > 1000);
});
test('finds the game in the given folder or in any Steam library', () => {
  assert.strictEqual(findGame(install), data); assert.strictEqual(findGame(data), data);
  fs.mkdirSync(path.join(steam, 'steamapps'), { recursive: true }); fs.writeFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${library.replace(/\\/g, '\\\\')}"\n\t}\n}\n`);
  const names = ['HOME', 'USERPROFILE', 'ProgramFiles(x86)'], before = names.map(n => process.env[n]); names.forEach(n => { process.env[n] = home; });
  try { assert.strictEqual(findGame(), data); assert.strictEqual(findGame(path.join(home, 'nothing')), data, 'a wrong folder is no reason to give up'); } finally { names.forEach((n, i) => { if (before[i] === undefined) delete process.env[n]; else process.env[n] = before[i]; }); }
});
test('says so when the files are not what it expects', () => {
  const odd = path.join(home, 'odd'); fs.mkdirSync(odd); fs.writeFileSync(path.join(odd, 'sharedassets1.assets'), Buffer.alloc(100)); assert.throws(() => loadGame(odd), /unknown format/);
  fs.copyFileSync(path.join(data, 'sharedassets0.assets'), path.join(odd, 'sharedassets1.assets')); assert.throws(() => loadGame(odd), /somewhere else/);
});
test('unpacks compressed icons', () => {
  const b = Buffer.alloc(16); b[0] = 255; b[1] = 0; b.writeUInt16LE(0xf800, 8); b.writeUInt16LE(0x001f, 10); b.writeUInt32LE(0b11100100, 12); // solid; red, blue and the two mixes
  assert.deepStrictEqual([...unpack(b, 4, 4, 12).subarray(0, 16)], [255, 0, 0, 255, 0, 0, 255, 255, 170, 0, 85, 255, 85, 0, 170, 255]);
});
for (const width of [1920, 2560, 3840]) test(`reads and rates the stand-in at ${width} pixels wide`, () => {
  const s = screens(width), level = read(s['fake-level']), oven = read(s['fake-microwave']), at = q => { const c = q.out.cards.find(c => c.best); return [c.t, Math.round(c.y / width * 2000)]; };
  assert.deepStrictEqual(level.offers.map(o => [o.n, o.rarity, o.lvl ?? null, ...o.stats.flatMap(x => [x.k, x.from, x.to])]), [['Knockback Tome', 'Common', 2, 'kb', 1.2, 1.3], ['Quantity Tome', 'New', null, 'proj', 0, 1], ['Silver Tome', 'Common', 2, 'silver', 1.1, 1.2]]);
  assert.deepStrictEqual([oven.price, oven.gold, oven.offers.map(o => o.n)], [87, 450, ['Key', 'Moldy Cheese', 'Golden Shield']]);
  assert.deepStrictEqual([at(look(s['fake-level'], create(), 'fine')), at(look(s['fake-microwave'], create(), 'fine'))], [['Take', 544], ['Clone', 400]]);
  const { goal, below, ...hud } = readHud(s['fake-playing'], s['fake-playing']); assert.deepStrictEqual(hud, { time: 100, left: 499, gold: 99, price: 72, level: 6, hp: .49 }); assert.match(goal, /Boss Portal$/); assert.ok(Math.abs(below - 348) < 4); assert.strictEqual(focus({ goal, below, ...hud }, null).t, 'Open a chest');
});
test('any number of items in the microwave', () => { const all = [...KIND.values()].filter(([k]) => k === 'i').map(([, n]) => n); for (let n = 1; n <= 16; n++) assert.deepStrictEqual(read(microwave(1920, all.slice(40, 40 + n), '87')).offers.map(o => o.n), all.slice(40, 40 + n), `${n} items`); });
