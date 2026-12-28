'use strict';
const test = require('node:test'), assert = require('node:assert');
const { real } = require('./real.js'), { load, resize } = require('./picture.js'), { read } = require('../src/core/reader.js'), { look } = require('../src/core/look.js'), { create, microwave } = require('../src/core/advisor.js'), E = require('../src/core/engine.js');

const items = ['Tactical Glasses', 'Key', 'Gym Sauce', 'Oats', 'Moldy Cheese', 'Slippery Ring', 'Clover', 'Borgar', 'Time Bracelet'];
for (const width of [1600, 1920, 2560, 3840]) real(`the microwave at ${width} pixels wide`, () => {
  const r = read(resize(load('microwave'), width)); assert.deepStrictEqual([r.screen, r.price, r.gold, r.level, r.offers.map(o => o.n)], ['microwave', 168, 450, 21, items]);
});
for (const width of [1600, 1920, 2560, 3840]) real(`a microwave with two items at ${width} pixels wide`, () => {
  const r = read(resize(load('microwave-two'), width)); assert.deepStrictEqual([r.screen, r.price, r.gold, r.level, r.offers.map(o => o.n)], ['microwave', 87, 337, 13, ['Beer', 'Feathers']]);
  if (width >= 1920) assert.strictEqual(r.inv.items.map(i => i.c).join(''), '2221111111', 'item counts');
});
real('any number of items in the microwave', () => {
  const from = load('microwave'), row = 464 + 60, put = 88.6, at = (x, y) => 3 * (y * from.w + x); // cuts the seven frames of the first row out and centres the first n of them
  for (let n = 1; n <= 7; n++) {
    const im = load('microwave'); for (let y = 468; y < 640; y++) for (let x = 672; x < 1328; x++) im.d.fill(13, at(x, y), at(x, y) + 3);
    for (let c = 0; c < n; c++) { const a = Math.round(734 + put * c), b = Math.round(1000 + put * (c - (n - 1) / 2)); for (let y = row - 38; y < row + 39; y++) from.d.copy(im.d, at(b - 39, y), at(a - 39, y), at(a + 40, y)); }
    assert.deepStrictEqual(read(im).offers.map(o => o.n), items.slice(0, n), `${n} items`);
  }
});
real('clones the best item and warns what it may cost', () => {
  const q = look(load('microwave'), create(), 'fine'), [best] = q.out.cards; assert.ok(q.all && best.best && best.pic);
  assert.deepStrictEqual([best.t, best.name], ['Clone', 'Moldy Cheese']); assert.match(best.n, /damage\. Uses up another at random, at worst /); assert.ok(!best.n.includes('Moldy Cheese'), 'the copied item itself is safe');
});
test('says when it is too expensive or not worth it', () => {
  const inv = list => ({ weapons: [{ n: 'Revolver', l: 5 }], tomes: [], items: list.map(n => ({ n, c: 1 })), slotsW: 2, slotsT: 2 }), at = (list, gold) => microwave(create(), { screen: 'microwave', inv: inv(list), stats: { g: {} }, gold, price: 168, offers: list.map(n => ({ k: 'i', n })) }, 'fine').cards[0];
  assert.deepStrictEqual([at(['Moldy Cheese', 'Golden Shield'], 100).t, at(['Moldy Cheese', 'Golden Shield'], 100).n], ['Too pricey', '68 more gold']);
  assert.strictEqual(at(['Moldy Cheese', 'Golden Shield'], 500).t, 'Clone'); assert.strictEqual(at(['Moldy Cheese'], 500).t, 'Leave', 'nothing else to use up');
});
test('evasion adds less each time, as the game shows', () => { const g = { eva: .38 }; E.addStat(g, 'eva', .15); assert.ok(Math.abs(g.eva - .43) < .01, String(g.eva)); });
