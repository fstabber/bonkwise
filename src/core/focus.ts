// What to do right now, from the screen while you play and the build from the last offer.
// Timing follows the common advice: gather until late in the stage, because the boss ends it, but leave time to reach the portal.
import type { Focus, Tone } from './advice.ts';
import { planner } from './advisor.ts';
import { STATS, WEAPON_STATS } from './data.ts';
import { evaluate, ownedTome, ownedWeapon, pool } from './engine.ts';
import type { Build, TomeOffer, WeaponOffer } from './engine.ts';
import type { Hud } from './reading.ts';
import { keysOf } from './util.ts';

/** Seconds left in the stage. */
const PORTAL = 150;
const HURRY = 75;

const calm = (t: number) => (t > 75 ? t - (t % 10) : t); // calmer to look at than a second clock
const clock = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

type Label = (typeof STATS)[keyof typeof STATS]['label'];
const SHORT: Partial<Record<Label, string>> = {
  'Extra Jumps': 'Jumps',
  'Projectile Count': 'Projectiles',
  'Projectile Bounces': 'Bounces',
  'Movement Speed': 'Speed',
  'Powerup Drop Chance': 'Powerups',
  'Powerup Multiplier': 'Powerups',
};
const shorten = (label: Label) => SHORT[label] ?? label;

/** The best rewards a charge shrine could offer this build, by name. */
export function shrineWants(S: Build): string[] {
  return keysOf(STATS)
    .map((n) => ({ n, v: evaluate(S, { k: 's', n, amt: STATS[n].step }).score }))
    .toSorted((a, b) => b.v - a.v)
    .slice(0, 2)
    .map((x) => shorten(STATS[x.n].label));
}

const name = (o: WeaponOffer | TomeOffer) => o.n.replace(' Tome', '');
/** What to look for in the next level-ups. */
export function wants(S: Build): string {
  const plan = planner(S);
  const best = new Map<string, { o: WeaponOffer | TomeOffer; v: number }>();
  for (const o of pool(S)) {
    const v = plan.value(o);
    const old = best.get(o.n);
    if (!old || v > old.v) best.set(o.n, { o, v });
  }
  const list = [...best.values()].toSorted((a, b) => b.v - a.v).map((x) => x.o);

  const twoOf = (offers: typeof list, words: (o: WeaponOffer | TomeOffer) => string) =>
    offers.slice(0, 2).map(words).join(' or ');
  const weapons = list.filter((o) => o.k === 'w' && !ownedWeapon(S, o.n));
  const tomes = list.filter((o) => o.k === 't' && !ownedTome(S, o.n));
  if (S.weapons.length < S.slotsW && weapons.length)
    return `Open weapon slot: ${twoOf(weapons, name)}`;
  if (S.tomes.length < S.slotsT && tomes.length) return `Open tome slot: ${twoOf(tomes, name)}`;

  const upgrade = (o: WeaponOffer | TomeOffer) => {
    const [stat] = o.k === 'w' ? keysOf(o.st) : [];
    return stat ? `${name(o)} ${shorten(WEAPON_STATS[stat]).toLowerCase()}` : name(o);
  };
  return list.length ? `Best upgrades: ${twoOf(list, upgrade)}` : '';
}

/** S: the build, or null before the first offer. was: the last headline. */
export function focus(hud: Hud, S: Build | null, was = ''): Focus {
  const { left, hp } = hud;
  const goal = hud.goal.toLowerCase();
  const time = left === null ? '' : `${clock(calm(left))} left`;
  const { gold, price } = hud;
  const chest = gold === null || price === null ? null : { gold, price, missing: price - gold };
  const rich = chest && chest.missing <= 0 ? chest : null;
  const say = (t: string, s: string, c: Tone = 'mid'): Focus => ({ t, s, n: S ? wants(S) : '', c });

  if (hp !== null && hp < (was === 'Get safe' ? 0.5 : 0.35))
    return say('Get safe', `${Math.round(hp * 100)}% health. Keep moving, skip shrines`, 'bad');
  if (goal.includes('find the exit'))
    return say('Find the exit', 'Nothing else matters in the crypt', 'bad');
  if (/defeat|final boss/.test(goal)) {
    const soon = left !== null && left < HURRY;
    const why = soon ? `${time} before the swarm` : 'Keep your distance and keep moving';
    return say('Fight the boss', why, 'bad');
  }
  if (goal.includes('enter the portal')) {
    if (left !== null && left > PORTAL) {
      if (rich)
        return say('Open a chest', `${rich.gold} gold, costs ${rich.price}. Then the portal`);
      if (hp !== null && hp > 0.6) return say('Gather, then leave', `${time}. The boss is done`);
    }
    const why = left ? `${time} before the swarm` : 'The swarm only gets worse';
    return say('Enter the portal', why, 'bad');
  }
  const search = goal.includes('find the boss');
  if (search && left !== null && left <= HURRY)
    return say('Find the portal now', `${time}. Red streaks mark it`, 'bad');
  if (rich) return say('Open a chest', `You have ${rich.gold}, it costs ${rich.price}`, 'good');
  if (search && left !== null && left <= PORTAL)
    return say('Go to the boss portal', `${time}. Red streaks mark it`);
  if (chest && chest.missing <= chest.price * 0.25)
    return say('Break pots', `${chest.missing} more gold for a chest`);
  return say(
    'Charge shrines',
    S ? `Best for you: ${shrineWants(S).join(', ')}` : 'Each one is a free upgrade',
  );
}
