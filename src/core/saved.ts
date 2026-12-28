// Checks what comes back from disk. A file can be damaged, edited by hand or written by another version.
import { create } from './advisor.ts';
import type { Run } from './advisor.ts';
import { BASE_STATS, STATS, WEAPON_STATS, isCharacter, isItem, isTome, isWeapon } from './data.ts';
import type { Stats, WeaponChanges, WeaponStats } from './data.ts';
import { isMode } from './engine.ts';
import type { Build, OwnedItem, OwnedTome, OwnedWeapon } from './engine.ts';
import { isRecord, keysOf } from './util.ts';

/** Anything that isn't what it should be ends the reading. */
class Unusable extends Error {}

function record(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Unusable();
  return value;
}
function number(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Unusable();
  return value;
}
function name<N>(value: unknown, is: (value: unknown) => value is N): N {
  if (!is(value)) throw new Unusable();
  return value;
}
function list<T>(value: unknown, each: (value: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Unusable();
  return value.map((x) => each(x));
}

function weaponChanges(value: unknown): WeaponChanges {
  const from = record(value);
  const out: WeaponChanges = {};
  for (const k of keysOf(WEAPON_STATS)) if (from[k] !== undefined) out[k] = number(from[k]);
  return out;
}
function weapon(value: unknown): OwnedWeapon {
  const { n, l, st } = record(value);
  const full: WeaponStats = { ...weaponChanges(st), dmg: number(record(st)['dmg']) };
  return { n: name(n, isWeapon), l: number(l), st: full };
}
function tome(value: unknown): OwnedTome {
  const { n, l } = record(value);
  return { n: name(n, isTome), l: number(l) };
}
function item(value: unknown): OwnedItem {
  const { n, c } = record(value);
  return { n: name(n, isItem), c: number(c) };
}
function stats(value: unknown, start: Stats): Stats {
  const from = record(value);
  const out = { ...start };
  for (const k of keysOf(STATS)) out[k] = number(from[k]);
  return out;
}
function build(value: unknown): Build {
  const from = record(value);
  const { known } = from;
  return {
    char: name(from['char'], isCharacter),
    lvl: number(from['lvl']),
    mode: name(from['mode'], isMode),
    weapons: list(from['weapons'], weapon),
    tomes: list(from['tomes'], tome),
    items: list(from['items'], item),
    g: stats(from['g'], BASE_STATS),
    slotsW: number(from['slotsW']),
    slotsT: number(from['slotsT']),
    gold: number(from['gold']),
    known: Array.isArray(known) ? known.filter((n) => isWeapon(n) || isTome(n)) : [],
  };
}

/** The saved run, or a new one when it can't be used. */
export function parseRun(json: string): Run {
  try {
    const { S, last } = record(JSON.parse(json));
    const run = create();
    if (S !== null) run.S = build(S);
    for (const [n, st] of Object.entries(record(last)))
      if (isWeapon(n)) run.last[n] = weaponChanges(st);
    return run;
  } catch (error) {
    if (error instanceof Unusable || error instanceof SyntaxError) return create();
    throw error;
  }
}
