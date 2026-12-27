'use strict';
const test = require('node:test'), assert = require('node:assert');
const { load, resize } = require('./picture.js'), { read } = require('../src/core/reader.js'), { headerTop } = require('../src/core/look.js');

const base = { hp: 41, regen: 10, over: 0, shield: 50, armor: 0, eva: .01, ls: 0, thorns: 0, dmg: 1, cc: .02, cd: 2, as: 1, proj: 0, bounce: 0, size: 1, ps: 1, dur: 1, elite: 1, kb: 1, move: 1.07, jump: 0, jh: 9, luck: 0, diff: 0, pickup: 8, xp: 1, gold: 1, silver: 1, espawn: 1, pmul: 1, pdrop: 1 };
// Every picture at one screen width; the test files run side by side, one per width.
// offers: kind, name, then what the card says
const EXPECT = {
  'level-start': { offers: [['w', 'Revolver', 'ps', 2, 2.4, 1, 'Common'], ['t', 'Damage Tome', 'dmg', 1, 1.08, null, 'New'], ['w', 'Firestaff', null, 'New']], stats: {}, gold: 5, refresh: 0, build: ['Revolver 1', '', ''] },
  'level-new-weapons': { offers: [['w', 'Bow', null, 'New'], ['w', 'Sword', null, 'New'], ['w', 'Aegis', null, 'New']], stats: { hp: 57, dmg: 1.4, cc: .23, proj: 2, luck: .01 }, gold: 71, refresh: 1, build: ['Revolver 2', 'Quantity Tome 2,Damage Tome 3', 'Beefy Ring 1,Moldy Cheese 1,Giant Fork 1'] },
  'level-late': { offers: [['t', 'Agility Tome', 'move', .63, .78, 4, 'Common'], ['w', 'Revolver', 'ps', 2.9, 3.3, 15, 'Common'], ['w', 'Aegis', 'kb', 3.8, 4.5, 'proj', 2, 3, 3, 'Common']], stats: { hp: 64, regen: 55, armor: .12, eva: .34, thorns: 20, dmg: 1.4, cc: .45, cd: 2.4, as: 1.25, move: 1.7, luck: .02 }, gold: 385, refresh: 0, build: ['Revolver 15,Aegis 3', 'Agility Tome 4,Cooldown Tome 2', 'Forbidden Juice 2,Gym Sauce 2,Slippery Ring 3,Medkit 1,Cursed Doll 1,Key 1,Spiky Shield 1,Slurp Gloves 1,Moldy Cheese 1,Spicy Meatball 1'] },
  shop: { offers: [['i', 'Big Bonk', 175, false, 'Legendary'], ['i', 'Giant Fork', 139, true, 'Legendary'], ['i', 'Power Gloves', 226, false, 'Legendary']], stats: { hp: 55, dmg: 1.4, cc: .06, proj: 1, luck: .01 }, gold: 151, build: ['Revolver 2', 'Quantity Tome 1,Damage Tome 3', 'Beefy Ring 1,Moldy Cheese 1'] },
  'level-upgrades': { offers: [['w', 'Revolver', 'cd', .32, .52, 'cc', .05, .15, 2, 'Common'], ['w', 'Aura', 'dmg', 6, 7.4, 1, 'Common'], ['t', 'Quantity Tome', 'proj', 2, 3, 2, 'Common']] },
  shrine: { offers: [['s', 'pickup', .2, 'Common'], ['s', 'pdrop', .05, 'Common'], ['s', 'size', .08, 'Common']] },
};
const list = (a, k) => a.map(x => `${x.n} ${x[k]}`).join();
module.exports = width => { for (const [name, want] of Object.entries(EXPECT)) test(`${name} at ${width} pixels wide`, () => {
  const im = resize(load(name), width), r = read(im), s = im.s;
  assert.deepStrictEqual(r.offers.map(o => [o.k, o.n, ...(o.stats || []).flatMap(x => [x.k, x.from, x.to]), ...(o.k === 'i' ? [o.price, o.afford] : o.k === 's' ? [o.amt] : [o.lvl ?? null]), o.rarity]), want.offers);
  const x = Math.round(1300 * s), y0 = Math.round(60 * s), h = Math.round(360 * s), d = Buffer.concat(Array.from({ length: h }, (_, y) => im.d.subarray(3 * ((y + y0) * im.w + x), 3 * ((y + y0) * im.w + x + 2))));
  assert.ok(headerTop({ w: 2, h, d }, s) >= 0, 'the quick check sees the panel');
  if (!want.stats) return;
  const all = { ...base, ...want.stats };
  if (width >= 1920) assert.deepStrictEqual(r.stats.g, all);
  else { for (const k in r.stats.g) assert.strictEqual(r.stats.g[k], all[k], k); assert.ok(Object.keys(r.stats.g).length > 24, 'small screens may miss a few stats, but never get one wrong'); }
  assert.deepStrictEqual([list(r.inv.weapons, 'l'), list(r.inv.tomes, 'l'), list(r.inv.items, 'c')], want.build);
  assert.deepStrictEqual([r.inv.slotsW, r.inv.slotsT, r.gold, r.refresh], [2, 2, want.gold, want.refresh]);
  assert.ok(r.right >= 1385 * s && r.right <= 1396 * s, `badges start beside the panel, not at ${r.right / s}`);
}); };
