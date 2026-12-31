// Turns screen readings into a running picture of the build, and rates the offers with the scoring in engine.ts.
import type { Tone, Verdict } from './advice.ts';
import {
  CHARACTERS,
  ITEMS,
  RARITIES,
  STATS,
  TOMES,
  WEAPONS,
  isItem,
  isTome,
  isWeapon,
} from './data.ts';
import type {
  ItemName,
  Rarity,
  StatChanges,
  Tier,
  TomeName,
  Unrated,
  WeaponChanges,
  WeaponName,
  WeaponStats,
} from './data.ts';
import {
  addStat,
  bestOfThree,
  copyBuild,
  evaluate,
  expected,
  isComplete,
  newRun,
  ownedTome,
  ownedWeapon,
  pool,
} from './engine.ts';
import type { Build, Evaluation, Mode, Offer, TomeOffer, WeaponOffer } from './engine.ts';
import type {
  Button,
  Buttons,
  Card,
  Inventory,
  MicrowaveReading,
  OfferReading,
  Slot,
  Surroundings,
  TomeCard,
  WeaponCard,
} from './reading.ts';
import { entriesOf, keysOf, must, sum } from './util.ts';

/** What is remembered between two looks at the screen. */
export interface Run {
  /** The build; null before the first offer. */
  S: Build | null;
  /** The weapon upgrades that were on offer last time. */
  last: Partial<Record<WeaponName, WeaponChanges>>;
}
export const create = (): Run => ({ S: null, last: {} });

const r4 = (x: number) => Number(x.toFixed(4));
const trim = (x: number, digits: number) => String(Number(x.toFixed(digits)));
/** The first one with the highest value. */
const highest = <T>(list: readonly T[], value: (x: T) => number) =>
  list.reduce<T | undefined>((a, b) => (a === undefined || value(b) > value(a) ? b : a), undefined);

// ---------- the build ----------
/** Weapon stats aren't printed anywhere until the weapon is offered, so missed levels are filled in with an average upgrade. */
function guessLevels(st: WeaponStats, n: WeaponName, levels: number) {
  const upgrades = entriesOf(WEAPONS[n].upgrade);
  for (const [k, v] of upgrades) st[k] = r4((st[k] ?? 0) + (v * levels * 1.5) / upgrades.length);
}

type Known<N> = Slot<N> & { n: N };
interface KnownInventory extends Omit<Inventory, 'weapons' | 'tomes'> {
  weapons: Known<WeaponName>[];
  tomes: Known<TomeName>[];
}

/** Names the slots that couldn't be read: from the offers (a card with a level is something you own) or from the last look. */
function nameSlots<N>(
  slots: readonly Slot<N>[],
  cards: readonly { n: N; lvl: number | null }[],
  before: readonly Known<N>[],
): Known<N>[] {
  const out = slots.map((x) => ({ ...x }));
  const has = (n: N) => out.some((x) => x.n === n);
  const owned = cards.flatMap(({ n, lvl }) => (lvl && !has(n) ? [{ n, l: lvl }] : []));
  for (const x of out) {
    if (x.n !== null) continue;
    const i = owned.findIndex((o) => o.l === x.l);
    const from = owned.splice(Math.max(0, i), 1)[0] ?? before.find((y) => !has(y.n) && y.l <= x.l);
    if (from) x.n = from.n;
  }
  for (const o of owned) if (out.length < 4 && !has(o.n)) out.push(o);
  return out.flatMap(({ n, l }) => (n === null ? [] : [{ n, l }]));
}
function repair(run: Run, inv: Inventory, offers: readonly (Card | null)[]): KnownInventory {
  const weapons = offers.filter((o): o is WeaponCard => o?.k === 'w');
  const tomes = offers.filter((o): o is TomeCard => o?.k === 't');
  return {
    ...inv,
    weapons: nameSlots(inv.weapons, weapons, run.S?.weapons ?? []),
    tomes: nameSlots(inv.tomes, tomes, run.S?.tomes ?? []),
  };
}

/** The upgrade's size, or the usual one for its rarity when the printed numbers can't be right (a misread digit). */
const sane = (amount: number, usual: number) =>
  r4(usual > 0 && !(amount > usual / 4 && amount < usual * 4) ? usual : amount);
const difference = (x: { from: number | null; to: number | null }) =>
  x.from === null || x.to === null ? NaN : x.to - x.from;

/** Updates the build from the panels around the offers, or starts a new one when this can't be the same run. */
function follow(run: Run, r: Surroundings, offers: readonly (Card | null)[], mode: Mode) {
  const inv = r.inv && repair(run, r.inv, offers);
  const first = inv?.weapons[0]?.n;
  if (first) {
    const char = keysOf(CHARACTERS).find((c) => CHARACTERS[c].weapon === first) ?? 'CL4NK';
    const lost = <N>(before: readonly Known<N>[], now: readonly Known<N>[]) =>
      before.some((x) => (now.find((y) => y.n === x.n)?.l ?? -1) < x.l);
    const S = run.S;
    if (S?.char !== char || lost(S.weapons, inv.weapons) || lost(S.tomes, inv.tomes)) {
      run.S = newRun(char);
      run.last = {};
    }
  }
  const S = (run.S ??= newRun('CL4NK'));
  S.mode = mode;
  if (inv && first) {
    S.weapons = inv.weapons.map(({ n, l }) => {
      const before = ownedWeapon(S, n);
      const st = { ...(before ? before.st : WEAPONS[n].base) };
      const taken = run.last[n];
      let gap = l - (before ? before.l : 1);
      if (gap === 1 && before && taken) {
        for (const [k, v] of entriesOf(taken)) st[k] = r4((st[k] ?? 0) + v);
        gap = 0;
      }
      if (gap > 0) guessLevels(st, n, gap);
      return { n, l, st };
    });
    S.tomes = inv.tomes;
    S.items = inv.items.flatMap(({ n, c }) => (isItem(n) ? [{ n, c }] : []));
    S.slotsW = Math.max(inv.slotsW, inv.weapons.length);
    S.slotsT = Math.max(inv.slotsT, inv.tomes.length);
  }
  // every level-up went into one of these
  S.lvl = Math.max(1, r.level ?? sum([...S.weapons, ...S.tomes].map((x) => x.l)) - 1);
  if (r.stats) Object.assign(S.g, r.stats satisfies StatChanges);
  if (r.gold !== null) S.gold = r.gold;
  return { S, sawWeapons: first !== undefined };
}

interface UnratedOffer {
  k: 'unrated';
  n: Unrated;
}
type Seen = Offer | UnratedOffer | null;

function weaponOffer(S: Build, o: WeaponCard, r: Rarity): WeaponOffer {
  const own = ownedWeapon(S, o.n);
  const st: WeaponChanges = {};
  for (const x of own ? o.stats : []) {
    if (!own || (x.from === null && x.to === null)) continue;
    const usual = (WEAPONS[o.n].upgrade[x.k] ?? 0) * RARITIES[r];
    const raw = difference(x);
    const amount = sane(raw, usual);
    if (!Number.isFinite(amount)) continue;
    if (amount === r4(raw) && x.from !== null) own.st[x.k] = x.from;
    else {
      // keep whichever number fits what we knew; below zero it was misread too
      const was = own.st[x.k] ?? 0;
      const could = [x.from, x.to === null ? null : x.to - usual]
        .filter((v) => v !== null)
        .filter((v) => v >= 0);
      const nearest = highest(could, (v) => -Math.abs(v - was));
      if (nearest !== undefined) own.st[x.k] = r4(nearest);
    }
    st[x.k] = amount;
  }
  return { k: 'w', n: o.n, r, st };
}
function tomeOffer(o: TomeCard, r: Rarity): TomeOffer {
  const { stat } = TOMES[o.n];
  const read = o.stats.filter((x) => x.from !== null || x.to !== null);
  const x = read.find((y) => y.k === stat) ?? read[0];
  if (!x || !stat) return { k: 't', n: o.n, r };
  // the game shows Pickup Range in units, the tome's own step is in eighths
  const amount = difference(x) / (stat === 'pickup' ? 8 : 1);
  return { k: 't', n: o.n, r, amt: sane(amount, STATS[stat].step * RARITIES[r]) };
}
function toOffer(S: Build, o: Card, sawWeapons: boolean): Seen {
  const r: Rarity = o.rarity === null || o.rarity === 'New' ? 'Common' : o.rarity;
  switch (o.k) {
    case 's': {
      const usual = r4(STATS[o.n].step * RARITIES[r]);
      const amt = o.amt ?? usual;
      return { k: 's', n: o.n, amt: o.n === 'pickup' && o.amt !== null && amt > 1 ? amt / 8 : amt };
    }
    case 'i':
      return isItem(o.n)
        ? { k: 'i', n: o.n, price: o.price ?? 0, afford: o.afford }
        : { k: 'unrated', n: o.n };
    case 't':
      return tomeOffer(o, r);
    case 'w':
      // a level means you own it
      if (!sawWeapons && o.lvl && S.weapons.length < 4 && !ownedWeapon(S, o.n))
        S.weapons.push({ n: o.n, l: o.lvl, st: { ...WEAPONS[o.n].base } });
      return weaponOffer(S, o, r);
  }
}

function merge(run: Run, r: OfferReading, mode: Mode): { S: Build; offers: Seen[] } {
  const { S, sawWeapons } = follow(run, r, r.offers, mode);
  const offers = r.offers.map((o) => o && toOffer(S, o, sawWeapons));
  run.last = {};
  for (const o of offers) if (o?.k === 'w' && keysOf(o.st).length) run.last[o.n] = o.st;
  for (const x of [...offers, ...S.weapons, ...S.tomes])
    if (x && (isWeapon(x.n) || isTome(x.n)) && !S.known.includes(x.n)) S.known.push(x.n);
  return { S, offers };
}

// ---------- the plan ----------
// Skip and Banish use up the level-up, so an upgrade to something you own always beats them. They pay off when the best offer is a weak
// new weapon or tome that would take the last free slot for the rest of the run. Numbers chosen by playing simulated runs (tools/simulate.ts).

/** How players rank the tomes, as a second opinion on the calculated score. */
const TOME_TIER_WEIGHT: Readonly<Record<Tier, number>> = { S: 1.3, A: 1.15, B: 0.9, C: 0.7 };
export const PLAN = { levels: 8, slot: 3, sure: 0.92, refresh: 0.9, weak: 3, items: 0.6 };

/** Works something out only once for each key. */
const remember = <K, V>(make: (key: K) => V) => {
  const seen = new Map<K, V>();
  return (key: K): V => {
    const old = seen.get(key);
    if (old !== undefined) return old;
    const value = make(key);
    seen.set(key, value);
    return value;
  };
};

export interface Planner {
  /** Points for taking an offer, for the whole run. */
  value: (o: Offer, e?: Evaluation) => number;
  /** The usual best of three offers, with one name left out. */
  roll: (without?: string) => number;
}
export function planner(S: Build): Planner {
  const roomy: Build = { ...S, slotsW: 9, slotsT: 9 };
  // What a new weapon or tome is worth: taking it now plus some levels later
  const weaponPotential = remember((n: WeaponName) => {
    const e = evaluate(roomy, { k: 'w', n, r: 'Common', st: {} }); // the score already has the weapon's tier in it
    const upgrades = entriesOf(WEAPONS[n].upgrade).map(
      ([k, v]) => evaluate(e.after, { k: 'w', n, r: 'Common', st: { [k]: v } }).score,
    );
    return e.score + (PLAN.levels * sum(upgrades)) / upgrades.length;
  });
  const tomePotential = remember((n: TomeName) => {
    const { score } = evaluate(roomy, { k: 't', n, r: 'Common' });
    return score * (1 + PLAN.levels) * TOME_TIER_WEIGHT[TOMES[n].tier];
  });
  const usualNew = remember((k: 'w' | 't') =>
    bestOfThree(
      k === 'w'
        ? S.known
            .filter(isWeapon)
            .filter((n) => !ownedWeapon(S, n))
            .map(weaponPotential)
        : S.known
            .filter(isTome)
            .filter((n) => !ownedTome(S, n))
            .map(tomePotential),
    ),
  );
  /** What is lost by giving the last free slot to something ordinary. */
  const slotCost = (o: WeaponOffer | TomeOffer) => {
    const [filled, slots] = o.k === 'w' ? [S.weapons.length, S.slotsW] : [S.tomes.length, S.slotsT];
    const { tier } = o.k === 'w' ? WEAPONS[o.n] : TOMES[o.n];
    // players rate S and A highly: never told to hold off, the calculated score is too rough for that
    if (filled !== slots - 1 || tier === 'S' || tier === 'A') return 0;
    const worth = o.k === 'w' ? weaponPotential(o.n) : tomePotential(o.n);
    return PLAN.slot * Math.max(0, usualNew(o.k) * PLAN.sure - worth);
  };
  const value = (o: Offer, e = evaluate(S, o)) => {
    if (!e.isNew || (o.k !== 'w' && o.k !== 't')) return e.score;
    // a new tome keeps its slot for the whole run, so how players rank it counts too, as it does for a new weapon
    const weight = o.k === 't' && e.score > 0 ? TOME_TIER_WEIGHT[TOMES[o.n].tier] : 1;
    return e.score * weight - slotCost(o);
  };

  let names: { n: string; v: number }[] | undefined;
  const average = () => {
    const scores = new Map<string, number[]>();
    for (const o of pool(S)) scores.set(o.n, [...(scores.get(o.n) ?? []), value(o)]);
    return [...scores].map(([n, list]) => ({ n, v: Math.max(0, expected(list)) }));
  };
  const roll = (without?: string) =>
    bestOfThree((names ??= average()).filter((x) => x.n !== without).map((x) => x.v));
  return { value, roll };
}

/** Usual best of n random items: what a refresh of an item offer would bring. */
function itemRoll(S: Build, n: number) {
  const scores = keysOf(ITEMS).map((item) => Math.max(0, evaluate(S, { k: 'i', n: item }).score));
  scores.sort((a, b) => a - b);
  const all = scores.length;
  return scores.reduce((t, x, i) => t + x * (((i + 1) / all) ** n - (i / all) ** n), 0);
}

export interface RatedOffer {
  o: Offer;
  e: Evaluation;
}
export interface Decision {
  act: 'take' | Button;
  /** Which card it is about. */
  i: number;
}
/** What to do with these offers. left: how often each button can still be used. */
export function decide(S: Build, rated: readonly RatedOffer[], left: Buttons): Decision {
  const items = rated.every(({ o }) => o.k === 'i');
  const plan = planner(S);
  const worth = rated.map(({ o, e }, i) => ({ o, e, i, v: items ? e.score : plan.value(o, e) }));
  const best = must(
    highest(worth, (x) => x.v),
    'an offer',
  );
  const canUse = (button: Button) => (left[button] ?? 0) > 0;

  const usual = () => (items ? itemRoll(S, rated.length) * PLAN.items : plan.roll() * PLAN.refresh);
  if (canUse('refresh') && best.v < usual()) return { act: 'refresh', i: best.i };
  if (!(best.e.isNew ? best.v < PLAN.weak : best.v < -1)) return { act: 'take', i: best.i };
  if (canUse('banish')) {
    const fresh = worth.filter((x) => x.e.isNew); // you can't banish what you own
    const out = highest(
      fresh.map(({ o, i }) => ({ i, v: plan.roll(o.n) })),
      (x) => x.v,
    );
    if (out) return { act: 'banish', i: out.i };
  }
  return { act: canUse('skip') ? 'skip' : 'take', i: best.i };
}

// ---------- the words ----------
export interface Advised {
  cards: (Verdict & { icon?: ItemName })[];
  head: string;
}

function gain(o: Offer, e: Evaluation): string {
  if (o.k === 'w' && e.isNew) return 'New weapon';
  if (e.dmg >= 0.5) {
    const percent = e.dmg < 10 ? trim(e.dmg, 1) : Math.round(e.dmg);
    return `${e.est ? 'About ' : ''}+${percent}% damage`;
  }
  if (e.dmg <= -0.5) return `${Math.round(e.dmg)}% damage`;
  if (e.dS >= 1) return 'Helps you survive';
  if (e.dE >= 1) return 'Pays off later';
  return e.score < -0.5 ? 'Makes the run harder' : 'Almost no effect';
}

/** The microwave copies one item and uses up a random other one from the list: worth it when the copy beats what you lose on average. */
export function microwave(run: Run, r: MicrowaveReading, mode: Mode): Advised {
  const { S } = merge(run, { ...r, screen: 'item', offers: [], buttons: {} }, mode);
  const items = r.items.filter(isItem);
  const short = r.price === null ? 0 : Math.max(0, r.price - S.gold);

  /** What the last copy you own adds now. */
  const lastCopy = (n: ItemName) => {
    const without = copyBuild(S);
    const it = without.items.find((i) => i.n === n);
    if (it) {
      for (const [k, v] of entriesOf(ITEMS[n].stats ?? {})) addStat(without.g, k, -v);
      if (!--it.c) without.items.splice(without.items.indexOf(it), 1);
    }
    return evaluate(without, { k: 'i', n }).score;
  };
  const owned = items.map((n) => ({ n, loss: lastCopy(n) }));
  const good = items
    .map((n) => {
      const e = evaluate(S, { k: 'i', n });
      const others = owned.filter((x) => x.n !== n);
      const net = others.length ? e.score - sum(others.map((x) => x.loss)) / others.length : -1;
      return { n, e, others, net };
    })
    .filter((x) => x.net > 1)
    .toSorted((a, b) => b.net - a.net);
  const top = good[0];
  if (!top) {
    const s = 'You would likely lose something better';
    return { cards: [{ t: 'Leave', c: 'bad', s, n: '', best: false, name: null }], head: '' };
  }

  const cards = good.slice(0, 3).map((x, i) => {
    const close = x.net >= top.net * 0.8;
    const best = i === 0 && !short;
    let t = 'Okay';
    if (short) t = 'Too pricey';
    else if (i === 0) t = 'Clone';
    else if (close) t = 'Just as good';
    let n = short ? `${short} more gold` : gain({ k: 'i', n: x.n }, x.e);
    const risk = highest(x.others, (y) => y.loss);
    if (best && risk) n += `. Uses up another at random, at worst ${risk.n}`;
    const c: Tone = short ? 'none' : close ? 'good' : 'mid';
    return { t, c, s: x.n, n, best, name: x.n, icon: x.n };
  });
  return { cards, head: '' };
}

const HEADLINE = { refresh: 'Refresh first', banish: 'Press Banish', skip: 'Press Skip' } as const;

/** One verdict per offer. */
export function advise(run: Run, r: OfferReading, mode: Mode): Advised {
  const { S, offers } = merge(run, r, mode);
  const choice = r.screen === 'level' || r.screen === 'item'; // you have to take one, or press a button
  const plan = r.screen === 'level' ? planner(S) : null;
  const seen = offers.map((o, i) => {
    if (!o || o.k === 'unrated' || !isComplete(S, o)) return null;
    const e = evaluate(S, o);
    /** Missing gold. */
    const short =
      o.k === 'i' && r.screen === 'shop' && o.afford === false
        ? Math.max(1, (o.price ?? 0) - S.gold)
        : 0;
    return { i, o, e, short, v: plan ? plan.value(o, e) : e.score };
  });
  const rated = seen.filter((x) => x !== null);
  const allRead = rated.length === offers.length;
  const buyable = rated.filter((x) => !x.short);

  const leader = highest(buyable, (x) => x.v);
  const free = r.screen === 'shrine';
  const best = leader && (leader.v > 0 || choice || (free && leader.v >= 0)) ? leader : undefined;
  const top = best ? best.v : 1;
  const decision: Decision =
    choice && allRead && rated.length ? decide(S, rated, r.buttons) : { act: 'take', i: -1 };

  const cards = offers.map((o, i): Verdict => {
    const x = seen[i];
    if (!x) {
      const s = o?.k === 'unrated' ? 'Not in my data yet' : "Couldn't read this one";
      return { t: '?', c: 'none', s, n: '', best: false, name: null };
    }
    const { e, v, short } = x;
    const share = top > 0 ? v / top : 0;
    const holdSlot = e.score - v > 3;
    const banish = decision.act === 'banish' && i === decision.i;
    const verdict = (): [string, Tone] => {
      if (short) return best && v > top * 1.25 ? ['Save up', 'mid'] : ['Too pricey', 'none'];
      if (banish) return ['Banish', 'mid'];
      if (x === best) {
        if (decision.act !== 'take') return ['Or this', 'mid'];
        if (top > 0) return ['Take', 'good'];
        return free ? ['Take', 'mid'] : ['Least bad', 'mid'];
      }
      if (v <= 0.3) {
        if (e.score < -0.5) return ['Avoid', 'bad'];
        return [holdSlot && e.score > 2 ? 'Hold off' : 'Weak', 'bad'];
      }
      if (share >= 0.8) return ['Just as good', 'good'];
      return share >= 0.3 ? ['Okay', 'mid'] : ['Weak', 'bad'];
    };
    const note = () => {
      if (short) return `${short} more gold`;
      if (banish) return "It won't come back this run";
      return holdSlot ? 'Keep your last slot for better' : (e.notes[0] ?? '');
    };
    const [t, c] = verdict();
    return {
      t,
      c,
      s: gain(x.o, e),
      n: note(),
      best: x === best && decision.act === 'take' && top > 0,
      name: x.o.k === 's' ? STATS[x.o.n].label : x.o.n,
    };
  });

  const headline = () => {
    if (decision.act !== 'take') return HEADLINE[decision.act];
    if (!allRead) return '';
    if (buyable.length && (!best || (top <= 0 && !free))) {
      if (r.screen === 'shop') return 'None help: leave';
      return r.screen === 'shrine' ? 'None help: ignore' : 'None help much';
    }
    return r.screen === 'shop' && !buyable.length ? 'Leave for now' : '';
  };
  return { cards, head: headline() };
}
