import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';

import type { Catalog } from '../src/core/catalog.ts';
import { buildProgress, shopPrice } from '../src/core/progress.ts';
import { decodeSaveText, parseSave } from '../src/core/save.ts';
import type { SaveData } from '../src/core/save.ts';

const SAVE_KEY = Buffer.from([
  217, 64, 132, 13, 90, 231, 199, 144, 123, 9, 36, 55, 188, 12, 91, 68, 170, 247, 14, 39, 62, 18,
  208, 251, 77, 162, 184, 199, 103, 204, 145, 29,
]);
const SAVE_IV = Buffer.from([55, 134, 78, 241, 92, 36, 188, 10, 203, 198, 14, 57, 120, 239, 31, 6]);

function encryptFixture(obj: unknown): string {
  const cipher = crypto.createCipheriv('aes-256-cbc', SAVE_KEY, SAVE_IV);
  const out = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
  return out.toString('base64');
}

const CATALOG: Catalog = {
  quests: new Map([
    [
      'a_weaponSlots',
      {
        id: 'a_weaponSlots',
        description: 'Complete 25 Quests',
        statName: 'questsCompleted',
        target: 25,
      },
    ],
    [
      'a_weaponSlots2',
      {
        id: 'a_weaponSlots2',
        description: 'Complete 45 Quests',
        statName: 'questsCompleted',
        target: 45,
      },
    ],
    [
      'a_banish',
      {
        id: 'a_banish',
        description: 'Complete 40 Quests',
        statName: 'questsCompleted',
        target: 40,
      },
    ],
    [
      'a_sluttyRocket',
      {
        id: 'a_sluttyRocket',
        description: 'Kill 15,000 enemies as CL4NK',
        statName: 'cl4nkKills',
        target: 15000,
      },
    ],
    [
      'a_skin_cl4nkKills',
      {
        id: 'a_skin_cl4nkKills',
        description: 'Kill 15,000 enemies as CL4NK',
        statName: 'cl4nkKills',
        target: 15000,
      },
    ],
    [
      'a_katana',
      { id: 'a_katana', description: 'Kill 1,000 enemies with Katana', statName: '', target: 0 },
    ],
    ['a_bandit', { id: 'a_bandit', description: 'Defeat Bandit', statName: '', target: 0 }],
    ['a_bossSlayer', { id: 'a_bossSlayer', description: '', statName: 'bossKills', target: 10 }],
  ]),
  unlocks: [
    {
      kind: 'weapon',
      assetName: 'WeaponSluttyRocket',
      name: 'Slutty Rocket',
      purchaseKeys: ['weaponsluttyrocket', 'sluttyrocket'],
      questId: 'a_sluttyRocket',
    },
    {
      kind: 'weapon',
      assetName: 'WeaponKatana',
      name: 'Katana',
      purchaseKeys: ['weaponkatana', 'katana'],
      questId: 'a_katana',
    },
    {
      kind: 'character',
      assetName: 'Bandit',
      name: 'Bandit',
      purchaseKeys: ['bandit'],
      questId: 'a_bandit',
    },
  ],
  shop: [
    {
      shopKey: 'Weapons',
      name: 'Weapon Slot',
      maxLevel: 2,
      basePrice: 100,
      priceMultiplier: 1,
      questIds: ['a_weaponSlots', 'a_weaponSlots2'],
    },
    {
      shopKey: 'Banish',
      name: 'Banish',
      maxLevel: 6,
      basePrice: 5,
      priceMultiplier: 1.3,
      questIds: ['a_banish'],
    },
  ],
};

function makeSave(overrides: Partial<SaveData> = {}): SaveData {
  return {
    silver: 20,
    shopItems: { Weapons: 0, Banish: 0 },
    achievements: new Set(['a_weaponSlots', 'a_banish', 'a_bandit']),
    purchases: new Set(),
    stats: new Map([
      ['questsCompleted', 41],
      ['cl4nkKills', 14250],
      ['bossKills', 9],
    ]),
    ...overrides,
  };
}

describe('save decoding', () => {
  it('decodes both encrypted and plain JSON saves', () => {
    const raw = {
      silver: 42,
      shopItems: { Refresh: 2 },
      achievements: ['a_refresh'],
      purchases: ['Cl4nk'],
    };
    assert.deepEqual(decodeSaveText(JSON.stringify(raw)), raw);
    assert.deepEqual(decodeSaveText(encryptFixture(raw)), raw);

    const parsed = parseSave(raw, { stats: { kills: { name: 'kills', value: 1234 } } });
    assert.ok(parsed);
    assert.equal(parsed.silver, 42);
    assert.equal(parsed.shopItems['Refresh'], 2);
    assert.ok(parsed.achievements.has('a_refresh'));
    assert.ok(parsed.purchases.has('cl4nk'));
    assert.equal(parsed.stats.get('kills'), 1234);
  });
});

describe('shopPrice', () => {
  it('uses Megabonk shop prices for Banish and weapon slots', () => {
    const [weapons, banish] = CATALOG.shop;
    assert.ok(weapons && banish);
    assert.equal(shopPrice(banish, 0), 8);
    assert.equal(shopPrice(banish, 1), 15);
    assert.equal(shopPrice(banish, 2), 24);
    assert.equal(shopPrice(weapons, 0), 100);
    assert.equal(shopPrice(weapons, 1), 200);
  });
});

describe('buildProgress', () => {
  it('shows affordable buys first and at most one high-priority savings goal', () => {
    const summary = buildProgress(CATALOG, makeSave());
    assert.equal(summary.silver, 20);
    assert.deepEqual(
      summary.buy.map((x) => x.title),
      ['Banish Lv.1', 'Bandit', '3rd Weapon Slot'],
    );
    assert.equal(summary.buy[0]?.tone, 'good');
    assert.equal(summary.buy[1]?.tone, 'good');
    assert.equal(summary.buy[2]?.tone, 'mid');
  });

  it('ranks closest actionable quests and skips meta-counters and unlocalized achievements', () => {
    const summary = buildProgress(CATALOG, makeSave());
    const [first] = summary.quests;
    assert.ok(first);
    assert.equal(first.title, 'Slutty Rocket');
    assert.match(first.detail, /14,250 \/ 15,000 \(95%\)/);
    assert.ok(!summary.quests.some((q) => q.title.includes('4th Weapon Slot')));
    assert.ok(!summary.quests.some((q) => q.title.includes('Boss Slayer')));
  });

  it('suggests high-tier locked unlocks without duplicating close quests', () => {
    const summary = buildProgress(CATALOG, makeSave());
    assert.deepEqual(
      summary.unlocks.map((x) => x.title),
      ['Katana'],
    );
  });
});
