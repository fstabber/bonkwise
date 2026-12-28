// Plays the same random level-ups with different rules and compares the builds they end with.
// Points are the ones src/core/engine.ts gives, so this shows whether a rule plays that scoring well, not whether the scoring is right.
// node tools/simulate.ts [runs] [seed]
import { decide } from '../src/core/advisor.ts';
import type { Decision, RatedOffer } from '../src/core/advisor.ts';
import { CHARACTERS, RARITIES, WEAPONS } from '../src/core/data.ts';
import type { Rarity, TomeName, WeaponChanges } from '../src/core/data.ts';
import { bestOfThree, evaluate, expected, newRun, ownedWeapon, pool } from '../src/core/engine.ts';
import type { Build, TomeOffer, WeaponOffer } from '../src/core/engine.ts';
import type { Button } from '../src/core/reading.ts';
import { entriesOf, must, sum } from '../src/core/util.ts';

const EXTRA: TomeName[] = ['Luck Tome', 'XP Tome', 'Attraction Tome', 'Armor Tome', 'Thorns Tome'];
type Uses = Record<Button, number>;
type Rule = (S: Build, rated: readonly RatedOffer[], left: Uses) => Decision;

/** Random numbers that are the same every time (mulberry32). */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rarity(x: number): Rarity {
  if (x < 0.6) return 'Common';
  if (x < 0.85) return 'Uncommon';
  if (x < 0.95) return 'Rare';
  return x < 0.99 ? 'Epic' : 'Legendary';
}

/** Three random offers. */
function board(S: Build, next: () => number, gone: ReadonlySet<string>) {
  const left = [...new Map(pool(S).map((o) => [o.n, o])).values()].filter((o) => !gone.has(o.n));
  const out: (WeaponOffer | TomeOffer)[] = [];
  while (out.length < 3 && left.length) {
    const [offer] = left.splice(Math.floor(next() * left.length), 1);
    const o = must(offer, 'an offer');
    const r = rarity(next());
    if (o.k === 't') {
      out.push({ k: 't', n: o.n, r });
      continue;
    }
    const st: WeaponChanges = {};
    if (ownedWeapon(S, o.n)) {
      const upgrades = entriesOf(WEAPONS[o.n].upgrade);
      for (let j = next() < 0.5 ? 1 : 2; j; j--) {
        const [k, v] = must(upgrades[Math.floor(next() * upgrades.length)], 'an upgrade');
        st[k] = v * RARITIES[r];
      }
    }
    out.push({ k: 'w', n: o.n, r, st });
  }
  return out;
}

interface Played {
  points: number;
  used: Uses;
}
/** Plays one run and collects points. slots: weapon and tome slots; uses: how often each button can be used. */
function play(rule: Rule, seed: number, { levels = 45, slots = 2, uses = 1 } = {}): Played {
  let S = newRun('CL4NK');
  S.known.push(...EXTRA);
  S.slotsW = S.slotsT = slots;
  let points = 0;
  const left: Uses = { refresh: uses, banish: uses, skip: uses };
  const used: Uses = { refresh: 0, banish: 0, skip: 0 };
  const gone = new Set<string>();
  for (let step = 0; step < levels; step++) {
    for (let again = 0; ; again++) {
      const offers = board(S, random(seed * 1e5 + step * 10 + again), gone);
      const rated = offers.map((o) => ({ o, e: evaluate(S, o) }));
      const { act, i } = rule(S, rated, left);
      const chosen = must(rated[i], 'the chosen offer');
      if (act === 'take') {
        points += 100 * Math.log(1 + chosen.e.dmg / 100) + chosen.e.dS + chosen.e.dE;
        S = chosen.e.after;
        break;
      }
      left[act]--;
      used[act]++;
      if (act === 'banish') gone.add(chosen.o.n);
      if (act !== 'refresh') break;
    }
    for (const [k, v] of entriesOf(CHARACTERS.CL4NK.perLevel)) S.g[k] += v;
    S.lvl = sum([...S.weapons, ...S.tomes].map((x) => x.l));
  }
  return { points, used };
}

/** The rules before there was a plan: take the highest score. */
function simple(S: Build, scores: readonly number[], left: Uses): Decision {
  const best = Math.max(...scores);
  const i = scores.indexOf(best);
  const byName = new Map<string, number[]>();
  for (const o of pool(S)) byName.set(o.n, [...(byName.get(o.n) ?? []), evaluate(S, o).score]);
  const average = bestOfThree([...byName.values()].map(expected));
  if (left.refresh > 0 && best < average * 0.7) return { act: 'refresh', i };
  return { act: best <= 0 && left.skip > 0 ? 'skip' : 'take', i };
}
const RULES: Record<string, Rule> = {
  'old rules, level stuck at 1': (S, rated, left) => {
    const stuck = { ...S, lvl: 1 };
    return simple(
      stuck,
      rated.map(({ o }) => evaluate(stuck, o).score),
      left,
    );
  },
  'old rules, right level': (S, rated, left) =>
    simple(
      S,
      rated.map(({ e }) => e.score),
      left,
    ),
  'new rules without skip and banish': (S, rated, left) =>
    decide(S, rated, { refresh: left.refresh }),
  'new rules': decide,
};

const mean = (list: readonly number[]) => sum(list) / list.length;
function compare(runs: number, seed: number, slots: number) {
  let base: number[] | undefined;
  for (const [name, rule] of Object.entries(RULES)) {
    const played = Array.from({ length: runs }, (_, i) => play(rule, seed + i, { slots }));
    const points = played.map((x) => x.points);
    const from = (base ??= points);
    const more = points.map((x, i) => x - (from[i] ?? NaN));
    const gain = mean(more);
    const error = Math.sqrt(mean(more.map((x) => (x - gain) ** 2)) / runs);
    const uses = (['refresh', 'banish', 'skip'] as const).map(
      (button) => `${button} ${mean(played.map((x) => x.used[button])).toFixed(2)}`,
    );
    console.log(
      name.padEnd(36),
      mean(points).toFixed(1).padStart(7),
      `${gain >= 0 ? '+' : ''}${gain.toFixed(1)} ±${(2 * error).toFixed(1)}`.padStart(14),
      '  uses per run:',
      uses.join(', '),
    );
  }
}
const [runs = 150, seed = 1] = process.argv.slice(2).map(Number);
for (const slots of [2, 3]) {
  console.log(`\n${slots} weapon and ${slots} tome slots`);
  compare(runs, seed, slots);
}
