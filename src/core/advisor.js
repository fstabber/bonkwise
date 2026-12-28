'use strict';
// Turns screen readings into a running picture of the build, and rates the offers with the pick helper's engine.
const E = require('./engine.js');
const { WEAPONS, TOMES, ITEMS, GS, WS, CHARS, RAR } = E;
const r3 = x => +x.toFixed(4), clone = x => JSON.parse(JSON.stringify(x));
const trim = (x, d) => String(+x.toFixed(d));

function create(saved) { return { S: saved && saved.S || null, last: saved && saved.last || {} }; }

/** Weapon stats aren't printed anywhere until the weapon is offered, so missed levels are filled in with an average upgrade. */
function guessLevels(st, n, levels) { const up = WEAPONS[n][4], ks = Object.keys(up); for (const k of ks) st[k] = r3((st[k] || 0) + up[k] * levels * 1.5 / ks.length); }

/** Fills in inventory slots whose icon couldn't be read, from the offers (a card with a level is something you own) or from the last look. */
function repair(M, inv, offers) {
  if (!inv) return null;
  const fix = (list, k, old) => {
    const has = n => out.some(x => x.n === n), out = list.map(x => ({ ...x }));
    const owned = offers.filter(o => o && o.k === k && !o.unknown && o.lvl && !has(o.n));
    for (const x of out) if (!x.n) { const i = Math.max(0, owned.findIndex(o => o.lvl === x.l)), o = owned.splice(i, 1)[0] || (old || []).find(y => !has(y.n) && y.l <= x.l); if (o) x.n = o.n; }
    for (const o of owned) if (out.length < 4 && !has(o.n)) out.push({ n: o.n, l: o.lvl });
    return out.filter(x => x.n);
  };
  return { ...inv, weapons: fix(inv.weapons, 'w', M.S && M.S.weapons), tomes: fix(inv.tomes, 't', M.S && M.S.tomes) };
}

/** The upgrade's size, or the usual one for its rarity when the printed numbers can't be right (a misread digit). */
const sane = (d, usual) => usual > 0 && !(d > usual / 4 && d < usual * 4) ? r3(usual) : r3(d);

function merge(M, r, mode) {
  const inv = repair(M, r.inv, r.offers || []), firstName = inv && inv.weapons[0] && inv.weapons[0].n;
  if (firstName) {
    const char = Object.keys(CHARS).find(c => CHARS[c][0] === firstName) || 'CL4NK', S = M.S;
    const lost = (a, b) => a.some(x => { const y = b.find(z => z.n === x.n); return !y || y.l < x.l; });
    if (!S || S.char !== char || lost(S.weapons, inv.weapons) || lost(S.tomes, inv.tomes)) { M.S = E.newRun(char); M.last = {}; }
  } else if (!M.S) M.S = E.newRun('CL4NK');
  const S = M.S; S.mode = mode || 'fine'; S.tab = r.screen;
  if (inv && firstName) {
    S.weapons = inv.weapons.map(w => {
      const h = S.weapons.find(x => x.n === w.n), st = h ? { ...h.st } : { ...WEAPONS[w.n][3] }; let gap = w.l - (h ? h.l : 1);
      const seen = M.last[w.n]; if (gap === 1 && h && seen) { for (const k in seen) st[k] = r3((st[k] || 0) + seen[k]); gap = 0; }
      if (gap > 0) guessLevels(st, w.n, gap);
      return { n: w.n, l: w.l, st };
    });
    S.tomes = inv.tomes; S.items = inv.items.filter(i => ITEMS[i.n]); S.slotsW = Math.max(inv.slotsW, inv.weapons.length); S.slotsT = Math.max(inv.slotsT, inv.tomes.length);
  }
  S.lvl = r.level || Math.max(1, [...S.weapons, ...S.tomes].reduce((n, x) => n + x.l, -1)); // every level-up went into one of these
  if (r.stats) Object.assign(S.g, r.stats.g);
  if (r.gold != null) S.gold = r.gold; S.refresh = (r.buttons || {}).refresh || 0;
  const offers = (r.offers || []).map(o => {
    if (!o || !o.n) return null;
    if (o.k === 's') return { k: 's', n: o.n, r: o.rarity || 'Common', amt: o.amt == null ? r3(GS[o.n][2] * (RAR[o.rarity] || 1)) : o.n === 'pickup' && o.amt > 1 ? o.amt / 8 : o.amt };
    if (o.unknown) return { k: o.k, n: o.n, unknown: true };
    if (o.k === 'i') return { k: 'i', n: o.n, price: o.price || 0, afford: o.afford };
    const rar = RAR[o.rarity] ? o.rarity : 'Common', d = (o.stats || []).filter(x => x.k && (x.from != null || x.to != null));
    if (o.k === 't') { const k = TOMES[o.n][0], x = d.find(y => y.k === k) || d[0], out = { k: 't', n: o.n, r: rar }; if (x && k) out.amt = sane(x.from == null || x.to == null ? NaN : (x.to - x.from) / (k === 'pickup' ? 8 : 1), GS[k][2] * RAR[rar]); return out; }
    if (!firstName && o.lvl && S.weapons.length < 4 && !S.weapons.some(w => w.n === o.n)) S.weapons.push({ n: o.n, l: o.lvl, st: { ...WEAPONS[o.n][3] } }); // a level means you own it
    const own = S.weapons.find(w => w.n === o.n), out = { k: 'w', n: o.n, r: rar, st: {} };
    if (own) for (const x of d) {
      const usual = (WEAPONS[o.n][4][x.k] || 0) * RAR[rar], raw = x.from == null || x.to == null ? NaN : x.to - x.from, amt = sane(raw, usual); if (!isFinite(amt)) continue;
      if (amt === r3(raw)) own.st[x.k] = x.from;
      else { const was = own.st[x.k] || 0, c = [x.from, x.to == null ? null : x.to - usual].filter(v => v != null).sort((a, b) => Math.abs(a - was) - Math.abs(b - was)); own.st[x.k] = r3(c[0]); } // keep whichever number fits what we knew
      out.st[x.k] = amt;
    }
    return out;
  });
  M.last = Object.fromEntries(offers.filter(o => o && o.k === 'w' && Object.keys(o.st).length).map(o => [o.n, o.st]));
  for (const x of [...offers, ...S.weapons, ...S.tomes]) if (x && !S.known.includes(x.n)) S.known.push(x.n);
  return offers;
}

// Skip and Banish use up the level-up, so an upgrade to something you own always beats them. They pay off when the best offer is a weak
// new weapon or tome that would take the last free slot for the rest of the run. Numbers chosen by playing simulated runs (tools/simulate.js).
const TIER = { S: 1.3, A: 1.15, B: .9, C: .7 }; // how players rank the tomes, as a second opinion on the calculated score
const PLAN = { levels: 8, slot: 3, sure: .92, refresh: .9, weak: 3, items: .6 };
const bestOf3 = a => { // expected best of three different ones
  const s = [...a].sort((x, y) => y - x), n = s.length; if (n < 4) return s[0] || 0;
  return s.reduce((x, v, i) => x + v * (n - 1 - i) * (n - 2 - i) / 2, 0) / (n * (n - 1) * (n - 2) / 6);
};
/** Rates offers for the whole run. value(o): points for taking it. roll(without): the usual best of three. */
function planner(S) {
  const roomy = { ...S, slotsW: 9, slotsT: 9 }, seen = {}, lists = {};
  const potential = (k, n) => seen[k + n] ??= (() => { // taking it now plus some levels later
    const e = E.evaluate(roomy, { k, n, r: 'Common', st: {} }); if (k === 't') return e.score * (1 + PLAN.levels) * TIER[TOMES[n][2]]; // weapons have their tier in the score already
    const up = Object.entries(WEAPONS[n][4]).map(([q, v]) => E.evaluate(e.after, { k: 'w', n, r: 'Common', st: { [q]: v } }).score);
    return e.score + PLAN.levels * up.reduce((a, b) => a + b, 0) / up.length;
  })();
  const others = k => lists[k] ??= S.known.filter(n => (k === 'w' ? WEAPONS : TOMES)[n] && !(k === 'w' ? S.weapons : S.tomes).some(x => x.n === n)).map(n => potential(k, n));
  const good = o => 'SA'.includes((o.k === 'w' ? WEAPONS[o.n][0] : TOMES[o.n][2])); // players rate it highly: never told to hold off, the calculated score is too rough for that
  const last = k => k === 'w' ? S.weapons.length === S.slotsW - 1 : S.tomes.length === S.slotsT - 1;
  const value = (o, e = E.evaluate(S, o)) => e.score - (e.isNew && last(o.k) && !good(o) ? PLAN.slot * Math.max(0, bestOf3(others(o.k)) * PLAN.sure - potential(o.k, o.n)) : 0);
  let names; const roll = without => {
    if (!names) { const by = {}; for (const o of E.pool(S)) (by[o.n] ??= []).push(value(o)); names = Object.entries(by).map(([n, a]) => [n, Math.max(0, a.reduce((x, y) => x + y, 0) / a.length * (a.length > 1 ? 1.4 : 1))]); }
    return bestOf3(names.filter(x => x[0] !== without).map(x => x[1]));
  };
  return { value, roll, potential };
}
/** Usual best of n random items: what a refresh of an item offer would bring. */
const itemRoll = (S, n) => { const v = Object.keys(ITEMS).map(x => Math.max(0, E.evaluate(S, { k: 'i', n: x }).score)).sort((a, b) => a - b); return v.reduce((t, x, i) => t + x * (((i + 1) / v.length) ** n - (i / v.length) ** n), 0); };
/** What to do: {act: take|refresh|banish|skip, i: which card, best: the best card, v: worth of each}. left: how often each button can still be used. */
function decide(S, offers, ev, left) {
  const items = offers.every(o => o.k === 'i'), P = planner(S), v = offers.map((o, i) => items ? ev[i].score : P.value(o, ev[i])), best = v.indexOf(Math.max(...v)), is = (act, i = best) => ({ act, i, best, v });
  if (left.refresh > 0 && v[best] < (items ? itemRoll(S, offers.length) * PLAN.items : P.roll() * PLAN.refresh)) return is('refresh');
  if (!(ev[best].isNew ? v[best] < PLAN.weak : v[best] < -1)) return is('take');
  const out = left.banish > 0 && offers.map((o, i) => i).filter(i => ev[i].isNew).sort((a, b) => P.roll(offers[b].n) - P.roll(offers[a].n)); // you can't banish what you own
  return out && out.length ? is('banish', out[0]) : left.skip > 0 ? is('skip') : is('take');
}

/** The microwave copies one item and uses up a random other one from the list: worth it when the copy beats what you lose on average. */
function microwave(M, r, mode) {
  const items = r.offers.filter(o => o.n && ITEMS[o.n]).map(o => o.n); merge(M, { ...r, offers: [] }, mode); const S = M.S, less = r.price != null && S.gold < r.price ? r.price - S.gold : 0;
  const worth = (n, S0) => E.evaluate(S0, { k: 'i', n }), lose = {}; // what the last copy you own adds now
  for (const n of items) { const T = clone(S), it = T.items.find(i => i.n === n); if (it) { const d = ITEMS[n][1].d || {}; for (const k in d) E.addStat(T.g, k, -d[k]); if (!--it.c) T.items.splice(T.items.indexOf(it), 1); } lose[n] = worth(n, T).score; }
  const list = items.map(n => { const e = worth(n, S), rest = items.filter(x => x !== n); return { n, e, rest, net: rest.length ? e.score - rest.reduce((t, x) => t + lose[x], 0) / rest.length : -1 }; }).sort((a, b) => b.net - a.net);
  const good = list.filter(x => x.net > 1), top = good[0]; if (!top) return { cards: [{ t: 'Leave', c: 'bad', s: 'You would likely lose something better', n: '' }], head: '' };
  const cards = good.slice(0, 3).map((x, i) => ({ t: less ? 'Too pricey' : i === 0 ? 'Clone' : x.net >= top.net * .8 ? 'Just as good' : 'Okay', c: less ? 'none' : i === 0 || x.net >= top.net * .8 ? 'good' : 'mid', s: x.n, n: less ? `${less} more gold` : gain({ k: 'i', n: x.n }, x.e), best: i === 0 && !less, name: x.n, icon: x.n }));
  if (!less) { const risk = [...top.rest].sort((a, b) => lose[b] - lose[a])[0]; cards[0].n += `. Uses up another at random, at worst ${risk}`; }
  return { cards, head: '' };
}

const title = o => o.k === 's' ? GS[o.n][0] : o.n;
function gain(o, e) {
  if (o.k === 'w' && e.isNew) return 'New weapon';
  if (e.dmg >= .5) return `${e.est ? 'About ' : ''}+${e.dmg < 10 ? trim(e.dmg, 1) : Math.round(e.dmg)}% damage`;
  if (e.dmg <= -.5) return `${Math.round(e.dmg)}% damage`;
  if (e.dS >= 1) return 'Helps you survive';
  if (e.dE >= 1) return 'Pays off later';
  return e.score < -.5 ? 'Makes the run harder' : 'Almost no effect';
}
/** One verdict per offer: {t: headline, c: good|mid|bad|none, s: gain, n: note, best}. */
function advise(M, r, mode) {
  const offers = merge(M, r, mode), S = M.S;
  const ev = offers.map(o => o && !o.unknown ? E.evaluate(S, o) : null);
  const need = offers.map(o => o && o.k === 'i' && r.screen === 'shop' && o.afford === false ? Math.max(1, (o.price || 0) - S.gold) : 0);
  const unread = offers.some((o, i) => !ev[i]), choice = r.screen === 'level' || r.screen === 'item', P = r.screen === 'level' && planner(S);
  const v = ev.map((e, i) => !e ? -Infinity : P ? P.value(offers[i], e) : e.score), order = v.map((x, i) => ev[i] && !need[i] ? i : -1).filter(i => i >= 0).sort((a, b) => v[b] - v[a]);
  const d = choice && !unread && offers.length ? decide(S, offers, ev, r.buttons || {}) : { act: 'take' }, best = order.length && (v[order[0]] > 0 || choice) ? order[0] : -1, bs = best >= 0 ? v[best] : 1;
  const cards = offers.map((o, i) => {
    const e = ev[i]; if (!e) return { t: '?', c: 'none', s: o && o.unknown ? 'Not in my data yet' : "Couldn't read this one", n: '' };
    const q = bs > 0 ? v[i] / bs : 0, saver = best >= 0 && need[i] && v[i] > bs * 1.25, keep = e.score - v[i] > 3, out = d.act === 'banish' && i === d.i;
    const [t, c] = need[i] ? [saver ? 'Save up' : 'Too pricey', saver ? 'mid' : 'none'] : out ? ['Banish', 'mid'] : i === best ? d.act !== 'take' ? ['Or this', 'mid'] : bs > 0 ? ['Take', 'good'] : ['Least bad', 'mid']
      : v[i] <= .3 ? [e.score < -.5 ? 'Avoid' : keep && e.score > 2 ? 'Hold off' : 'Weak', 'bad'] : q >= .8 ? ['Just as good', 'good'] : q >= .3 ? ['Okay', 'mid'] : ['Weak', 'bad'];
    return { t, c, s: gain(o, e), n: need[i] ? `${need[i]} more gold` : out ? "It won't come back this run" : keep ? 'Keep your last slot for better' : e.notes[0] || '', best: i === best && d.act === 'take' && bs > 0, name: title(o) };
  });
  const none = order.length && !unread && bs <= 0 || best < 0 && order.length && !unread;
  const head = { refresh: 'Refresh first', banish: 'Press Banish', skip: 'Press Skip' }[d.act] || (none ? { shop: 'None help: leave', shrine: 'None help: ignore' }[r.screen] || 'None help much' : r.screen === 'shop' && !order.length && !unread ? 'Leave for now' : '');
  return { cards, head };
}
module.exports = { create, advise, microwave, merge, decide, planner, PLAN };
