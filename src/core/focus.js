'use strict';
// What to do right now, from the screen while you play and the build from the last offer.
// Timing follows the common advice: gather until late in the stage, because the boss ends it, but leave time to reach the portal.
const E = require('./engine.js');
const { planner } = require('./advisor.js');

const near = t => t > 75 ? t - t % 10 : t; // calmer to look at than a second clock
const mmss = t => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
const PORTAL = 150, HURRY = 75; // seconds left in the stage
const SHORT = { 'Extra Jumps': 'Jumps', 'Projectile Count': 'Projectiles', 'Projectile Bounces': 'Bounces', 'Movement Speed': 'Speed', 'Powerup Drop Chance': 'Powerups', 'Powerup Multiplier': 'Powerups' };

/** The best rewards a charge shrine could offer this build, by name. */
function shrineWants(S) {
  return Object.keys(E.GS).map(n => ({ n, s: E.evaluate(S, { k: 's', n, amt: E.GS[n][2] }).score })).sort((a, b) => b.s - a.s).slice(0, 2).map(x => SHORT[E.GS[x.n][0]] || E.GS[x.n][0]);
}
/** What to look for in the next level-ups. */
function wants(S) {
  const P = planner(S), openW = S.weapons.length < S.slotsW, openT = S.tomes.length < S.slotsT, by = {};
  for (const o of E.pool(S)) { const v = P.value(o); if (!(o.n in by) || v > by[o.n].v) by[o.n] = { v, o }; }
  const list = Object.values(by).sort((a, b) => b.v - a.v), names = (l, what) => l.slice(0, 2).map(x => x.o.n.replace(' Tome', '') + (what && x.o.k === 'w' ? ' ' + (SHORT[E.WS[Object.keys(x.o.st)[0]][0]] || E.WS[Object.keys(x.o.st)[0]][0]).toLowerCase() : '')).join(' or ');
  const free = k => list.filter(x => x.o.k === k && !(k === 'w' ? S.weapons : S.tomes).some(y => y.n === x.o.n));
  if (openW && free('w').length) return `Open weapon slot: ${names(free('w'))}`;
  if (openT && free('t').length) return `Open tome slot: ${names(free('t'))}`;
  return list.length ? `Best upgrades: ${names(list, true)}` : '';
}
/** hud: from reader.readHud. S: the build, or null before the first offer. was: the last headline. Returns {t: do this, s: why, n: build goal, c: colour}. */
function focus(hud, S, was) {
  const { left, gold, price, hp, goal } = hud, say = (t, s, c = 'mid') => ({ t, s, n: S ? wants(S) : '', c }), g = goal.toLowerCase();
  const boss = /defeat|final boss/.test(g), leave = /enter the portal|find the exit/.test(g), search = /find the boss/.test(g), time = left == null ? '' : `${mmss(near(left))} left`, rich = gold != null && price != null && gold >= price;
  if (hp != null && hp < (was === 'Get safe' ? .5 : .35)) return say('Get safe', `${Math.round(hp * 100)}% health. Keep moving, skip shrines`, 'bad');
  if (/find the exit/.test(g)) return say('Find the exit', 'Nothing else matters in the crypt', 'bad');
  if (boss) return say('Fight the boss', left != null && left < HURRY ? `${time} before the swarm` : 'Keep your distance and keep moving', 'bad');
  if (leave) return left != null && left > PORTAL && (rich || hp > .6) ? say(rich ? 'Open a chest' : 'Gather, then leave', rich ? `${gold} gold, costs ${price}. Then the portal` : `${time}. The boss is done`) : say('Enter the portal', left ? `${time} before the swarm` : 'The swarm only gets worse', 'bad');
  if (search && left != null && left <= HURRY) return say('Find the portal now', `${time}. Red streaks mark it`, 'bad');
  if (rich) return say('Open a chest', `You have ${gold}, it costs ${price}`, 'good');
  if (search && left != null && left <= PORTAL) return say('Go to the boss portal', `${time}. Red streaks mark it`);
  const save = price != null && gold != null && price - gold <= price * .25 ? `${price - gold} more gold for a chest` : '';
  if (save) return say('Break pots', save);
  return say('Charge shrines', S ? `Best for you: ${shrineWants(S).join(', ')}` : 'Each one is a free upgrade');
}
module.exports = { focus, wants, shrineWants };
