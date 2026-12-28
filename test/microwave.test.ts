import assert from 'node:assert/strict';
import test from 'node:test';

import { create, microwave } from '../src/core/advisor.ts';
import type { ItemName } from '../src/core/data.ts';
import { addStat, newRun } from '../src/core/engine.ts';
import { must } from '../src/core/util.ts';
import { badgesFor, readAs } from './expect.ts';
import { load, resize } from './picture.ts';
import { real } from './real.ts';

const items: ItemName[] = [
  'Tactical Glasses',
  'Key',
  'Gym Sauce',
  'Oats',
  'Moldy Cheese',
  'Slippery Ring',
  'Clover',
  'Borgar',
  'Time Bracelet',
];
for (const width of [1600, 1920, 2560, 3840]) {
  real(`the microwave at ${width} pixels wide`, () => {
    const r = readAs(resize(load('microwave'), width), 'microwave');
    assert.deepEqual([r.price, r.gold, r.level, r.items], [168, 450, 21, items]);
  });
  real(`a microwave with two items at ${width} pixels wide`, () => {
    const r = readAs(resize(load('microwave-two'), width), 'microwave');
    assert.deepEqual([r.price, r.gold, r.level, r.items], [87, 337, 13, ['Beer', 'Feathers']]);
    if (width >= 1920)
      assert.equal(r.inv?.items.map((i) => i.c).join(''), '2221111111', 'item counts');
  });
}

real('any number of items in the microwave', () => {
  // cuts the seven frames of the first row out and centres the first n of them
  const from = load('microwave');
  const at = (x: number, y: number) => 3 * (y * from.w + x);
  const row = 464 + 60;
  const pitch = 88.6;
  for (let n = 1; n <= 7; n++) {
    const im = load('microwave');
    for (let y = 468; y < 640; y++) im.d.fill(13, at(672, y), at(1328, y));
    for (let c = 0; c < n; c++) {
      const old = Math.round(734 + pitch * c);
      const now = Math.round(1000 + pitch * (c - (n - 1) / 2));
      for (let y = row - 38; y < row + 39; y++)
        from.d.copy(im.d, at(now - 39, y), at(old - 39, y), at(old + 40, y));
    }
    assert.deepEqual(readAs(im, 'microwave').items, items.slice(0, n), `${n} items`);
  }
});

real('clones the best item and warns what it may cost', () => {
  const { all, cards } = badgesFor(load('microwave'));
  const best = must(cards[0], 'a badge');
  assert.ok(all && best.best && best.pic);
  assert.deepEqual([best.t, best.name], ['Clone', 'Moldy Cheese']);
  assert.match(best.n, /damage\. Uses up another at random, at worst /);
  assert.ok(!best.n.includes('Moldy Cheese'), 'the copied item itself is safe');
});

/** The first badge for a microwave with these items, which are also the ones you own. */
const first = (list: ItemName[], gold: number) => {
  const inv = {
    weapons: [{ n: 'Revolver' as const, l: 5 }],
    tomes: [],
    items: list.map((n) => ({ n, c: 1 })),
    slotsW: 2,
    slotsT: 2,
  };
  const around = { inv, stats: {}, gold, level: null };
  const r = { screen: 'microwave' as const, ...around, price: 168, items: list };
  return must(microwave(create(), r, 'fine').cards[0], 'a badge');
};
test('says when it is too expensive or not worth it', () => {
  const poor = first(['Moldy Cheese', 'Golden Shield'], 100);
  assert.deepEqual([poor.t, poor.n], ['Too pricey', '68 more gold']);
  assert.equal(first(['Moldy Cheese', 'Golden Shield'], 500).t, 'Clone');
  assert.equal(first(['Moldy Cheese'], 500).t, 'Leave', 'nothing else to use up');
});

test('evasion adds less each time, as the game shows', () => {
  const { g } = newRun('CL4NK');
  g.eva = 0.38;
  addStat(g, 'eva', 0.15);
  assert.ok(Math.abs(g.eva - 0.43) < 0.01, String(g.eva));
});
