import assert from 'node:assert/strict';
import test from 'node:test';

import { advise, create } from '../src/core/advisor.ts';
import type { Run } from '../src/core/advisor.ts';
import type {
  ItemName,
  Stat,
  TomeName,
  Unrated,
  WeaponName,
  WeaponStat,
} from '../src/core/data.ts';
import type {
  Inventory,
  ItemCard,
  OfferReading,
  TomeCard,
  WeaponCard,
} from '../src/core/reading.ts';
import { must } from '../src/core/util.ts';

type Slots<N> = [name: N | null, level: number][];
const slots = <N>(list: Slots<N>) => list.map(([n, l]) => ({ n, l }));
const inv = (weapons: Slots<WeaponName>, tomes: Slots<TomeName> = []): Inventory => ({
  weapons: slots(weapons),
  tomes: slots(tomes),
  items: [],
  slotsW: 2,
  slotsT: 2,
});
type Printed<K> = [stat: K, from: number | null, to: number | null][];
const printed = <K extends Stat | WeaponStat>(list: Printed<K>) =>
  list.map(([k, from, to]) => ({ k, from, to }));
const weapon = (
  n: WeaponName,
  stats: Printed<WeaponStat> = [],
  more: Partial<WeaponCard> = {},
): WeaponCard => ({ k: 'w', n, rarity: 'Common', lvl: null, stats: printed(stats), ...more });
const tome = (n: TomeName, stats: Printed<Stat> = [], more: Partial<TomeCard> = {}): TomeCard => ({
  k: 't',
  n,
  rarity: 'Common',
  lvl: null,
  stats: printed(stats),
  ...more,
});
const item = (n: ItemName | Unrated, more: Partial<ItemCard> = {}): ItemCard => ({
  k: 'i',
  n,
  rarity: 'Common',
  price: null,
  afford: null,
  ...more,
});

function see(
  run: Run,
  build: Inventory,
  offers: OfferReading['offers'],
  more: Partial<OfferReading> = {},
) {
  const around = { stats: { dmg: 1.4, cc: 0.23, proj: 2 }, gold: 50, level: null, buttons: {} };
  return advise(run, { screen: 'level', inv: build, ...around, offers, ...more }, 'fine');
}
const buildOf = (run: Run) => must(run.S, 'a build');
const weaponsOf = (run: Run) =>
  buildOf(run)
    .weapons.map((w) => `${w.n} ${w.l}`)
    .join();
const statsOf = (run: Run, i = 0) => must(buildOf(run).weapons[i], 'a weapon').st;
const words = (advised: ReturnType<typeof see>) => advised.cards.map((c) => c.t);

test('upgrades you take are remembered', () => {
  const run = create();
  const upgrade = weapon('Revolver', [
    ['cd', 0.32, 0.52],
    ['cc', 0.05, 0.15],
  ]);
  const quantity = tome('Quantity Tome', [['proj', 2, 3]]);
  const a = see(run, inv([['Revolver', 2]]), [upgrade, quantity, weapon('Aura')]);
  assert.equal(a.cards.filter((c) => c.best).length, 1);
  assert.equal(statsOf(run).cd, 0.32);
  see(run, inv([['Revolver', 3]]), [tome('Damage Tome', [['dmg', 1.4, 1.48]]), null, null]);
  assert.equal(statsOf(run).cd, 0.52);
  see(run, inv([['Revolver', 5]]), [tome('Damage Tome'), null, null]);
  assert.ok(statsOf(run).dmg > 5, 'missed levels are estimated');
});

test('a new run starts fresh, and the character follows the first weapon', () => {
  const run = create();
  const offers = [tome('Luck Tome'), null, null];
  const late = inv([
    ['Revolver', 5],
    ['Aura', 2],
  ]);
  see(run, late, offers);
  see(run, inv([['Revolver', 1]]), offers);
  assert.equal(weaponsOf(run), 'Revolver 1');
  see(run, inv([['Bow', 1]]), offers);
  assert.equal(buildOf(run).char, 'Robinette');
});

test('an owned weapon is never called new, even when its slot cannot be read', () => {
  const run = create();
  const agility = tome('Agility Tome', [['move', 0.63, 0.78]], { lvl: 4 });
  const revolver = weapon('Revolver', [['ps', 2.9, 3.3]], { lvl: 15 });
  const aegis = weapon('Aegis', [['kb', 3.8, 4.5]], { lvl: 3 });
  const unread = inv([
    [null, 15],
    ['Aegis', 3],
  ]);
  const a = see(run, unread, [agility, revolver, aegis]);
  assert.equal(weaponsOf(run), 'Revolver 15,Aegis 3');
  assert.equal(buildOf(run).char, 'CL4NK');
  assert.ok(!a.cards.some((c) => c.s === 'New weapon'));

  const next = inv([
    [null, 16],
    ['Aegis', 3],
  ]);
  see(run, next, [agility, null, null]);
  assert.equal(weaponsOf(run), 'Revolver 16,Aegis 3', 'remembered from last time');
  see(run, inv([['Aegis', 3]]), [revolver, null, null]);
  assert.equal(weaponsOf(run), 'Aegis 3,Revolver 15', 'added from the card');
});

test('a misread digit does not become a huge upgrade', () => {
  const misread: Printed<WeaponStat> = [
    ['size', 1.15, 1.33],
    ['size', 1.15, 3.33],
    ['size', 3.15, 1.33],
    ['size', 1.15, null],
    ['size', null, 1.33],
  ];
  const build = inv([
    ['Revolver', 1],
    ['Aegis', 5],
  ]);
  for (const st of misread) {
    const run = create();
    see(run, build, [weapon('Aegis', [st], { rarity: 'Uncommon', lvl: 5 }), null, null]);
    assert.deepEqual([statsOf(run, 1).size, run.last.Aegis?.size], [1.15, 0.18], String(st));
  }
});

test('a misread digit does not make damage negative', () => {
  const run = create();
  const sword = weapon('Sword', [['dmg', null, 1.4]], { lvl: 3 });
  const a = see(run, inv([['Sword', 3]]), [tome('Thorns Tome'), sword, weapon('Poison Flask')]);
  assert.ok(statsOf(run).dmg > 0);
  assert.match(must(a.cards[1], 'the second badge').s, /^\+\d+% damage$/);
});

test('headlines and unreadable cards', () => {
  const one = inv([['Revolver', 1]]);
  const silver = tome('Silver Tome', [['silver', 1, 1.12]]);
  const knockback = tome('Knockback Tome', [['kb', 1, 1.2]]);
  const golden = tome('Golden Tome', [['gold', 1, 1.12]]);
  const buttons = { refresh: 2 };
  assert.equal(see(create(), one, [silver, knockback, golden], { buttons }).head, 'Refresh first');

  const a = see(create(), one, [silver, null, item('Pumpkin')], { buttons });
  assert.deepEqual([a.head, a.cards[1]?.t, a.cards[2]?.s], ['', '?', 'Not in my data yet']);

  const pricey = (n: ItemName) => item(n, { price: 175, afford: false });
  const all = [pricey('Big Bonk'), pricey('Giant Fork'), pricey('Key')];
  const s = see(create(), one, all, { screen: 'shop', gold: 20 });
  assert.deepEqual([s.head, s.cards[1]?.n], ['Leave for now', '155 more gold']);
});

test('a first tome is the one players rate highest when the points are close', () => {
  const build = inv([
    ['Revolver', 2],
    ['Lightning Staff', 1],
  ]);
  const health = tome('HP Tome', [['hp', 0, 25]]);
  const armor = tome('Armor Tome', [['armor', 0, 0.12]]);
  const xp = tome('XP Tome', [['xp', 0, 0.07]]);
  assert.deepEqual(words(see(create(), build, [health, xp, armor])), ['Okay', 'Take', 'Weak']);
  const [first] = see(create(), build, [item('Gamba Tome'), xp, armor]).cards;
  assert.equal(first?.s, 'Not in my data yet');
});

test('damage and scaling tomes beat agility and shield in fine mode', () => {
  const build = inv([
    ['Revolver', 2],
    ['Aura', 1],
  ]);
  const agility = tome('Agility Tome', [['move', 1, 1.15]]);
  const shield = tome('Shield Tome', [['shield', 0, 25]]);
  const damage = tome('Damage Tome', [['dmg', 1, 1.08]]);
  const luck = tome('Luck Tome', [['luck', 0, 0.07]]);
  assert.equal(see(create(), build, [agility, shield, damage]).cards[2]?.t, 'Take');
  assert.equal(see(create(), build, [agility, shield, luck]).cards[2]?.t, 'Take');
});

const lateBuild = inv(
  [
    ['Revolver', 6],
    ['Aura', 3],
  ],
  [['Damage Tome', 5]],
);

test('charge shrine takes a harmless free stat instead of ignoring', () => {
  const build = inv([
    ['Revolver', 4],
    ['Aura', 2],
  ]);
  const shrine = [
    { k: 's' as const, n: 'dur' as const, amt: 0.08, rarity: 'Common' as const },
    { k: 's' as const, n: 'diff' as const, amt: 0.096, rarity: 'Uncommon' as const },
    { k: 's' as const, n: 'jh' as const, amt: 0.84, rarity: 'Uncommon' as const },
  ];
  const res = see(create(), build, shrine, { screen: 'shrine' });
  assert.equal(res.head, '');
  assert.equal(res.cards[2]?.t, 'Take');
  assert.equal(res.cards[1]?.t, 'Avoid');
});

test('skip and banish only when every offer is worse than nothing', () => {
  const junk = [tome('Silver Tome'), tome('Knockback Tome'), tome('Golden Tome')];
  const headWith = (banish: number, skip: number, refresh: number) =>
    see(create(), lateBuild, junk, { buttons: { banish, skip, refresh } }).head;
  const a = see(create(), lateBuild, junk, { buttons: { banish: 1, skip: 1, refresh: 0 } });
  assert.equal(a.head, 'Press Banish');
  assert.equal(words(a).filter((t) => t === 'Banish').length, 1);
  assert.ok(!words(a).includes('Take'));
  assert.equal(headWith(0, 1, 0), 'Press Skip');
  assert.equal(headWith(0, 0, 0), 'None help much');
  assert.equal(headWith(1, 1, 1), 'Refresh first', 'free, so it goes first');

  const owned = weapon('Aura', [['size', 1, 1.14]], { lvl: 3 });
  const b = see(create(), lateBuild, [owned, ...junk.slice(0, 2)], {
    buttons: { banish: 1, skip: 1, refresh: 0 },
  });
  assert.deepEqual([b.head, words(b)[0]], ['', 'Take'], 'something you own always helps a little');
});

test('a weak tome does not take the last slot, a strong one may', () => {
  const speed = weapon('Revolver', [['ps', 2.4, 2.8]], { lvl: 6 });
  const a = see(create(), lateBuild, [tome('Regen Tome'), tome('Silver Tome'), speed]);
  assert.deepEqual([words(a)[2], a.cards[0]?.n], ['Take', 'Keep your last slot for better']);
  const b = see(create(), lateBuild, [tome('Quantity Tome'), tome('Silver Tome'), speed]);
  assert.equal(words(b)[0], 'Take');
});

test('item offers can have two cards, and the level is the one on screen', () => {
  const run = create();
  const build = inv(
    [
      ['Revolver', 3],
      ['Aura', 1],
    ],
    [['Damage Tome', 1]],
  );
  const a = see(run, build, [item('Beer'), item('Demonic Blade')], {
    screen: 'item',
    level: 30,
    buttons: { skip: 1, refresh: 2 },
  });
  assert.deepEqual([a.head, words(a)[0], buildOf(run).lvl], ['', 'Take', 30]);
  see(run, build, [tome('Damage Tome'), null, null]);
  assert.equal(buildOf(run).lvl, 4, 'counted from the build when it cannot be read');
});
