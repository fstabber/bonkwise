// Scores an upgrade: applies it to a copy of the build and compares damage, survival and economy.
import {
  BASE_STATS,
  CHARACTERS,
  ITEMS,
  KNOWN_FROM_START,
  RARITIES,
  TIER_WEIGHT,
  TOMES,
  WEAPONS,
  isWeapon,
} from './data.ts';
import type {
  CharacterName,
  ItemInfo,
  ItemName,
  Rarity,
  Stat,
  Stats,
  TomeName,
  WeaponChanges,
  WeaponName,
  WeaponStats,
} from './data.ts';
import { entriesOf, keysOf, sum } from './util.ts';

/** How the run is going, chosen by the player: dying a lot, fine, or enemies that take too long to kill. */
export const MODES = ['fine', 'hurt', 'slow'] as const;
export type Mode = (typeof MODES)[number];
export const isMode = (value: unknown): value is Mode => MODES.some((mode) => mode === value);
/** What damage, survival and economy count for in each mode. */
const MODE_WEIGHTS: Readonly<
  Record<Mode, { readonly damage: number; readonly survival: number; readonly economy: number }>
> = {
  hurt: { damage: 0.75, survival: 1.9, economy: 0.8 },
  fine: { damage: 1, survival: 1, economy: 1 },
  slow: { damage: 1.35, survival: 0.55, economy: 0.8 },
};

// n: name, l: level, c: count, st: the weapon's own stats
export interface OwnedWeapon {
  n: WeaponName;
  l: number;
  st: WeaponStats;
}
export interface OwnedTome {
  n: TomeName;
  l: number;
}
export interface OwnedItem {
  n: ItemName;
  c: number;
}
/** Everything the advice depends on. */
export interface Build {
  char: CharacterName;
  lvl: number;
  mode: Mode;
  weapons: OwnedWeapon[];
  tomes: OwnedTome[];
  items: OwnedItem[];
  /** The character's stats, as in the panel on the right. */
  g: Stats;
  /** Unlocked slots, filled or not. */
  slotsW: number;
  slotsT: number;
  gold: number;
  /** Weapons and tomes that can be offered. */
  known: (WeaponName | TomeName)[];
}

export interface WeaponOffer {
  k: 'w';
  n: WeaponName;
  r: Rarity;
  /** What it adds to a weapon you own; empty for a new one. */
  st: WeaponChanges;
}
export interface TomeOffer {
  k: 't';
  n: TomeName;
  r: Rarity;
  /** What it adds; without it, the usual amount for its rarity. */
  amt?: number;
}
export interface ItemOffer {
  k: 'i';
  n: ItemName;
  price?: number;
  afford?: boolean | null;
}
export interface ShrineOffer {
  k: 's';
  n: Stat;
  amt: number;
}
export type Offer = WeaponOffer | TomeOffer | ItemOffer | ShrineOffer;

export interface Evaluation {
  score: number;
  /** Extra damage in percent. */
  dmg: number;
  /** Change in survival and economy, in points. */
  dS: number;
  dE: number;
  notes: string[];
  isNew: boolean;
  /** Mostly based on estimates. */
  est: boolean;
  after: Build;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export const copyBuild = (S: Build): Build => ({
  ...S,
  weapons: S.weapons.map((w) => ({ ...w, st: { ...w.st } })),
  tomes: S.tomes.map((t) => ({ ...t })),
  items: S.items.map((i) => ({ ...i })),
  g: { ...S.g },
  known: [...S.known],
});

export function newRun(char: CharacterName, level = 1): Build {
  const { weapon, stats, perLevel } = CHARACTERS[char];
  const g: Stats = { ...BASE_STATS, ...stats };
  for (const [k, v] of entriesOf(perLevel)) g[k] = r3(g[k] + v * level);
  return {
    char,
    lvl: level,
    mode: 'fine',
    weapons: [{ n: weapon, l: 1, st: { ...WEAPONS[weapon].base } }],
    tomes: [],
    items: [],
    g,
    slotsW: 2,
    slotsT: 2,
    gold: 0,
    known: [...KNOWN_FROM_START],
  };
}

const countOf = (S: Build, n: ItemName) => S.items.find((i) => i.n === n)?.c ?? 0;

/** These start at 1, so 0 can only be a misread. */
const multiplier = (v: number | undefined) => (v === undefined || v === 0 ? 1 : v);
function weaponDamage(
  name: WeaponName,
  st: Readonly<WeaponStats>,
  g: Readonly<Stats>,
  forks: number,
) {
  const { size, duration } = WEAPONS[name];
  const crit = Math.max(0, (st.cc ?? 0) + g.cc);
  let critDamage = g.cd + (st.cd ?? 0);
  if (forks) critDamage *= 1 + Math.min(1, 0.14 * forks) * (1 + 0.0375 * (forks - 1));
  const bounces = (st.bounce ?? 0) + (st.bounce === undefined ? 0 : g.bounce);
  const hits = st.proj === undefined ? 1 : Math.max(1, st.proj + g.proj) * (1 + 0.5 * bounces);
  return (
    st.dmg *
    g.dmg *
    g.as *
    hits *
    (1 + crit * (critDamage - 1)) *
    Math.pow(multiplier(st.size) * g.size, st.size === undefined ? 0 : size) *
    Math.pow(multiplier(st.dur) * g.dur, duration) *
    Math.pow(multiplier(st.ps) * g.ps, 0.04)
  );
}
/** One weapon's damage, where a fresh copy of any weapon equals its tier weight. */
function weaponIndex(w: OwnedWeapon, g: Readonly<Stats>, S: Build) {
  const { tier, base } = WEAPONS[w.n];
  const now = weaponDamage(w.n, w.st, g, countOf(S, 'Giant Fork'));
  return (TIER_WEIGHT[tier] * now) / weaponDamage(w.n, base, BASE_STATS, 0);
}

export function totalDamage(S: Build): number {
  const skates = countOf(S, 'Turbo Skates');
  const g = skates ? { ...S.g, as: S.g.as + Math.max(0, S.g.move - 1) * 0.8 * skates } : S.g;
  let total = 0;
  let hit = 0;
  let mul = 1;
  // The character's own starting weapon is the one the build is made for
  for (const w of S.weapons)
    total += weaponIndex(w, g, S) * (CHARACTERS[S.char].weapon === w.n ? 1.25 : 1);
  for (const { n, c } of S.items) {
    const item = ITEMS[n];
    if (item.hit) hit += item.hit * c;
    if (item.damage) mul *= 1 + item.damage * c;
    if (item.special === 'ring') mul *= 1 + 0.002 * g.hp * c;
    if (item.special === 'tonic') mul *= 1 + 0.3 * Math.min(1, g.cc + 0.05) * c;
  }
  return (total || 0.01) * mul * (1 + hit * (1 + countOf(S, 'Overpowered Lamp')));
}

function survival(S: Build): number {
  const { g } = S;
  const health = g.hp * (countOf(S, 'Leeching Crystal') ? 1.5 : 1) + 1.1 * g.shield;
  const effective =
    Math.max(10, health) / (1 - Math.min(0.85, g.armor)) / (1 - Math.min(0.75, g.eva));
  let s =
    28 * Math.log(effective) +
    32 * (1 - Math.pow(0.4, Math.max(0, g.jump))) +
    42 * Math.log(Math.max(0.5, g.move)) +
    32 * Math.log(1 + 1.5 * g.ls) +
    8 * Math.log(1 + g.regen / 60) +
    12 * Math.log(Math.max(0.5, g.kb)) +
    4 * Math.log(Math.max(1, g.jh / 7)) +
    g.thorns * 0.08 +
    g.over * 0.1;
  for (const { n, c } of S.items) {
    const item = ITEMS[n];
    if (item.survival) s += item.survival * c;
    if (item.special === 'blade') s += 14 * Math.min(1, g.cc + 0.05) * c;
    if (item.special === 'gas') s += (countOf(S, 'Moldy Cheese') ? 9 : 2) * c;
  }
  return s;
}

function economy(S: Build): number {
  const { g } = S;
  const early = Math.max(0.3, 1.3 - S.lvl / 40); // XP, luck and gold pay off over the levels that are left
  let e =
    early * (100 * (g.xp - 1) + 85 * g.luck + 25 * (g.gold - 1)) +
    5 * (g.silver - 1) +
    14 * Math.log(Math.max(1, g.pickup)) -
    90 * g.diff +
    25 * (g.pdrop - 1) +
    20 * (g.pmul - 1) -
    15 * (g.espawn - 1) +
    30 * (g.elite - 1);
  for (const { n, c } of S.items) e += (ITEMS[n].economy ?? 0) * c * early;
  e += 5 * (S.tomes.find((t) => t.n === 'Chaos Tome')?.l ?? 0);
  return e;
}

export function addStat(g: Stats, k: Stat, v: number): void {
  if (k === 'eva') {
    // every bit of evasion adds less than the last: 3 rings show 38%, 4 show 43%
    const x = g.eva / (1 - Math.min(0.95, g.eva)) + v;
    g.eva = r3(Math.max(0, x / (1 + x)));
  } else g[k] = r3(k === 'pickup' ? g[k] + 8 * v : g[k] + v);
}

export const ownedWeapon = (S: Build, n: WeaponName) => S.weapons.find((w) => w.n === n);
export const ownedTome = (S: Build, n: TomeName) => S.tomes.find((t) => t.n === n);

export function applyOffer(before: Build, o: Offer): Build {
  const S = copyBuild(before);
  switch (o.k) {
    case 'w': {
      const w = ownedWeapon(S, o.n);
      if (w) {
        for (const [k, v] of entriesOf(o.st)) w.st[k] = r3((w.st[k] ?? 0) + v);
        w.l++;
      } else S.weapons.push({ n: o.n, l: 1, st: { ...WEAPONS[o.n].base } });
      break;
    }
    case 't': {
      const { stat, step } = TOMES[o.n];
      if (stat) addStat(S.g, stat, o.amt ?? r3(step * RARITIES[o.r]));
      const t = ownedTome(S, o.n);
      if (t) t.l++;
      else S.tomes.push({ n: o.n, l: 1 });
      break;
    }
    case 'i': {
      for (const [k, v] of entriesOf(ITEMS[o.n].stats ?? {})) addStat(S.g, k, v);
      const it = S.items.find((i) => i.n === o.n);
      if (it) it.c++;
      else S.items.push({ n: o.n, c: 1 });
      break;
    }
    case 's':
      addStat(S.g, o.n, o.amt);
      break;
  }
  return S;
}

const isEstimate = (item: ItemInfo) => keysOf(item).some((k) => k !== 'effect' && k !== 'stats');

/** An upgrade to a weapon you own says nothing until its stats have been read. */
export const isComplete = (S: Build, o: Offer) =>
  !(o.k === 'w' && ownedWeapon(S, o.n) && !keysOf(o.st).length);

export function evaluate(S: Build, o: Offer): Evaluation {
  const after = applyOffer(S, o);
  const weights = MODE_WEIGHTS[S.mode];
  const ratio = totalDamage(after) / totalDamage(S);
  const dS = survival(after) - survival(S);
  const dE = economy(after) - economy(S);
  const forDamage = weights.damage * (100 * Math.log(ratio));
  const forSurvival = weights.survival * dS;
  const forEconomy = weights.economy * dE;
  let score = forDamage + forSurvival + forEconomy;
  let isNew = false;
  let est = Math.abs(forSurvival + forEconomy) > Math.abs(forDamage);
  const notes: string[] = [];

  if (o.k === 'w') {
    const own = ownedWeapon(S, o.n);
    const { tier, base } = WEAPONS[o.n];
    if (!own) {
      isNew = est = true;
      if (S.weapons.length >= S.slotsW) notes.push('You have no free weapon slot');
      else if (S.weapons.length === S.slotsW - 1) {
        notes.push('Fills your last weapon slot');
        if (tier === 'C') score *= 0.93;
      }
      if (base.proj === undefined && (S.g.proj > 0 || ownedTome(S, 'Quantity Tome')))
        notes.push('Extra projectiles do nothing for it');
    } else if (o.st.cd && S.g.cc + (own.st.cc ?? 0) < 0.4)
      notes.push('Crit Damage is weak until you crit more often');
  } else if (o.k === 't') {
    if (!ownedTome(S, o.n)) {
      isNew = true;
      const { tier } = TOMES[o.n];
      if (S.tomes.length >= S.slotsT) notes.push('You have no free tome slot');
      else if (S.tomes.length === S.slotsT - 1) {
        notes.push('Fills your last tome slot');
        score *= tier === 'C' ? 0.5 : tier === 'B' ? 0.8 : 1;
      }
    }
    if (o.n === 'Cursed Tome')
      notes.push('Makes every enemy stronger. Only for runs you already dominate');
  } else if (o.k === 'i' && isEstimate(ITEMS[o.n])) est = true;

  return { score, dmg: 100 * (ratio - 1), dS, dE, notes, isNew, est, after };
}

/** Every common upgrade that can turn up in a level-up. */
export function pool(S: Build): (WeaponOffer | TomeOffer)[] {
  const out: (WeaponOffer | TomeOffer)[] = [];
  for (const { n } of S.weapons)
    for (const [k, v] of entriesOf(WEAPONS[n].upgrade))
      out.push({ k: 'w', n, r: 'Common', st: { [k]: v } });
  if (S.weapons.length < S.slotsW)
    for (const n of S.known)
      if (isWeapon(n) && !ownedWeapon(S, n)) out.push({ k: 'w', n, r: 'Common', st: {} });
  for (const n of keysOf(TOMES))
    if (ownedTome(S, n) || (S.tomes.length < S.slotsT && S.known.includes(n)))
      out.push({ k: 't', n, r: 'Common' });
  return out;
}

/** What to expect from an upgrade, given the scores of its variants: the better ones are taken more often. */
export const expected = (scores: readonly number[]) =>
  (sum(scores) / scores.length) * (scores.length > 1 ? 1.4 : 1);

/** Expected best of three different ones. */
export function bestOfThree(values: readonly number[]): number {
  const s = values.toSorted((a, b) => b - a);
  const n = s.length;
  if (n < 4) return s[0] ?? 0;
  const ways = (n * (n - 1) * (n - 2)) / 6;
  return s.reduce((t, v, i) => t + (v * (n - 1 - i) * (n - 2 - i)) / 2, 0) / ways;
}
