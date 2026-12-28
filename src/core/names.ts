// Finds the closest known name for text that may have a few misread letters.
import { ITEMS, RARITIES, STATS, TOMES, UNRATED, WEAPONS, WEAPON_STATS } from './data.ts';
import type { Rarity, Stat, TomeName, WeaponStat } from './data.ts';
import type { Kind, Names } from './icons.ts';
import { keysOf } from './util.ts';

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** How many letters have to be changed, added or left out to get from a to b. */
function editDistance(a: string, b: string) {
  let before = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = (before[j - 1] ?? NaN) + (a[i - 1] === b[j - 1] ? 0 : 1);
      now.push(Math.min((before[j] ?? NaN) + 1, (now[j - 1] ?? NaN) + 1, change));
    }
    before = now;
  }
  return before[b.length] ?? NaN;
}

/** The closest entry and how close it is, 0-1; null when nothing is close enough. */
export function closest<V>(
  text: string,
  names: ReadonlyMap<string, V>,
  least = 0.7,
): { v: V; s: number } | null {
  const t = norm(text);
  if (!t) return null;
  let best: { v: V; s: number } | null = null;
  for (const [name, v] of names) {
    const s = 1 - editDistance(t, name) / Math.max(t.length, name.length);
    if (s > (best?.s ?? 0)) best = { v, s };
  }
  return best && best.s >= least ? best : null;
}

export type Named = { [K in Kind]: { readonly k: K; readonly n: Names[K] } }[Kind];
export const UPGRADES: ReadonlyMap<string, Named> = new Map<string, Named>([
  ...keysOf(WEAPONS).map((n) => [norm(n), { k: 'w', n }] as const),
  ...keysOf(TOMES).map((n) => [norm(n), { k: 't', n }] as const),
  ...keysOf(ITEMS).map((n) => [norm(n), { k: 'i', n }] as const),
  ['bloodtome', { k: 't', n: 'Bloody Tome' }],
  ['regenerationtome', { k: 't', n: 'Regen Tome' }],
  ...UNRATED.map((n) => [norm(n), { k: 'i', n }] as const),
]);
/** Each tome raises one stat of its own, so the stat tells which tome it is. */
export const TOME_OF_STAT: ReadonlyMap<Stat | null, TomeName> = new Map(
  keysOf(TOMES).map((n) => [TOMES[n].stat, n]),
);
export const WEAPON_STAT_NAMES: ReadonlyMap<string, WeaponStat> = new Map<string, WeaponStat>([
  ...keysOf(WEAPON_STATS).map((k) => [norm(WEAPON_STATS[k]), k] as const),
  ['projectiles', 'proj'],
  ['bounces', 'bounce'],
  ['projectilebounce', 'bounce'],
]);
export const STAT_NAMES: ReadonlyMap<string, Stat> = new Map(
  keysOf(STATS).map((k) => [norm(STATS[k].label), k]),
);
export const RARITY_NAMES: ReadonlyMap<string, Rarity> = new Map(
  keysOf(RARITIES).map((r) => [norm(r), r]),
);
export const CORNER_NAMES: ReadonlyMap<string, Rarity | 'New'> = new Map<string, Rarity | 'New'>([
  ...RARITY_NAMES,
  ['new', 'New'],
]);
