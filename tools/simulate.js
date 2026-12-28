'use strict';
// Plays the same random level-ups with different rules and compares the builds they end with.
// Points are the ones src/core/engine.js gives, so this shows whether a rule plays that scoring well, not whether the scoring is right.
// node tools/simulate.js [runs] [seed]
const E = require('../src/core/engine.js'), { decide, PLAN } = require('../src/core/advisor.js');
const EXTRA = ['Luck Tome', 'XP Tome', 'Attraction Tome', 'Armor Tome', 'Thorns Tome'];
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rarity = x => x < .6 ? 'Common' : x < .85 ? 'Uncommon' : x < .95 ? 'Rare' : x < .99 ? 'Epic' : 'Legendary';

function board(S, R, gone) {
  const names = [...new Set(E.pool(S).filter(o => !gone.has(o.n)).map(o => o.k + o.n))], out = [];
  while (out.length < 3 && names.length) {
    const id = names.splice(Math.floor(R() * names.length), 1)[0], o = { k: id[0], n: id.slice(1), r: rarity(R()) };
    if (o.k === 'w') { o.st = {}; if (S.weapons.some(w => w.n === o.n)) { const up = E.WEAPONS[o.n][4], ks = Object.keys(up); for (let j = R() < .5 ? 1 : 2; j; j--) { const q = ks[Math.floor(R() * ks.length)]; o.st[q] = up[q] * E.RAR[o.r]; } } }
    out.push(o);
  }
  return out;
}
/** rule(S, offers, ev, left) => {act, i}. Returns the points collected and how often each button was used. */
function play(rule, seed, { levels = 45, slots = 2, uses = 1 } = {}) {
  let S = E.newRun('CL4NK'), points = 0; S.known.push(...EXTRA); S.slotsW = S.slotsT = slots;
  const left = { refresh: uses, banish: uses, skip: uses }, used = { refresh: 0, banish: 0, skip: 0 }, gone = new Set(), per = E.CHARS['CL4NK'][2];
  for (let step = 0; step < levels; step++) for (let again = 0; ; again++) {
    const offers = board(S, random(seed * 1e5 + step * 10 + again), gone), ev = offers.map(o => E.evaluate(S, o)), d = rule(S, offers, ev, left);
    if (d.act !== 'take') { left[d.act]--; used[d.act]++; if (d.act === 'refresh') continue; if (d.act === 'banish') gone.add(offers[d.i].n); }
    else { const e = ev[d.i]; points += 100 * Math.log(1 + e.dmg / 100) + e.dS + e.dE; S = e.after; }
    for (const k in per) S.g[k] += per[k]; S.lvl = [...S.weapons, ...S.tomes].reduce((n, x) => n + x.l, 0); break;
  }
  return { points, used, S };
}
const top = v => v.indexOf(Math.max(...v));
const RULES = {
  'old rules, level stuck at 1': (S, offers, ev, left) => { const T = { ...S, lvl: 1 }, v = offers.map(o => E.evaluate(T, o).score), i = top(v); return left.refresh > 0 && v[i] < E.averageRoll(T) * .7 ? { act: 'refresh', i } : v[i] <= 0 && left.skip > 0 ? { act: 'skip', i } : { act: 'take', i }; },
  'old rules, right level': (S, offers, ev, left) => { const v = ev.map(e => e.score), i = top(v); return left.refresh > 0 && v[i] < E.averageRoll(S) * .7 ? { act: 'refresh', i } : v[i] <= 0 && left.skip > 0 ? { act: 'skip', i } : { act: 'take', i }; },
  'new rules without skip and banish': (S, o, ev, left) => decide(S, o, ev, { refresh: left.refresh, banish: 0, skip: 0 }),
  'new rules': decide,
};
function compare(runs, seed, options) {
  const all = Object.entries(RULES).map(([name, rule]) => ({ name, r: Array.from({ length: runs }, (_, i) => play(rule, seed + i, options)) })), base = all[0].r;
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  for (const { name, r } of all) { const d = r.map((x, i) => x.points - base[i].points), m = mean(d), se = Math.sqrt(mean(d.map(x => (x - m) ** 2)) / runs); console.log(name.padEnd(36), mean(r.map(x => x.points)).toFixed(1).padStart(7), `${m >= 0 ? '+' : ''}${m.toFixed(1)} ±${(2 * se).toFixed(1)}`.padStart(14), '  uses per run:', Object.entries(r[0].used).map(([k]) => `${k} ${mean(r.map(x => x.used[k])).toFixed(2)}`).join(', ')); }
}
module.exports = { play, PLAN, decide, RULES };
if (require.main === module) for (const slots of [2, 3]) { console.log(`\n${slots} weapon and ${slots} tome slots`); compare(+process.argv[2] || 150, +process.argv[3] || 1, { slots }); }
