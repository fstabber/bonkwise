import assert from 'node:assert/strict';

import type { StatChanges, Stats } from '../src/core/data.ts';
import { headerTop } from '../src/core/look.ts';
import type { Buttons, Card } from '../src/core/reading.ts';
import { keysOf, must } from '../src/core/util.ts';
import { readAs } from './expect.ts';
import { load, resize } from './picture.ts';
import { real } from './real.ts';

const BASE: Stats = {
  hp: 41,
  regen: 10,
  over: 0,
  shield: 50,
  armor: 0,
  eva: 0.01,
  ls: 0,
  thorns: 0,
  dmg: 1,
  cc: 0.02,
  cd: 2,
  as: 1,
  proj: 0,
  bounce: 0,
  size: 1,
  ps: 1,
  dur: 1,
  elite: 1,
  kb: 1,
  move: 1.07,
  jump: 0,
  jh: 9,
  luck: 0,
  diff: 0,
  pickup: 8,
  xp: 1,
  gold: 1,
  silver: 1,
  espawn: 1,
  pmul: 1,
  pdrop: 1,
};

interface Around {
  /** Where the stats differ from BASE. */
  stats: StatChanges;
  gold: number;
  level?: number;
  buttons?: Buttons;
  build: [weapons: string, tomes: string, items: string];
}
interface Expected {
  /** Kind, name, then what the card says. */
  offers: (string | number | boolean | null)[][];
  around?: Around;
}
const EXPECT: Record<string, Expected> = {
  'level-start': {
    offers: [
      ['w', 'Revolver', 'ps', 2, 2.4, 1, 'Common'],
      ['t', 'Damage Tome', 'dmg', 1, 1.08, null, 'New'],
      ['w', 'Firestaff', null, 'New'],
    ],
    around: {
      stats: {},
      gold: 5,
      buttons: { banish: 1, skip: 1, refresh: 0 },
      build: ['Revolver 1', '', ''],
    },
  },
  'level-hp-tome': {
    offers: [
      ['t', 'HP Tome', 'hp', 0, 25, null, 'New'],
      ['t', 'XP Tome', 'xp', 0, 0.07, null, 'New'],
      ['t', 'Armor Tome', 'armor', 0, 0.12, null, 'New'],
    ],
    around: {
      stats: { hp: 43, cc: 0.04, move: 1.22, xp: 1.1, silver: 1.1, pmul: 1.1 },
      gold: 18,
      level: 3,
      buttons: { banish: 1, skip: 2, refresh: 0 },
      build: ['Revolver 2,Lightning Staff 1', '', 'Turbo Socks 1,Cursed Doll 1,Time Bracelet 1'],
    },
  },
  'level-new-weapons': {
    offers: [
      ['w', 'Bow', null, 'New'],
      ['w', 'Sword', null, 'New'],
      ['w', 'Aegis', null, 'New'],
    ],
    around: {
      stats: { hp: 57, dmg: 1.4, cc: 0.23, proj: 2, luck: 0.01 },
      gold: 71,
      buttons: { banish: 1, skip: 1, refresh: 1 },
      build: [
        'Revolver 2',
        'Quantity Tome 2,Damage Tome 3',
        'Beefy Ring 1,Moldy Cheese 1,Giant Fork 1',
      ],
    },
  },
  'level-late': {
    offers: [
      ['t', 'Agility Tome', 'move', 0.63, 0.78, 4, 'Common'],
      ['w', 'Revolver', 'ps', 2.9, 3.3, 15, 'Common'],
      ['w', 'Aegis', 'kb', 3.8, 4.5, 'proj', 2, 3, 3, 'Common'],
    ],
    around: {
      stats: {
        hp: 64,
        regen: 55,
        armor: 0.12,
        eva: 0.34,
        thorns: 20,
        dmg: 1.4,
        cc: 0.45,
        cd: 2.4,
        as: 1.25,
        move: 1.7,
        luck: 0.02,
      },
      gold: 385,
      buttons: { banish: 1, skip: 1, refresh: 0 },
      build: [
        'Revolver 15,Aegis 3',
        'Agility Tome 4,Cooldown Tome 2',
        'Forbidden Juice 2,Gym Sauce 2,Slippery Ring 3,Medkit 1,Cursed Doll 1,Key 1,Spiky Shield 1,Slurp Gloves 1,Moldy Cheese 1,Spicy Meatball 1',
      ],
    },
  },
  shop: {
    offers: [
      ['i', 'Big Bonk', 175, false, 'Legendary'],
      ['i', 'Giant Fork', 139, true, 'Legendary'],
      ['i', 'Power Gloves', 226, false, 'Legendary'],
    ],
    around: {
      stats: { hp: 55, dmg: 1.4, cc: 0.06, proj: 1, luck: 0.01 },
      gold: 151,
      build: ['Revolver 2', 'Quantity Tome 1,Damage Tome 3', 'Beefy Ring 1,Moldy Cheese 1'],
    },
  },
  'level-upgrades': {
    offers: [
      ['w', 'Revolver', 'cd', 0.32, 0.52, 'cc', 0.05, 0.15, 2, 'Common'],
      ['w', 'Aura', 'dmg', 6, 7.4, 1, 'Common'],
      ['t', 'Quantity Tome', 'proj', 2, 3, 2, 'Common'],
    ],
  },
  'item-two': {
    offers: [
      ['i', 'Beer', null, null, 'Rare'],
      ['i', 'Demonic Blade', null, null, 'Rare'],
    ],
    around: {
      stats: { hp: 72, dmg: 1.4, cc: 0.05, jump: 1, luck: 0.02, silver: 1.1 },
      gold: 148,
      level: 4,
      buttons: { skip: 1, refresh: 2 },
      build: [
        'Revolver 3,Aura 1',
        'Damage Tome 1',
        'Beefy Ring 1,Tactical Glasses 1,Slurp Gloves 1,Key 1,Gym Sauce 1',
      ],
    },
  },
  'level-many-items': {
    offers: [
      ['t', 'Damage Tome', 'dmg', 1.31, 1.39, 3, 'Common'],
      ['w', 'Revolver', 'bounce', 8.2, 9.4, 'proj', 12.6, 13.8, 20, 'Uncommon'],
      ['t', 'Precision Tome', 'cc', 0.35, 0.45, 4, 'Rare'],
    ],
    around: {
      stats: {
        hp: 179,
        regen: 5,
        eva: 0.38,
        dmg: 2.6,
        cc: 0.66,
        as: 1.06,
        proj: 3,
        jump: 3,
        jh: 12,
        luck: 0.19,
        xp: 1.4,
        silver: 1.1,
      },
      gold: 628,
      level: 30,
      buttons: { banish: 1, skip: 1, refresh: 1 },
      build: [
        'Revolver 20,Aura 3',
        'Damage Tome 3,Precision Tome 4',
        'Beefy Ring 1,Tactical Glasses 1,Slurp Gloves 1,Key 2,Gym Sauce 2,Beer 1,Oats 1,Moldy Cheese 2,Slippery Ring 3,Leeching Crystal 1,Phantom Shroud 1,Feathers 2,Clover 1,Borgar 1,Time Bracelet 2,Backpack 1',
      ],
    },
  },
  shrine: {
    offers: [
      ['s', 'pickup', 0.2, 'Common'],
      ['s', 'pdrop', 0.05, 'Common'],
      ['s', 'size', 0.08, 'Common'],
    ],
  },
};

const list = <T extends { n: string | null }>(slots: readonly T[], amount: (slot: T) => number) =>
  slots.map((slot) => `${slot.n ?? '?'} ${amount(slot)}`).join();
const withoutCounts = (names: string) => names.replace(/ \d+(?=,|$)/g, '');

function says(o: Card | null): (string | number | boolean | null)[] {
  if (!o) return [];
  switch (o.k) {
    case 'i':
      return [o.k, o.n, o.price, o.afford, o.rarity];
    case 's':
      return [o.k, o.n, o.amt, o.rarity];
    case 'w':
    case 't':
      return [o.k, o.n, ...o.stats.flatMap((x) => [x.k, x.from, x.to]), o.lvl, o.rarity];
  }
}

/** Every picture at one screen width; the test files run side by side, one per width. */
export function testScreens(width: number): void {
  for (const [name, want] of Object.entries(EXPECT))
    real(`${name} at ${width} pixels wide`, () => {
      const im = resize(load(name), width);
      const { s } = im;
      const r = readAs(im, 'level', 'shop', 'shrine', 'item');
      assert.deepEqual(r.offers.map(says), want.offers);

      const [x, y0, h] = [Math.round(1300 * s), Math.round(60 * s), Math.round(360 * s)];
      const row = (y: number) => im.d.subarray(3 * (y * im.w + x), 3 * (y * im.w + x + 2));
      const d = Buffer.concat(Array.from({ length: h }, (_, y) => row(y0 + y)));
      assert.ok(headerTop({ w: 2, h, d }, s) >= 0, 'the quick check sees the panel');

      if (!want.around) return;
      const { stats, gold, level = null, buttons = {}, build } = want.around;
      const all = { ...BASE, ...stats };
      const seen = must(r.stats, 'the stats');
      if (width >= 1920) assert.deepEqual(seen, all);
      else {
        for (const k of keysOf(seen)) assert.equal(seen[k], all[k], k);
        const enough = keysOf(seen).length > 24;
        assert.ok(enough, 'small screens may miss a few stats, but never get one wrong');
      }
      const inv = must(r.inv, 'the inventory');
      const [weapons, tomes, items] = build;
      assert.deepEqual(
        [list(inv.weapons, (w) => w.l), list(inv.tomes, (t) => t.l)],
        [weapons, tomes],
      );
      // below the smallest supported size an item's count may be off
      const names = width >= 1920 ? (text: string) => text : withoutCounts;
      assert.equal(names(list(inv.items, (i) => i.c)), names(items));
      assert.deepEqual([inv.slotsW, inv.slotsT], [2, 2]);
      assert.deepEqual([r.gold, r.buttons, r.level], [gold, buttons, level]);
      const right = r.right / s;
      assert.ok(right >= 1385 && right <= 1396, `badges start beside the panel, not at ${right}`);
    });
}
